"use client";

import type { Surah } from "@tilawah/contracts";
import { useEffect, useRef } from "react";
import { formatCount, formatUntil } from "@/lib/format";
import { ayahLabel } from "./NowCard";
import ProgressBar from "./ProgressBar";
import { ChevronIcon } from "./icons";

/** One station as the cards, the list and the switch show it. */
export interface StationInfo {
  id: string;
  name: string;
  short: string;
  nameArabic: string;
  surah: Surah | null;
  /** Null until the timings are loaded. */
  ayah: number | null;
  posMs: number;
  durationMs: number;
  next: Surah | null;
  msToNext: number;
  /** Null until presence.json reports per-station counts. */
  listeners: number | null;
}

export interface StationCardsProps {
  stations: readonly StationInfo[];
  selected: string;
  onSelect: (id: string) => void;
}

const arrow =
  "hidden size-[26px] place-items-center rounded-full text-ink-2 transition-colors hover:bg-gold-wash hover:text-ink disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent [@media(hover:hover)_and_(pointer:fine)]:grid";

export function StationDots({ count, current, small = false }: { count: number; current: number; small?: boolean }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-[5px] px-1">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          className={`block rounded-full transition-all duration-300 ${small ? "h-[5px]" : "h-1.5"} ${
            i === current ? `bg-gold ${small ? "w-[11px]" : "w-3.5"}` : `bg-line-strong ${small ? "w-[5px]" : "w-1.5"}`
          }`}
        />
      ))}
    </span>
  );
}

/**
 * Before joining: one card per station, side by side. Phones swipe (a native
 * scroll-snap row, so the neighbours peek in at the edges); mouse and keyboard
 * users get arrows. The centred card is the station Join will play.
 */
export default function StationCards({ stations, selected, onSelect }: StationCardsProps) {
  const row = useRef<HTMLDivElement>(null);
  const index = Math.max(
    0,
    stations.findIndex((s) => s.id === selected),
  );
  const step = () => {
    const c = row.current?.children;
    return c && c.length > 1 ? (c[1] as HTMLElement).offsetLeft - (c[0] as HTMLElement).offsetLeft : 1;
  };
  const scrollTo = (i: number, smooth = true) => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    row.current?.scrollTo({
      left: i * step(),
      behavior: smooth && !reduce ? "smooth" : "auto",
    });
  };
  const go = (i: number) => {
    const next = stations[Math.max(0, Math.min(stations.length - 1, i))];
    if (!next) return;
    scrollTo(stations.indexOf(next));
    onSelect(next.id);
  };

  // Line the row up with the selection (first paint, a ?station= link, the list).
  const lined = useRef(false);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    if (Math.round(el.scrollLeft / step()) !== index) scrollTo(index, lined.current);
    lined.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, stations.length]);

  // A swipe that settles on another card selects it.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const i = Math.round(el.scrollLeft / step());
        const s = stations[i];
        if (s && s.id !== selected) onSelect(s.id);
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
    };
  }, [stations, selected, onSelect]);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Stations. Swipe, or use the arrows, to choose a reciter."
      data-testid="station-cards"
      className="relative w-screen [--cw:min(calc(100vw-64px),380px)] min-[900px]:w-[380px] min-[900px]:[--cw:380px]"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1);
        else if (e.key === "ArrowLeft") go(index - 1);
        else return;
        e.preventDefault();
      }}
    >
      <div
        ref={row}
        className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto overflow-y-hidden overscroll-x-contain px-[calc((100vw-var(--cw))/2)] py-0.5 [scrollbar-width:none] min-[900px]:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {stations.map((s, i) => {
          const on = i === index;
          return (
            <article
              key={s.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${stations.length}: ${s.name}`}
              aria-current={on ? "true" : undefined}
              data-station={s.id}
              onClick={() => !on && go(i)}
              className={`glass grid min-w-0 shrink-0 basis-[var(--cw)] snap-center snap-always gap-2.5 rounded-[18px] px-4 pt-3.5 pb-3 text-left transition-[opacity,transform] duration-500 ${
                on ? "" : "scale-[0.97] cursor-pointer opacity-45"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
                <span
                  aria-hidden="true"
                  className="size-[7px] shrink-0 rounded-full bg-presence motion-safe:animate-breathe"
                />
                <span className="min-w-0 truncate">
                  {s.name}{" "}
                  <span lang="ar" dir="rtl" className="font-title-ar text-sm font-bold text-ink-3">
                    {s.nameArabic}
                  </span>
                </span>
                {stations.length > 1 && (
                  <span className="ms-auto flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="Previous reciter"
                      disabled={i === 0}
                      onClick={(e) => (e.stopPropagation(), go(i - 1))}
                      className={arrow}
                    >
                      <ChevronIcon direction="left" />
                    </button>
                    <StationDots count={stations.length} current={i} />
                    <button
                      type="button"
                      aria-label="Next reciter"
                      disabled={i === stations.length - 1}
                      onClick={(e) => (e.stopPropagation(), go(i + 1))}
                      className={arrow}
                    >
                      <ChevronIcon direction="right" />
                    </button>
                  </span>
                )}
              </div>
              {s.surah ? (
                <>
                  <div className="flex items-center gap-3.5">
                    <span lang="ar" dir="rtl" className="font-title-ar text-[30px] leading-[1.1] font-bold text-gold">
                      {s.surah.nameArabic}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-ink" data-testid={on ? "surah-name" : undefined}>
                        Surah {s.surah.nameTransliterated}
                      </h2>
                      <p className="text-[12.5px] text-ink-2 tabular-nums">
                        {s.ayah === null ? (
                          `${s.surah.ayahCount} ayat`
                        ) : (
                          <>
                            <span data-testid={on ? "ayah-label" : undefined}>{ayahLabel(s.ayah)}</span> of{" "}
                            {s.surah.ayahCount}
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <ProgressBar posMs={s.posMs} durationMs={s.durationMs} />
                  <p className="text-xs text-ink-3 tabular-nums">
                    {s.listeners !== null && (
                      <>
                        <strong className="font-semibold text-ink-2">{formatCount(s.listeners)}</strong> listening here
                        ·{" "}
                      </>
                    )}
                    {s.next && `Next: ${s.next.nameTransliterated}, ${formatUntil(s.msToNext)}`}
                  </p>
                </>
              ) : (
                <p aria-busy="true" className="text-sm text-ink-3">
                  Loading…
                </p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
