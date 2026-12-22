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

const PAGE_H = 141.4; // page height in cqw (page width = 100cqw)

interface Props {
  data: BiodataFormData;
}

type Row = [string, string | undefined];
/** one row (or the next part of a very long row) placed on a page */
type Item = { ri: number; text?: string; cont?: boolean };
/** the part of section `si` that sits on one page */
type Slice = { si: number; items: Item[] };
type Measured = { head: number; rows: number[] };

const TemplateArtPreview = forwardRef<HTMLDivElement, Props>(function TemplateArtPreview(
  { data },
  ref
) {
  const L = getArtLayout(data.templateId)!;
  const c = L.color;
  const profilePhotos = (Array.isArray(data.photoDataUrls) ? data.photoDataUrls.filter(Boolean) : data.photoDataUrl ? [data.photoDataUrl] : []).slice(0, 3);

  const measureRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      wrapRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as { current: HTMLDivElement | null }).current = node;
    },
    [ref]
  );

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
  ]);
  const education: Row[] = orderedRows(data, "education", [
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

  const sections = [
    { title: sectionTitle(data.language, "personalDetails", "Personal Details"), rows: has(personal) },
    { title: sectionTitle(data.language, "educationCareer", "Education & Career"), rows: has(education) },
    { title: sectionTitle(data.language, "familyDetails", "Family Details"), rows: has(family) },
    { title: sectionTitle(data.language, "contactDetails", "Contact Details"), rows: has(contact) },
  ].filter((sec) => sec.rows.length);

  // The main profile photo is printed on its own page, so no page has a photo frame and the text
  // uses the whole writing area. (Templates with a round photo ring in the artwork keep their narrower column.)
  const photoOnPage2 = profilePhotos.length > 0;
  const baseColW = L.bodyW ?? L.photo.left - L.left - 2;
  const fullW = (L.right ?? 100 - L.left) - L.left;
  const colW = L.photo.round ? baseColW : Math.max(baseColW, fullW);

  // One label column for the whole biodata, sized to the longest label.
  const charW = L.rowFont * (L.labelBold ? 0.6 : 0.55);
  const longestLabel = Math.max(0, ...sections.flatMap((sec) => sec.rows.map(([label]) => String(label).length)));
  const labelCol = Math.min(Math.max(L.labelW, longestLabel * charW), colW * 0.46);

  const title = data.biodataTitle?.trim() || L.defaults.title;
  const mantra = data.mantra?.trim() || L.defaults.mantra;

  // ---- geometry (cqw) -------------------------------------------------------------------------
  const headLH = 2 * L.headGap - L.pitch;
  const secMargin = L.secGap - L.pitch / 2 - headLH / 2;
  const top1 = (L.headY / 100) * PAGE_H - headLH / 2;
  // continuation pages start where the header started
  const hd = L.header;
  const contTopPct =
    L.contTop ??
    (hd.none
      ? L.headY - 6
      : Math.max(
          4,
          Math.min(
            hd.y,
            hd.stacked ? hd.mantraY ?? hd.y : hd.y,
            hd.stacked && hd.iconSize ? (hd.iconY ?? hd.y) - hd.iconSize / 2 / 1.414 : 100
          ) + 1.5
        ));
  const top2 = (contTopPct / 100) * PAGE_H;
  const bottom = L.maxY * PAGE_H;
  const avail1 = bottom - top1;
  const avail2 = bottom - top2;

  // ---- pagination: sections are never cut in the middle ---------------------------------------
  const allOnOne: Slice[][] = [sections.map((sec, si) => ({ si, items: sec.rows.map((_, ri) => ({ ri })) }))];
  const [pages, setPages] = useState<Slice[][]>(allOnOne);
  const [heights, setHeights] = useState<number[]>([]); // used height of each page (cqw)
  const sig = JSON.stringify(sections) + `|${colW}|${labelCol}|${L.rowFont}|${L.pitch}|${avail1}|${avail2}`;

  useLayoutEffect(() => {
    let cancelled = false;
    const measure = () => {
      const root = measureRef.current;
      if (!root || cancelled) return;
      const w = root.getBoundingClientRect().width;
      if (!w) return;
      const k = w / 100;
      const secEls = Array.from(root.querySelectorAll<HTMLElement>("[data-sec]"));
      if (secEls.length !== sections.length) return;
      const m: Measured[] = secEls.map((el) => ({
        head: (el.querySelector<HTMLElement>("[data-head]")?.getBoundingClientRect().height ?? 0) / k,
        rows: Array.from(el.querySelectorAll<HTMLElement>("[data-row]")).map((r) => r.getBoundingClientRect().height / k),
      }));

      const out: Slice[][] = [[]];
      let used = 0;
      let cap = avail1;
      const page = () => out[out.length - 1];
      const hs: number[] = [];
      const newPage = () => {
        hs.push(used);
        out.push([]);
        used = 0;
        cap = avail2;
      };
      /** split text at a word boundary: the first `k` words and the rest */
      const splitWords = (text: string, k: number): [string, string] => {
        const tokens = text.split(/(\s+)/);
        let words = 0;
        let i = 0;
        for (; i < tokens.length; i++) {
          if (tokens[i] && !/^\s+$/.test(tokens[i])) {
            words++;
            if (words === k) break;
          }
        }
        return [tokens.slice(0, i + 1).join("").trim(), tokens.slice(i + 1).join("").trim()];
      };
      const allItems = (si: number): Item[] => sections[si].rows.map((_, ri) => ({ ri }));

      m.forEach((sec, si) => {
        const total = sec.head + sec.rows.reduce((a, b) => a + b, 0);
        const gap = page().length ? secMargin : 0;
        // 1. the whole section fits on this page
        if (used + gap + total <= cap) {
          page().push({ si, items: allItems(si) });
          used += gap + total;
          return;
        }
        // 2. it fits on a page of its own -> the whole section moves to the next page (never cut in the middle)
        if (page().length && total <= avail2) {
          newPage();
          page().push({ si, items: allItems(si) });
          used = total;
          return;
        }
        // 3. longer than a page: fill pages row by row, very long rows are split by lines
        if (page().length && cap - used < gap + sec.head + L.pitch * 3) newPage();
        let slice: Slice = { si, items: [] };
        used += page().length ? gap + sec.head : sec.head;
        page().push(slice);
        const startNewSlice = () => {
          newPage();
          slice = { si, items: [] };
          page().push(slice);
          used = sec.head; // heading is repeated on the next page
        };
        sections[si].rows.forEach(([, value], ri) => {
          let text = String(value ?? "");
          let h = sec.rows[ri];
          let lines = Math.max(1, Math.round(h / L.pitch));
          let cont = false;
          let guard = 0;
          while (guard++ < 200) {
            if (used + h <= cap) {
              slice.items.push(cont || text !== String(value ?? "") ? { ri, text, cont } : { ri });
              used += h;
              return;
            }
            const fresh = slice.items.length === 0;
            const availLines = Math.floor((cap - used) / L.pitch);
            if (lines >= 6 && availLines >= 4) {
              // fill the rest of this page, keep one spare line for word-wrap differences
              const take = availLines - 1;
              const words = text.split(/\s+/).filter(Boolean).length;
              const k = Math.max(1, Math.min(words - 1, Math.floor((words * take) / lines)));
              const [first, rest] = splitWords(text, k);
              slice.items.push({ ri, text: first, cont });
              used = cap; // this page is full
              if (!rest) return;
              text = rest;
              lines = Math.max(1, lines - take);
              h = lines * L.pitch;
              cont = true;
              startNewSlice();
              continue;
            }
            if (fresh) {
              // nothing better possible on an empty page
              slice.items.push({ ri, text, cont });
              used += h;
              return;
            }
            startNewSlice();
          }
        });
      });
      hs.push(used);
      const keep = out.map((p, i) => (p.length ? i : -1)).filter((i) => i >= 0);
      const next = keep.map((i) => out[i]);
      const nextH = keep.map((i) => hs[i] ?? 0);
      setPages((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      setHeights((prev) => (JSON.stringify(prev) === JSON.stringify(nextH) ? prev : nextH));
    };
    measure();
    const t = window.setTimeout(measure, 250); // after webfonts / layout settle
    void document.fonts?.ready.then(measure);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const renderSection = (si: number, items: Item[], withMargin: boolean): ReactNode => {
    const sec = sections[si];
    if (!sec) return null;
    return (
      <div key={`${si}-${items[0]?.ri ?? 0}-${items[0]?.cont ? "c" : "n"}`} data-sec style={{ marginTop: withMargin ? `${secMargin}cqw` : 0 }}>
        <div data-head>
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
                {sec.title}
              </span>
            ) : (
              sec.title
            )}
          </div>
        </div>
        {items.map((it, i) => {
          const [label, value] = sec.rows[it.ri];
          return (
            <div
              key={`${it.ri}-${i}`}
              data-row
              style={{
                display: "grid",
                gridTemplateColumns: `${labelCol}cqw 1.5cqw minmax(0,1fr)`,
                fontSize: `${L.rowFont}cqw`,
                lineHeight: `${L.pitch}cqw`,
                color: c.text,
              }}
            >
              <span style={{ color: c.label, overflowWrap: "anywhere", fontWeight: L.labelBold ? 700 : undefined }}>{it.cont ? "" : label}</span>
              <span>{L.colon === false || it.cont ? "" : ":"}</span>
              <span style={{ overflowWrap: "anywhere", whiteSpace: "pre-line" }}>{it.text ?? value}</span>
            </div>
          );
        })}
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

  const fontFamily = L.font || "var(--font-mukta), 'Noto Sans Devanagari', 'Segoe UI', sans-serif";

  const header = L.header.none ? null : L.header.stacked ? (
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
  );

  const bodyStyle = (topCqw: number): CSSProperties => ({
    position: "absolute",
    left: `${L.left}%`,
    width: `${colW}%`,
    top: `${topCqw}cqw`,
  });

  return (
    <div
      ref={setRefs}
      data-biodata-preview
      data-main-photo-page2={photoOnPage2 ? "1" : undefined}
      data-photo-radius={data.photoRadius ?? 3}
      data-photo-size={data.photoSize ?? 100}
      data-extra-photo-0={profilePhotos[0] || ""}
      data-extra-photo-1={profilePhotos[1] || ""}
      data-extra-photo-2={profilePhotos[2] || ""}
      data-page-bg={L.bg}
      data-page2={L.page2 ? `${L.page2.x},${L.page2.top},${L.page2.bottom}` : ""}
      id="biodata-preview-card"
      className="relative mx-auto w-full max-w-[480px]"
      style={{ fontFamily }}
    >
      {/* Hidden copy used only to measure section heights (same width / cqw units as the pages) */}
      <div
        ref={measureRef}
        aria-hidden
        style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 0, visibility: "hidden", pointerEvents: "none", containerType: "inline-size", fontFamily }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, width: `${colW}%` }}>
          {sections.map((sec, si) => renderSection(si, sec.rows.map((_, ri) => ({ ri })), false))}
        </div>
      </div>

      {pages.map((slices, pi) => (
        <div key={pi} className={pi ? "mt-8" : undefined}>
          {pi > 0 && (
            <p className="mb-2 text-center text-xs font-semibold tracking-wide text-stone-500">
              PAGE {pi + 1} — DETAILS
            </p>
          )}
          <div
            data-pdf-page
            className="relative overflow-hidden shadow-xl"
            style={{ containerType: "inline-size", aspectRatio: "1000 / 1414", fontFamily }}
          >
            {/* Template artwork (text-free). In-flow so the page keeps the exact A4 ratio in print. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={L.bg} alt="" draggable={false} style={{ display: "block", width: "100%", height: "auto" }} />
            <div style={{ position: "absolute", inset: 0 }}>
              {pi === 0 && header}
              <div style={bodyStyle(pi === 0 ? top1 : top2 + Math.max(0, (avail2 - (heights[pi] ?? avail2)) / 2))}>
                {slices.map((sl, i) => renderSection(sl.si, sl.items, i > 0))}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});

export default TemplateArtPreview;
