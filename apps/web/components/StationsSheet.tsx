"use client";

import { formatCount } from "@/lib/format";
import { ayahLabel } from "./NowCard";
import Sheet from "./Sheet";
import type { StationInfo } from "./StationCards";
import { CheckIcon } from "./icons";

export interface StationsSheetProps {
  open: boolean;
  onClose: () => void;
  stations: readonly StationInfo[];
  current: string;
  onPick: (id: string) => void;
}

/** Every station in a list: the way to switch without swiping (keyboards, screen readers, or a preference). */
export default function StationsSheet({ open, onClose, stations, current, onPick }: StationsSheetProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Stations"
      subtitle="Each station is one reciter. You can also swipe left or right while listening."
    >
      <div role="listbox" aria-label="Stations" className="grid gap-1.5 border-t border-line pt-3">
        {stations.map((s) => {
          const on = s.id === current;
          return (
            <button
              key={s.id}
              type="button"
              role="option"
              aria-selected={on}
              data-station={s.id}
              onClick={() => onPick(s.id)}
              className={`grid grid-cols-[minmax(0,1fr)_auto_18px] items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-colors hover:bg-gold-wash ${
                on ? "border-line-strong bg-gold-wash" : "border-transparent"
              }`}
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <b className="text-[14.5px] font-semibold">{s.name}</b>
                  <span lang="ar" dir="rtl" className="font-title-ar text-base font-bold text-gold">
                    {s.nameArabic}
                  </span>
                </span>
                {s.surah && (
                  <small className="block text-[12.5px] text-ink-3">
                    Surah {s.surah.nameTransliterated}
                    {s.ayah !== null && ` · ${ayahLabel(s.ayah)}`}
                  </small>
                )}
              </span>
              <span className="text-[12.5px] whitespace-nowrap text-ink-2 tabular-nums">
                {s.listeners !== null && (
                  <>
                    <strong className="font-semibold text-ink">{formatCount(s.listeners)}</strong> listening
                  </>
                )}
              </span>
              <span className={`text-gold ${on ? "" : "invisible"}`}>
                <CheckIcon />
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
