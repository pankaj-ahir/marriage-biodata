"use client";

import { BiodataFormData } from "@/lib/types";
import { getArtLayout } from "@/lib/templates";

/**
 * Small live preview of the photo page (same template artwork, same safe area, same corners and size
 * as the real page), so the user sees the effect of "Corners" and "Size" immediately.
 */
export default function PhotoLivePreview({ data }: { data: BiodataFormData }) {
  const layout = getArtLayout(data.templateId);
  const bg = layout?.bg;
  const m = layout?.page2 ?? { x: 22, top: 34, bottom: 34 }; // mm on A4 (210 x 297)
  const photos = Array.isArray(data.photoDataUrls) ? data.photoDataUrls.filter(Boolean) : [];
  const photo = photos[0] || data.photoDataUrl;
  if (!photo) return null;
  const r = data.photoRadius ?? 3;
  const size = data.photoSize ?? 100;
  return (
    <div className="w-[112px] shrink-0">
      <div
        className="flex items-center justify-center overflow-hidden rounded border border-stone-300 bg-white shadow"
        style={{
          aspectRatio: "210 / 297",
          padding: bg ? `${(m.top / 210) * 100}% ${(m.x / 210) * 100}% ${(m.bottom / 210) * 100}%` : "6%",
          backgroundImage: bg ? `url(${bg})` : undefined,
          backgroundSize: "100% 100%",
        }}
      >
        <div className="flex h-full w-full items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo}
            alt="Photo page preview"
            draggable={false}
            className="object-contain"
            style={{ borderRadius: `${r}%`, maxWidth: `${size}%`, maxHeight: `${size}%` }}
          />
        </div>
      </div>
      <p className="mt-1 text-center text-[10px] font-medium text-stone-500">Live preview</p>
    </div>
  );
}
