import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/payment/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { token } -> { ok, exp } — is this "paid" token genuine and still valid? */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const payload = verifyToken(body?.token);
  if (!payload) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true, exp: payload.exp });
}
