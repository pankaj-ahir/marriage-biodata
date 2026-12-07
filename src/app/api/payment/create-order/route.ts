import { NextRequest, NextResponse } from "next/server";
import { clean, fingerprint, isConfigured, razorpay, serverConfig } from "@/lib/payment/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { name?, dob?, email?, phone? } -> creates a Razorpay order for the price set on the SERVER. */
export async function POST(req: NextRequest) {
  if (!isConfigured()) {
    return NextResponse.json(
      { error: "Payment is not set up yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (see .env.example)." },
      { status: 503 }
    );
  }
  try {
    const body = await req.json().catch(() => ({}));
    const c = serverConfig();
    const amount = Math.round(c.priceInr * 100); // rupees -> paise
    const order = await razorpay<{ id: string; amount: number; currency: string }>("/v1/orders", {
      method: "POST",
      body: {
        amount,
        currency: "INR",
        receipt: `mb_${Date.now()}`,
        notes: {
          item: c.itemName,
          name: clean(body.name),
          email: clean(body.email),
          phone: clean(body.phone, 20),
          // which biodata this payment is for (hashes only)
          fp: fingerprint({ name: clean(body.name), dob: clean(body.dob, 20), phone: clean(body.phone, 20) }),
        },
      },
    });
    return NextResponse.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: c.keyId });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not start the payment" }, { status: 502 });
  }
}
