import { PAYMENT_CONFIG, formatInr, type PaymentReceipt } from "@/lib/paymentConfig";

/** Browser side of the payment: Razorpay Checkout, remembering the paid access, receipt PDF. */

const STORE_KEY = "fbm-pdf-access";

export interface StoredAccess {
  token: string;
  exp: number;
  receipt: PaymentReceipt;
  /** name / date of birth / mobile of the biodata that was paid for */
  identity?: Identity;
}

export const loadAccess = (): StoredAccess | null => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const a = JSON.parse(raw) as StoredAccess;
    if (!a?.token || a.exp < Date.now()) {
      localStorage.removeItem(STORE_KEY);
      return null;
    }
    return a;
  } catch {
    return null;
  }
};

export const clearAccess = () => {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
};

export const saveAccess = (a: StoredAccess) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(a));
  } catch {
    /* private mode */
  }
};

export interface Identity {
  name?: string;
  dob?: string;
  phone?: string;
}

export type AuthResult = "ok" | "expired" | "different_person" | "error";

/**
 * Asked before EVERY download. The server checks that the paid window is open and that this is still
 * the same biodata (name / date of birth / mobile) that was paid for.
 */
export async function authorizeDownload(a: StoredAccess | null, identity: Identity): Promise<AuthResult> {
  if (!a) return "expired";
  try {
    const res = await fetch("/api/payment/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: a.token, identity }),
    });
    if (res.ok) return "ok";
    const j = await res.json().catch(() => ({}));
    return j?.reason === "different_person" ? "different_person" : "expired";
  } catch {
    return "error"; // network problem: never allow the download
  }
}

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface RazorpayCtor {
  new (opts: Record<string, unknown>): { open(): void; on(ev: string, cb: (r: { error?: { description?: string } }) => void): void };
}
declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.Razorpay) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load the payment window. Check your internet and try again."));
      };
      document.body.appendChild(s);
    });
  }
  return scriptPromise;
}

export class PaymentCancelled extends Error {
  constructor() {
    super("Payment cancelled");
  }
}

const PENDING_KEY = "fbm-pay-pending";

async function verifyOnServer(p: { orderId: string; paymentId: string; signature: string }, name?: string, identity?: Identity): Promise<StoredAccess> {
  const verifyRes = await fetch("/api/payment/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(p),
  });
  const v = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok) throw new Error(v?.error || "Verification failed");
  const receipt: PaymentReceipt = { ...v.receipt, name: name || undefined };
  const access: StoredAccess = { token: v.token, exp: v.exp, receipt, identity };
  saveAccess(access);
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
  return access;
}

/** Money was taken but verification could not finish (network): try again on the next visit. */
export async function retryPendingVerification(): Promise<StoredAccess | null> {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as { orderId: string; paymentId: string; signature: string; name?: string; identity?: Identity; at: number };
    if (Date.now() - p.at > 30 * 60 * 1000) {
      localStorage.removeItem(PENDING_KEY);
      return null;
    }
    return await verifyOnServer(p, p.name, p.identity);
  } catch {
    return null;
  }
}

/**
 * Opens Razorpay and waits for the payment. A download is only possible when the server has verified the
 * payment — a failed or cancelled payment always ends in an error (never in a PDF).
 */
