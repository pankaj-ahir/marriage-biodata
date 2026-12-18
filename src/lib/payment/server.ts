import crypto from "node:crypto";
import { PAYMENT_DEFAULTS } from "@/lib/paymentConfig";

/** Server-only helpers for Razorpay + the signed "paid" token. Never import this from a client component. */

const readNum = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function serverConfig() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET || "",
    /** Use another base URL only for local testing with a mock server */
    apiBase: (process.env.RAZORPAY_API_BASE || "https://api.razorpay.com").replace(/\/$/, ""),
    tokenSecret: process.env.PAYMENT_TOKEN_SECRET || process.env.RAZORPAY_KEY_SECRET || "",
    /** price in rupees – always read on the server so the browser cannot change it */
    priceInr: readNum(process.env.PDF_PRICE_INR || process.env.NEXT_PUBLIC_PDF_PRICE_INR, PAYMENT_DEFAULTS.priceInr),
    accessMinutes: 30, // fixed policy: same paid biodata can be edited/downloaded for 30 minutes only
    itemName: process.env.NEXT_PUBLIC_PAYMENT_ITEM_NAME || PAYMENT_DEFAULTS.itemName,
    enabled: process.env.NEXT_PUBLIC_PAYMENT_ENABLED !== "false",
  };
}

export function isConfigured(): boolean {
  const c = serverConfig();
  return !!(c.keyId && c.keySecret);
}

/**
 * Calls the Razorpay REST API. Every call has a timeout and is retried once on a network error / 5xx,
 * so one slow moment does not fail a customer's payment.
 */
export async function razorpay<T = Record<string, unknown>>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const c = serverConfig();
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${c.apiBase}${path}`, {
        method: init?.method || "GET",
        headers: {
          Authorization: "Basic " + Buffer.from(`${c.keyId}:${c.keySecret}`).toString("base64"),
          "Content-Type": "application/json",
        },
        body: init?.body ? JSON.stringify(init.body) : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
      if (res.status >= 500 && attempt === 0) {
        lastErr = new Error(`Razorpay error ${res.status}`);
        continue;
      }
      if (!res.ok) throw new RazorpayHttpError(json?.error?.description || `Razorpay error ${res.status}`, res.status);
      return json;
    } catch (e) {
      if (e instanceof RazorpayHttpError) throw e; // a real answer from Razorpay (4xx): do not retry
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Could not reach Razorpay");
}

export class RazorpayHttpError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const safeEqual = (a: string, b: string) => {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && crypto.timingSafeEqual(A, B);
};

/** Razorpay Checkout signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret) */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  const { keySecret } = serverConfig();
  if (!keySecret || !orderId || !paymentId || !signature) return false;
  const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

export interface AccessPayload {
  /** payment id */
  p: string;
  /** order id */
  o: string;
  /** amount in paise */
  a: number;
  /** expiry, ms since epoch */
  exp: number;
  /** identity fingerprint of the biodata that was paid for ("name.dob.mobile" hashes) */
  f: string;
}

const b64 = (s: string) => Buffer.from(s).toString("base64url");

export function signToken(payload: AccessPayload): string {
  const { tokenSecret } = serverConfig();
  const body = b64(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", tokenSecret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyToken(token: unknown): AccessPayload | null {
  if (typeof token !== "string" || token.length > 2000) return null;
  const { tokenSecret } = serverConfig();
  if (!tokenSecret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", tokenSecret).update(body).digest("base64url");
  if (!safeEqual(expected, sig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AccessPayload;
    if (!payload || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export const clean = (v: unknown, max = 80) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max) : "");

// ───────── "same biodata" check ─────────
export interface Identity {
  name?: string;
  dob?: string;
  phone?: string;
}

const norm = {
  name: (v?: string) => (v || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""),
  dob: (v?: string) => (v || "").replace(/\D/g, ""),
  phone: (v?: string) => (v || "").replace(/\D/g, "").slice(-10),
};

const h = (field: string, value: string) =>
  value ? crypto.createHmac("sha256", serverConfig().tokenSecret).update(`id|${field}|${value}`).digest("hex").slice(0, 16) : "-";

/** "name.dob.mobile" — hashes only, never the raw values */
export function fingerprint(id: Identity): string {
  return [h("n", norm.name(id.name)), h("d", norm.dob(id.dob)), h("p", norm.phone(id.phone))].join(".");
}

/**
 * Same biodata = none of name / date of birth / mobile changed, or exactly ONE of them changed
 * while the other two still match (a typo fix, a new number). Two or more changes = a different person.
 */
export function sameBiodata(paidFp: string, current: Identity): boolean {
  const a = paidFp.split(".");
  const b = fingerprint(current).split(".");
  if (a.length !== 3 || b.length !== 3) return false;
  let match = 0;
  let diff = 0;
  for (let i = 0; i < 3; i++) {
    if (a[i] === "-" || b[i] === "-") {
      diff += a[i] === b[i] ? 0 : 1; // a field was added/removed after paying counts as a change
      continue;
    }
    if (a[i] === b[i]) match++;
    else diff++;
  }
  return diff === 0 || (diff === 1 && match >= 2);
}
