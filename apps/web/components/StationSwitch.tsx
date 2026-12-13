import { formatCount } from "@/lib/format";
import type { StationInfo } from "./StationCards";

function detail(s: StationInfo): string {
  const parts = [s.surah ? `${s.surah.nameTransliterated}${s.ayah !== null && s.ayah > 0 ? ` ${s.ayah}` : ""}` : null];
  if (s.listeners !== null) parts.push(`${formatCount(s.listeners)} listening`);
  return parts.filter(Boolean).join(" · ");
}

const glass = "glass rounded-2xl backdrop-blur-[16px]";

/** While a finger drags: the station it would switch to waits at that edge. */
export function StationPeek({
  station,
  side,
  strength,
}: {
  station: StationInfo | null;
  side: "left" | "right";
  strength: number;
}) {
  return (
    <div
      aria-hidden="true"
      data-testid={`peek-${side}`}
      className={`pointer-events-none fixed top-[56%] z-[6] grid max-w-[62vw] gap-0.5 px-4 py-3 ${glass} ${
        side === "right" ? "right-3 text-right" : "left-3"
      }`}
      style={{ opacity: station ? strength : 0 }}
    >
      {station && (
        <>
          <span lang="ar" dir="rtl" className="font-title-ar text-lg font-bold text-gold">
            {station.nameArabic}
          </span>
          <b className="truncate text-sm font-semibold">{station.name}</b>
          <small className="truncate text-[11.5px] text-ink-3">{detail(station)}</small>
        </>
      )}
    </div>
  );
}

/** After a switch: the new reciter's name, briefly, over the globe. */
export function StationToast({ station, show }: { station: StationInfo | null; show: boolean }) {
  return (
    <div
      aria-live="polite"
      data-testid="station-toast"
      className={`pointer-events-none fixed top-[60%] left-1/2 z-[6] grid max-w-[min(86vw,420px)] -translate-x-1/2 -translate-y-1/2 justify-items-center gap-1 rounded-[22px] px-[26px] py-[18px] text-center shadow-[var(--shadow)] transition-opacity duration-500 ${glass} ${
        show && station ? "opacity-100" : "opacity-0"
      }`}
    >
      {station && (
        <>
          <span lang="ar" dir="rtl" className="font-title-ar text-[26px] leading-[1.2] font-bold text-gold">
            {station.nameArabic}
          </span>
          <b className="text-[15px] font-semibold">{station.name}</b>
          <small className="text-[12.5px] text-ink-2 tabular-nums">{detail(station)}</small>
        </>
      )}
    </div>
  );
}

/** Shown once, the first time someone listens while there is more than one station. */
export function SwipeHint() {
  return (
    <span className="text-[12.5px] text-ink-2">
      <span className="[@media(hover:hover)_and_(pointer:fine)]:hidden">‹ Swipe to change reciter ›</span>
      <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:inline">
        Drag sideways or press ← → to change reciter
      </span>
    </span>
  );
}
