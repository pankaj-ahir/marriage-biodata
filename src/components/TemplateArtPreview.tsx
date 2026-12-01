"use client";

import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { BiodataFormData } from "@/lib/types";
import { resolveGodSrc, isGodVisible } from "@/lib/godImages";
import { optionLabel } from "@/lib/fieldTranslations";
import { rowLabel, sectionTitle } from "@/lib/i18n";
import { getArtLayout } from "@/lib/templates";
import { orderedRows } from "@/lib/orderedRows";

/**
 * Preview for the artwork templates (Orange, Lotus, Red Velvet, Rose, Blue).
 * The page IS the template artwork (text-free copy of the gallery image) with the user's
 * data placed on top at the same positions, so what you pick is what you get.
 * Everything is sized in cqw (container width units) so screen preview, print/PDF and
 * mobile all render the same layout.
 */

const PAGE_RATIO = 1414 / 1000; // template artwork height / width

interface Props {
  data: BiodataFormData;
}

const TemplateArtPreview = forwardRef<HTMLDivElement, Props>(function TemplateArtPreview(
  { data },
  ref
) {
  const L = getArtLayout(data.templateId)!;
  const c = L.color;
  const profilePhotos = (Array.isArray(data.photoDataUrls) ? data.photoDataUrls.filter(Boolean) : data.photoDataUrl ? [data.photoDataUrl] : []).slice(0, 3);

  const bodyRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      cardRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as { current: HTMLDivElement | null }).current = node;
    },
    [ref]
  );

  type Row = [string, string | undefined];
  const personal: Row[] = orderedRows(data, "personal", [
    { key: "fullName", label: rowLabel(data.language, "fullName", "Full Name"), value: data.fullName },
    { key: "gender", label: rowLabel(data.language, "gender", "Gender"), value: data.gender ? optionLabel(data.language, data.gender) : "" },
    { key: "dob", label: rowLabel(data.language, "dob", "Date of Birth"), value: data.dob },
    { key: "height", label: rowLabel(data.language, "height", "Height"), value: data.height },
    { key: "nativePlace", label: rowLabel(data.language, "nativePlace", "Place of Birth"), value: data.nativePlace },
    { key: "religion", label: rowLabel(data.language, "religion", "Religion"), value: data.religion },
    { key: "caste", label: rowLabel(data.language, "caste", "Caste"), value: data.caste },
    { key: "rashi", label: rowLabel(data.language, "rashi", "Zodiac Sign"), value: data.rashi },
    { key: "nakshatra", label: rowLabel(data.language, "nakshatra", "Nakshatra"), value: data.nakshatra },
    { key: "manglik", label: rowLabel(data.language, "manglik", "Manglik"), value: data.manglik },
    { key: "gotra", label: rowLabel(data.language, "gotra", "Gotra"), value: data.gotra },
    { key: "education", label: rowLabel(data.language, "education", "Higher Education"), value: data.education },
    { key: "occupation", label: rowLabel(data.language, "occupation", "Occupation"), value: data.occupation },
  ]);
  const family: Row[] = orderedRows(data, "family", [
    { key: "fatherName", label: rowLabel(data.language, "fatherName", "Father's Name"), value: data.fatherName },
    { key: "fatherOccupation", label: rowLabel(data.language, "fatherOccupation", "Father's Occupation"), value: data.fatherOccupation },
    { key: "motherName", label: rowLabel(data.language, "motherName", "Mother's Name"), value: data.motherName },
    { key: "motherOccupation", label: rowLabel(data.language, "motherOccupation", "Mother's Occupation"), value: data.motherOccupation },
    { key: "siblings", label: rowLabel(data.language, "siblings", "Brothers / Sisters"), value: data.siblings },
    { key: "familyDetails", label: rowLabel(data.language, "familyDetails", "Family Background"), value: data.familyDetails },
  ]);
  const contact: Row[] = orderedRows(data, "contact", [
    { key: "phone", label: rowLabel(data.language, "phone", "Mobile Number"), value: data.phone },
    { key: "email", label: rowLabel(data.language, "email", "Email"), value: data.email },
    { key: "address", label: rowLabel(data.language, "address", "Address"), value: data.address },
  ]);
  const has = (rows: Row[]) => rows.filter(([, v]) => v && String(v).trim());

  // The main profile photo is printed on page 2 of the PDF, so page 1 has no photo frame
  // and the text may use the width the photo used to take.
  const photoOnPage2 = profilePhotos.length > 0;
  const baseColW = L.bodyW ?? L.photo.left - L.left - 2; // % width left for text beside the photo
  // Full width: from the left margin to the mirrored right margin (or the template's own right edge)
  const fullW = (L.right ?? 100 - L.left) - L.left;
  const colW = photoOnPage2 && !L.photo.round ? Math.max(baseColW, fullW) : baseColW;

  // One label column for the whole page, sized to the longest label (so "Alternate Mobile Number" never runs
  // into its value and every value lines up under every heading); limited to ~46% of the text width.
  const charW = L.rowFont * (L.labelBold ? 0.6 : 0.55);
  const longestLabel = Math.max(
    0,
    ...[...has(personal), ...has(family), ...has(contact)].map(([label]) => String(label).length)
  );
  const labelCol = Math.min(Math.max(L.labelW, longestLabel * charW), colW * 0.46);

  const title = data.biodataTitle?.trim() || L.defaults.title;
  const mantra = data.mantra?.trim() || L.defaults.mantra;


  // If the user filled a lot of fields, shrink the text block so it never runs off the page.
  // Card height is derived from its width (fixed page ratio) so we never measure before the
  // background image has loaded (that made the text shrink to the minimum).
  useLayoutEffect(() => {
    const recalc = () => {
      const card = cardRef.current;
      const body = bodyRef.current;
      if (!card || !body) return;
      const w = card.getBoundingClientRect().width;
      if (!w) return;
      const cardH = w * PAGE_RATIO;
      const topPx = (cardH * L.headY) / 100 - ((2 * L.headGap - L.pitch) / 2) * (w / 100);
      const avail = cardH * L.maxY - topPx;
      if (avail <= 0) return;

      // Shrinking a block also shrinks its width (transform), which left the right side of the page empty.
      // So the layout box is made wider by 1/scale: after scaling it spans exactly the full text width,
      // and fewer lines are needed. A few passes converge on the largest scale that fits.
      const heightAt = (sc: number) => {
        body.style.width = `${colW / sc}%`;
        return body.scrollHeight * sc; // rendered height
      };
      let s = 1;
      if (heightAt(1) > avail) {
        let lo = 0.4; // smallest allowed
        let hi = 1;
        for (let i = 0; i < 9; i++) {
          const mid = (lo + hi) / 2;
          if (heightAt(mid) <= avail) lo = mid;
          else hi = mid;
        }
        s = lo;
      }
      body.style.width = `${colW / s}%`;
      setScale((prev) => (Math.abs(prev - s) < 0.004 ? prev : s));
    };
    recalc();
    const card = cardRef.current;
    const body = bodyRef.current;
    const ro = typeof ResizeObserver !== "undefined" && card ? new ResizeObserver(recalc) : null;
    if (ro && card) ro.observe(card);
    if (ro && body) ro.observe(body); // text re-wraps when the webfont finishes loading
    void document.fonts?.ready.then(recalc);
    return () => ro?.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, L.headY, L.headGap, L.pitch, L.maxY, colW]);

  const section = (heading: string, rows: Row[], first: boolean): ReactNode => {
    const filled = has(rows);
    if (!filled.length) return null;
    const headLH = 2 * L.headGap - L.pitch;
    const sectionMargin = first ? 0 : L.secGap - L.pitch / 2 - headLH / 2;
    return (
      <div key={heading} style={{ marginTop: `${sectionMargin}cqw` }}>
        <div
          style={{
            fontSize: `${L.headFont}cqw`,
            lineHeight: `${headLH}cqw`,
            fontWeight: 700,
            color: c.heading,
            height: `${headLH}cqw`,
            display: "flex",
            alignItems: "center",
          }}
        >
          {L.headBox && c.headingBg ? (
            <span
              style={{
                display: "inline-block",
                marginLeft: `-${L.headBox.inset}cqw`,
                padding: `0 ${L.headBox.padX}cqw`,
                height: `${L.headBox.h}cqw`,
                lineHeight: `${L.headBox.h}cqw`,
                background: c.headingBg,
                color: c.headingText || "#fff",
                whiteSpace: "nowrap",
              }}
            >
              {heading}
            </span>
          ) : (
            heading
          )}
        </div>
        <div style={{ height: "0.14cqw", background: c.heading, opacity: 0.35, margin: `0 0 ${L.pitch * 0.18}cqw` }} />
        {filled.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "grid",
              gridTemplateColumns: `${labelCol}cqw 1.5cqw minmax(0,1fr)`,
              fontSize: `${L.rowFont}cqw`,
              lineHeight: `${L.pitch}cqw`,
              color: c.text,
            }}
          >
            <span style={{ color: c.label, overflowWrap: "anywhere", fontWeight: L.labelBold ? 700 : undefined }}>{label}</span>
            <span>{L.colon === false ? "" : ":"}</span>
            <span style={{ overflowWrap: "anywhere", whiteSpace: "pre-line" }}>{value}</span>
          </div>
        ))}
      </div>
    );
  };

  const godIcon = (size: number) => {
    if (!isGodVisible(data)) return null;
    const g = resolveGodSrc(data.godImage);
    const circle: CSSProperties = L.header.circleIcon
      ? {
          borderRadius: "50%",
          border: `0.35cqw solid ${c.photoBorder}`,
          background: "linear-gradient(#fff8e7,#f5e6c8)",
          overflow: "hidden",
        }
      : {};
    return (
      <span
        style={{
          width: `${size}cqw`,
          height: `${size}cqw`,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          lineHeight: 1,
          ...circle,
        }}
        aria-hidden
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={g} alt="" style={{ width: "72%", height: "72%", objectFit: "contain" }} />
      </span>
    );
  };

  const titleStyle: CSSProperties = {
    fontSize: `${L.header.titleFont}cqw`,
    fontWeight: 700,
    color: c.title,
    whiteSpace: "nowrap",
    lineHeight: 1.2,
  };

  return (
    <div
      ref={setRefs}
      data-biodata-preview
      data-main-photo-page2={photoOnPage2 ? "1" : undefined}
      data-photo-radius={data.photoRadius ?? 3}
      data-extra-photo-0={profilePhotos[0] || ""}
      data-extra-photo-1={profilePhotos[1] || ""}
      data-extra-photo-2={profilePhotos[2] || ""}
      data-page-bg={L.bg}
      data-page2={L.page2 ? `${L.page2.x},${L.page2.top},${L.page2.bottom}` : ""}
      id="biodata-preview-card"
      className="relative mx-auto w-full max-w-[480px] overflow-hidden shadow-xl"
      style={{
        containerType: "inline-size",
        aspectRatio: "1000 / 1414",
        fontFamily: L.font || "var(--font-mukta), 'Noto Sans Devanagari', 'Segoe UI', sans-serif",
      }}
    >
      {/* Template artwork (text-free). In-flow so the card keeps the exact A4 ratio in print. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={L.bg} alt="" draggable={false} style={{ display: "block", width: "100%", height: "auto" }} />

      <div id="biodata-print-inner" style={{ position: "absolute", inset: 0 }}>
        {/* Header */}
        {L.header.none ? null : L.header.stacked ? (
          <>
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `calc(${L.header.y}% - ${L.header.titleFont * 0.6}cqw)`,
                textAlign: "center",
                ...titleStyle,
              }}
            >
              {title}
            </div>
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `calc(${L.header.iconY}% - ${L.header.iconSize / 2}cqw)`,
                display: "flex",
                justifyContent: "center",
              }}
            >
              {godIcon(L.header.iconSize)}
            </div>
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: `calc(${L.header.mantraY}% - ${L.header.titleFont * 0.6}cqw)`,
                textAlign: "center",
                ...titleStyle,
              }}
            >
              {mantra}
            </div>
          </>
        ) : (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `calc(${L.header.y}% - ${L.header.iconSize / 2}cqw)`,
              height: `${L.header.iconSize}cqw`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "3cqw",
            }}
          >
            <span style={titleStyle}>{title}</span>
            {godIcon(L.header.iconSize)}
            <span style={titleStyle}>{mantra}</span>
          </div>
        )}

        {/* Details */}
        <div
          ref={bodyRef}
          style={{
            position: "absolute",
            left: `${L.left}%`,
            width: `${colW / scale}%`,
            top: `calc(${L.headY}% - ${(2 * L.headGap - L.pitch) / 2}cqw)`,
            transform: scale < 1 ? `scale(${scale})` : undefined,
            transformOrigin: "top left",
          }}
        >
          {(() => {
            let first = true;
            const out: ReactNode[] = [];
            for (const [h, rows] of [
              [sectionTitle(data.language, "personalDetails", "Personal Details"), personal],
              [sectionTitle(data.language, "familyDetails", "Family Details"), family],
              [sectionTitle(data.language, "contactDetails", "Contact Details"), contact],
            ] as [string, Row[]][]) {
              const node = section(h, rows, first);
              if (node) {
                out.push(node);
                first = false;
              }
            }
            return out;
          })()}
        </div>

        {/* Photo */}
        <div
          style={{
            position: "absolute",
            left: `${L.photo.left}%`,
            top: `${L.photo.top}%`,
            width: `${L.photo.w}cqw`,
            height: `${L.photo.h}cqw`,
            display: photoOnPage2 ? "none" : undefined,
            border: L.photo.round ? "none" : `0.4cqw solid ${c.photoBorder}`,
            borderRadius: L.photo.round ? "50%" : "0.6cqw",
            overflow: "hidden",
            background: "rgba(128,128,128,0.18)",
            boxSizing: "border-box",
          }}
        >
          {profilePhotos.length ? (
            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {/* The main profile photo must use the entire photo frame.
                  Additional photos are rendered on the dedicated extra-photo page.
                  The old grid divided this frame into 2/3 rows when multiple photos
                  were selected, making the main image appear unnecessarily tiny. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={profilePhotos[0]}
                alt={`${data.fullName || "Photo"} 1`}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: L.photo.round ? "cover" : "contain",
                  objectPosition: "center",
                  display: "block",
                  userSelect: "none",
                }}
              />
            </div>
          ) : (
            <div
              style={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                color: c.text,
                opacity: 0.5,
              }}
            >
              <span style={{ fontSize: "7cqw", lineHeight: 1 }}>👤</span>
              <span style={{ fontSize: "1.6cqw", letterSpacing: "0.2em", marginTop: "1cqw" }}>PHOTO</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default TemplateArtPreview;
