import { NextRequest, NextResponse } from "next/server";
import { isConfigured, razorpay, serverConfig, signToken, verifyCheckoutSignature, clean } from "@/lib/payment/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RzpPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  email?: string;
  contact?: string;
  created_at?: number;
  notes?: unknown;
}

/**
 * POST { orderId, paymentId, signature }
 * 1. checks the Razorpay signature, 2. re-reads the payment from Razorpay (amount, order, status),
 * 3. returns the receipt and a signed access token that unlocks the PDF download.
 */
export async function POST(req: NextRequest) {
  if (!isConfigured()) return NextResponse.json({ error: "Payment is not configured" }, { status: 503 });
  try {
    const body = await req.json().catch(() => ({}));
    const orderId = clean(body.orderId, 60);
    const paymentId = clean(body.paymentId, 60);
    const signature = clean(body.signature, 200);
    if (!verifyCheckoutSignature(orderId, paymentId, signature)) {
      return NextResponse.json({ error: "Payment signature is not valid" }, { status: 400 });
    }

    const c = serverConfig();
    const expected = Math.round(c.priceInr * 100);
    const [first, order] = await Promise.all([
      razorpay<RzpPayment>(`/v1/payments/${encodeURIComponent(paymentId)}`),
      razorpay<{ notes?: Record<string, string> | []; }>(`/v1/orders/${encodeURIComponent(orderId)}`),
    ]);
    let payment = first;
    if (payment.order_id !== orderId || payment.amount !== expected) {
      return NextResponse.json({ error: "Payment does not match the order" }, { status: 400 });
    }
    // If the account is not on automatic capture, capture it now (a second call finds it already captured)
    if (payment.status === "authorized") {
      payment = await razorpay<RzpPayment>(`/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
        method: "POST",
        body: { amount: expected, currency: "INR" },
      });
    }
    if (payment.status !== "captured") {
      return NextResponse.json({ error: `Payment is ${payment.status}, not completed` }, { status: 402 });
    }

    // ONE claim per payment: the first successful verification writes claimed_at into the payment notes
    // (Razorpay is our database). Later calls with the same signature get the SAME window, never a new one,
    // so a saved payment id + signature cannot be replayed for more free time.
    const pnotes = ((payment as { notes?: unknown }).notes && !Array.isArray((payment as { notes?: unknown }).notes)
      ? (payment as { notes: Record<string, string> }).notes
      : {}) as Record<string, string>;
    let claimedAt = Number(pnotes.claimed_at) || 0;
    if (!claimedAt) {
      claimedAt = Date.now();
      try {
        await razorpay(`/v1/payments/${encodeURIComponent(paymentId)}`, {
          method: "PATCH",
          body: { notes: { ...pnotes, claimed_at: String(claimedAt) } },
        });
      } catch (e) {
        console.error("Could not mark the payment as claimed", e);
      }
    }
    const exp = claimedAt + c.accessMinutes * 60 * 1000;
    if (exp < Date.now()) {
      return NextResponse.json(
        { error: "The free-edit window of this payment has already ended. Please make a new payment." },
        { status: 410 }
      );
    }

    const paidAt = (payment.created_at ? payment.created_at * 1000 : Date.now()) || Date.now();
    const d = new Date(paidAt);
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const receipt = {
      receiptNo: `MB-${ymd}-${paymentId.slice(-6).toUpperCase()}`,
      paymentId,
      orderId,
      amount: payment.amount,
      currency: payment.currency,
      method: payment.method,
      paidAt,
      email: payment.email,
      contact: payment.contact,
    };
    const fp = typeof (order.notes as Record<string, string> | undefined)?.fp === "string" ? (order.notes as Record<string, string>).fp : "";
    const token = signToken({ p: paymentId, o: orderId, a: payment.amount, exp, f: fp });
    return NextResponse.json({ ok: true, token, exp, receipt });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Verification failed" }, { status: 502 });
  }
}
