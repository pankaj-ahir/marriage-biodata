import { PAYMENT_CONFIG, formatInr, type PaymentReceipt } from "@/lib/paymentConfig";

/** Browser side of the payment: Razorpay Checkout, remembering the paid access, receipt PDF. */

const STORE_KEY = "fbm-pdf-access";

export interface StoredAccess {
  token: string;
  exp: number;
  receipt: PaymentReceipt;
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

export const saveAccess = (a: StoredAccess) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(a));
  } catch {
    /* private mode */
  }
};

/** Asks the server whether the stored token is still genuine. */
export async function accessIsValid(a: StoredAccess | null): Promise<boolean> {
  if (!a) return false;
  try {
    const res = await fetch("/api/payment/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: a.token }),
    });
    return res.ok;
  } catch {
    return false;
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

/** Opens Razorpay, waits for the payment, verifies it on the server, returns token + receipt. */
export async function payForDownload(prefill: { name?: string; email?: string; contact?: string }): Promise<StoredAccess> {
  await loadCheckoutScript();

  const orderRes = await fetch("/api/payment/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: prefill.name, email: prefill.email, phone: prefill.contact }),
  });
  const order = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok) throw new Error(order?.error || "Could not start the payment");

  const paid = await new Promise<RazorpayResponse>((resolve, reject) => {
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
      modal: { ondismiss: () => reject(new PaymentCancelled()) },
    });
    rzp.on("payment.failed", (r) => reject(new Error(r?.error?.description || "Payment failed")));
    rzp.open();
  });

  const verifyRes = await fetch("/api/payment/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId: paid.razorpay_order_id, paymentId: paid.razorpay_payment_id, signature: paid.razorpay_signature }),
  });
  const v = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok) {
    throw new Error(
      `${v?.error || "Verification failed"}. If money was deducted, contact support with payment ID ${paid.razorpay_payment_id}.`
    );
  }
  const receipt: PaymentReceipt = { ...v.receipt, name: prefill.name || undefined };
  const access: StoredAccess = { token: v.token, exp: v.exp, receipt };
  saveAccess(access);
  return access;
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
