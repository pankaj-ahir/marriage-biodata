"use client";

import { useEffect } from "react";
import { PAYMENT_CONFIG, formatInr, type PaymentReceipt } from "@/lib/paymentConfig";
import { downloadReceiptPdf } from "@/lib/payment/client";

interface Props {
  receipt: PaymentReceipt;
  minutes: number;
  expiresAt: number | null;
  busy: boolean;
  onDownloadBiodata: () => void;
  onClose: () => void;
}

/** Shown after a successful payment: receipt details + the Download buttons. */
export default function PaymentReceiptModal({ receipt, minutes, expiresAt, busy, onDownloadBiodata, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows: [string, string][] = [
    ["Receipt No.", receipt.receiptNo],
    ["Date", new Date(receipt.paidAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })],
    ["Item", PAYMENT_CONFIG.itemName],
    ["Payment ID", receipt.paymentId],
    ["Amount paid", formatInr(receipt.amount)],
  ];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-3 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Payment receipt"
      onClick={onClose}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-green-100 text-2xl text-green-700" aria-hidden>
            ✓
          </span>
          <div>
            <h2 className="text-lg font-bold text-[#1c1917]">Payment successful</h2>
            <p className="text-xs text-stone-500">Your biodata PDF is ready to download.</p>
          </div>
        </div>

        <dl className="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-[#faf6eb]/50 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-start justify-between gap-4 px-4 py-2.5">
              <dt className="shrink-0 text-stone-500">{k}</dt>
              <dd className="break-all text-right font-semibold text-[#1c1917]">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 grid gap-2.5">
          <button
            type="button"
            onClick={onDownloadBiodata}
            disabled={busy}
            className="rounded-xl bg-gradient-to-r from-[#f5a623] to-[#e67e22] px-5 py-3 text-sm font-bold text-white shadow-md transition hover:from-[#e67e22] hover:to-[#d35400] disabled:opacity-60"
          >
            {busy ? "Generating PDF…" : "↓ Download Biodata PDF"}
          </button>
          <button
            type="button"
            onClick={() => void downloadReceiptPdf(receipt)}
            className="rounded-xl border border-[#c4a35a] bg-white px-5 py-2.5 text-sm font-semibold text-[#7a5c14] transition hover:bg-[#faf6eb]"
          >
            Download receipt (PDF)
          </button>
          <button type="button" onClick={onClose} className="rounded-xl px-5 py-2 text-sm font-medium text-stone-500 hover:text-stone-800">
            Close
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-stone-500">
          You can edit and download this same biodata again free for {minutes} minutes
          {expiresAt ? ` (until ${new Date(expiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })})` : ""}.
          A different person&apos;s biodata needs a new payment.
        </p>
      </div>
    </div>
  );
}
