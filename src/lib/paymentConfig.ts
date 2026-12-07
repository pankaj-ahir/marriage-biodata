/**
 * Payment settings (shared by the browser and the server).
 *
 * Change the PRICE or the KEYS later without touching any code:
 *   - set them in .env.local (local) or in your hosting dashboard (Vercel -> Settings -> Environment Variables)
 *   - see .env.example for every variable
 *
 * The price shown to the user comes from here, but the amount that is really charged is read again
 * on the SERVER when the order is created, so it cannot be changed from the browser.
 */
const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const PAYMENT_DEFAULTS = {
  /** Price of one biodata PDF in rupees */
  priceInr: 20,
  currency: "INR",
  /** Name shown on the payment window and on the receipt */
  brandName: "Marriage Biodata",
  itemName: "Marriage Biodata PDF",
  /** After paying, the SAME biodata can be edited and downloaded again for this many minutes */
  accessMinutes: 30,
  /** Accent colour of the Razorpay window */
  themeColor: "#7a5c14",
  supportEmail: "",
} as const;

export const PAYMENT_CONFIG = {
  /** false = downloads are free again (set NEXT_PUBLIC_PAYMENT_ENABLED=false) */
  enabled: process.env.NEXT_PUBLIC_PAYMENT_ENABLED !== "false",
  priceInr: num(process.env.NEXT_PUBLIC_PDF_PRICE_INR, PAYMENT_DEFAULTS.priceInr),
  currency: PAYMENT_DEFAULTS.currency,
  brandName: process.env.NEXT_PUBLIC_BRAND_NAME || PAYMENT_DEFAULTS.brandName,
  itemName: process.env.NEXT_PUBLIC_PAYMENT_ITEM_NAME || PAYMENT_DEFAULTS.itemName,
  accessMinutes: num(process.env.NEXT_PUBLIC_ACCESS_MINUTES, PAYMENT_DEFAULTS.accessMinutes),
  themeColor: process.env.NEXT_PUBLIC_PAYMENT_THEME_COLOR || PAYMENT_DEFAULTS.themeColor,
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || PAYMENT_DEFAULTS.supportEmail,
  /** Public key id (rzp_test_... / rzp_live_...). The SECRET key lives only on the server. */
  razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
} as const;

export interface PaymentReceipt {
  receiptNo: string;
  paymentId: string;
  orderId: string;
  /** in paise (₹20 = 2000) */
  amount: number;
  currency: string;
  method?: string;
  /** ms since epoch */
  paidAt: number;
  name?: string;
  email?: string;
  contact?: string;
}

export const formatInr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