export async function payForDownload(prefill: { name?: string; dob?: string; email?: string; contact?: string }): Promise<StoredAccess> {
  await loadCheckoutScript();

  const orderRes = await fetch("/api/payment/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: prefill.name, dob: prefill.dob, email: prefill.email, phone: prefill.contact }),
  });
  const order = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok) throw new Error(order?.error || "Could not start the payment");

  const paid = await new Promise<RazorpayResponse>((resolve, reject) => {
    let lastFailure = "";
    const rzp = new window.Razorpay!({
      key: order.keyId || PAYMENT_CONFIG.razorpayKeyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: PAYMENT_CONFIG.brandName,
      description: `${PAYMENT_CONFIG.itemName} (${formatInr(order.amount)})`,
      prefill: { name: prefill.name || "", email: prefill.email || "", contact: prefill.contact || "" },
      theme: { color: PAYMENT_CONFIG.themeColor },
      handler: (r: RazorpayResponse) => resolve(r),
      // the user may retry inside the window after a failure; only when it is closed do we give up
      modal: { ondismiss: () => reject(lastFailure ? new Error(`Payment failed: ${lastFailure}`) : new PaymentCancelled()) },
    });
    rzp.on("payment.failed", (r) => {
      lastFailure = r?.error?.description || "payment was not completed";
    });
    rzp.open();
  });

  try {
    localStorage.setItem(
      PENDING_KEY,
      JSON.stringify({ orderId: paid.razorpay_order_id, paymentId: paid.razorpay_payment_id, signature: paid.razorpay_signature, name: prefill.name, identity: { name: prefill.name, dob: prefill.dob, phone: prefill.contact }, at: Date.now() })
    );
  } catch {
    /* ignore */
  }
  try {
    return await verifyOnServer(
      { orderId: paid.razorpay_order_id, paymentId: paid.razorpay_payment_id, signature: paid.razorpay_signature },
      prefill.name,
      { name: prefill.name, dob: prefill.dob, phone: prefill.contact }
    );
  } catch (e) {
    throw new Error(
      `${e instanceof Error ? e.message : "Verification failed"}. If money was deducted, reopen this page — it will be re-checked automatically — or contact support with payment ID ${paid.razorpay_payment_id}.`
    );
  }
}

/** One-page A4 receipt as a PDF file (made in the browser). */
export async function downloadReceiptPdf(r: PaymentReceipt) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  pdf.setFillColor(122, 92, 20);
  pdf.rect(0, 0, W, 34, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(PAYMENT_CONFIG.brandName, 18, 16);
  pdf.setFontSize(11);
  pdf.setFont("helvetica", "normal");
  pdf.text("PAYMENT RECEIPT", 18, 25);

  pdf.setTextColor(30, 30, 30);
  const when = new Date(r.paidAt);
  const rows: [string, string][] = [
    ["Receipt No.", r.receiptNo],
    ["Date", when.toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })],
    ["Item", PAYMENT_CONFIG.itemName],
    ["Payment ID", r.paymentId],
    ["Order ID", r.orderId],
    ["Payment method", (r.method || "online").toUpperCase()],
    ...(r.name ? ([["Name", r.name]] as [string, string][]) : []),
    ...(r.email ? ([["Email", r.email]] as [string, string][]) : []),
    ...(r.contact ? ([["Mobile", r.contact]] as [string, string][]) : []),
    ["Status", "PAID"],
  ];
  let y = 52;
  pdf.setFontSize(11);
  for (const [k, v] of rows) {
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(110, 110, 110);
    pdf.text(k, 18, y);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(30, 30, 30);
    pdf.text(String(v), 70, y, { maxWidth: 120 });
    y += 10;
  }
  y += 4;
  pdf.setDrawColor(200, 200, 200);
  pdf.line(18, y, W - 18, y);
  y += 12;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("Amount paid", 18, y);
  pdf.text(`INR ${(r.amount / 100).toFixed(2)}`, W - 18, y, { align: "right" });
  y += 18;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(130, 130, 130);
  pdf.text("This is a computer generated receipt and does not need a signature.", 18, y);
  if (PAYMENT_CONFIG.supportEmail) pdf.text(`Support: ${PAYMENT_CONFIG.supportEmail}`, 18, y + 6);
  pdf.save(`receipt-${r.receiptNo}.pdf`);
}

/** Same rule as the server: nothing changed, or exactly one of name / date of birth / mobile changed. */
export function sameIdentity(a?: Identity, b?: Identity): boolean {
  if (!a || !b) return false;
  const n = (v?: string) => (v || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const d = (v?: string) => (v || "").replace(/\D/g, "");
  const ph = (v?: string) => (v || "").replace(/\D/g, "").slice(-10);
  const pairs: [string, string][] = [
    [n(a.name), n(b.name)],
    [d(a.dob), d(b.dob)],
    [ph(a.phone), ph(b.phone)],
  ];
  let match = 0;
  let diff = 0;
  for (const [x, y] of pairs) {
    if (!x && !y) continue;
    if (x && y && x === y) match++;
    else diff++;
  }
  return diff === 0 || (diff === 1 && match >= 2);
}
