import { NextRequest, NextResponse } from "next/server";
import { clean, sameBiodata, verifyToken } from "@/lib/payment/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { token, identity: { name, dob, phone } }
 * Asked before EVERY download. Allowed only while the paid window is open and the biodata is still the
 * same one that was paid for.
 *   401 expired / invalid token      -> pay again
 *   403 different_person             -> this looks like a new biodata, pay again
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const payload = verifyToken(body?.token);
  if (!payload) return NextResponse.json({ ok: false, reason: "expired" }, { status: 401 });

  const id = body?.identity || {};
  const identity = { name: clean(id.name), dob: clean(id.dob, 20), phone: clean(id.phone, 20) };
  if (!payload.f || !sameBiodata(payload.f, identity)) {
    return NextResponse.json({ ok: false, reason: "different_person" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, exp: payload.exp });
}
