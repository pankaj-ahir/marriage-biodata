"use client";

import { useEffect, useRef, useState } from "react";
import { TEMPLATES, templateImageSrc, templateImageFallbacks } from "@/lib/templates";
import TemplateCategoryTabs, { templatesForTab, tabButtonId, type TemplateTab } from "./TemplateCategoryTabs";
import Pagination, { PAGE_SIZE, usePagination } from "./Pagination";
import { cn } from "@/lib/utils";

/**
 * Horizontal, scrollable template strip shown under the preview.
 * - swipe / scroll on mobile, arrow buttons on desktop
 * - selected template is highlighted and scrolled into view
 */
export default function TemplateCarousel({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<TemplateTab>("all");
  const all = templatesForTab(tab);
  const pager = usePagination(all);
  const items = pager.pageItems;

  const changeTab = (next: TemplateTab) => {
    setTab(next);
    pager.reset();
    trackRef.current?.scrollTo({ left: 0 });
  };

  // When the selection changes elsewhere (e.g. picked in the form), jump to the page that holds it.
  const [seenId, setSeenId] = useState(selectedId);
  if (seenId !== selectedId) {
    setSeenId(selectedId);
    const idx = all.findIndex((t) => t.id === selectedId);
    if (idx >= 0) {
      pager.setPage(Math.floor(idx / PAGE_SIZE) + 1);
    } else {
      // not in this category -> show it under "All"
      setTab("all");
      pager.setPage(Math.floor(Math.max(0, TEMPLATES.findIndex((t) => t.id === selectedId)) / PAGE_SIZE) + 1);
    }
  }

  // Keep the active template visible
  useEffect(() => {
    const el = trackRef.current?.querySelector<HTMLElement>(
      `[data-tpl="${selectedId}"]`
    );
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [selectedId]);

  const scrollBy = (dir: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: dir * track.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div className="relative mx-auto w-full max-w-3xl rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <TemplateCategoryTabs value={tab} onChange={changeTab} idPrefix="car" panelId="car-panel" compact />
      <button
        type="button"
        aria-label="Previous templates"
        onClick={() => scrollBy(-1)}
        className="absolute left-1 top-[58%] z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#b45309] text-xl font-bold text-white shadow-md transition hover:bg-[#92400e] sm:flex"
      >
        ‹
      </button>

      <div
        ref={trackRef}
        id="car-panel"
        role="tabpanel"
        aria-labelledby={tabButtonId("car", tab)}
        className="mt-2 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-8"
      >
        {items.map((tpl) => {
          const active = tpl.id === selectedId;
          return (
            <button
              key={tpl.id}
              type="button"
              data-tpl={tpl.id}
              onClick={() => onSelect(tpl.id)}
              aria-pressed={active}
              className="w-[112px] shrink-0 snap-center text-center touch-manipulation sm:w-[128px]"
            >
              <div
                className={cn(
                  "aspect-[3/4] w-full overflow-hidden rounded-lg border-2 bg-[#f5f0e8] transition",
                  active
                    ? "border-[#f5a623] shadow-md"
                    : "border-transparent hover:border-stone-300"
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={templateImageSrc(tpl.id)}
                  onError={(e) => {
                    const img = e.currentTarget;
                    const list = templateImageFallbacks(tpl.id);
                    const i = Number(img.dataset.fb || "0");
                    if (i < list.length - 1) {
                      img.dataset.fb = String(i + 1);
                      img.src = list[i + 1];
                    }
                  }}
                  alt={`${tpl.name} template`}
                  width={600}
                  height={848}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <p
                className={cn(
                  "mt-2 line-clamp-2 text-xs font-semibold",
                  active ? "text-[#b45309]" : "text-stone-600"
                )}
              >
                {tpl.name}
              </p>
            </button>
          );
        })}
      </div>
      <Pagination
        compact
        page={pager.page}
        totalPages={pager.totalPages}
        total={all.length}
        onChange={(p) => {
          pager.setPage(p);
          trackRef.current?.scrollTo({ left: 0 });
        }}
        controls="car-panel"
        label="Template pages (preview strip)"
      />

      <button
        type="button"
        aria-label="Next templates"
        onClick={() => scrollBy(1)}
        className="absolute right-1 top-[58%] z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-[#b45309] text-xl font-bold text-white shadow-md transition hover:bg-[#92400e] sm:flex"
      >
        ›
      </button>
    </div>
  );
}
