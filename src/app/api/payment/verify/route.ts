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
    let payment = await razorpay<RzpPayment>(`/v1/payments/${encodeURIComponent(paymentId)}`);
    if (payment.order_id !== orderId || payment.amount !== expected) {
      return NextResponse.json({ error: "Payment does not match the order" }, { status: 400 });
    }
    // If the account is not on automatic capture, capture it now
    if (payment.status === "authorized") {
      payment = await razorpay<RzpPayment>(`/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
        method: "POST",
        body: { amount: expected, currency: "INR" },
      });
    }
    if (payment.status !== "captured") {
      return NextResponse.json({ error: `Payment is ${payment.status}, not completed` }, { status: 402 });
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
    // the fingerprint was stored on the order by OUR server when the order was created
    const order = await razorpay<{ notes?: Record<string, string> }>(`/v1/orders/${encodeURIComponent(orderId)}`);
    const fp = typeof order.notes?.fp === "string" ? order.notes.fp : "";
    const exp = Date.now() + c.accessMinutes * 60 * 1000;
    const token = signToken({ p: paymentId, o: orderId, a: payment.amount, exp, f: fp });
    return NextResponse.json({ ok: true, token, exp, receipt });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Verification failed" }, { status: 502 });
  }
}
