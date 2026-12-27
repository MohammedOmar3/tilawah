import { Timings, WordTimings } from "@tilawah/contracts";
import type { TimingSegment } from "@tilawah/contracts";

export const DEV_RECITER_ID = "dev-tone";
export const INTRO_MS = 3000;
export const GAP_MS = 300;

export interface DevTimingsOptions {
  surah: number;
  ayahCount: number;
  durationMs: number;
  intro: boolean;
}

/**
 * Evenly spaced development timings: an optional 3 s unnumbered intro (ayah 0),
 * then every ayah gets an equal slot, each followed by a 300 ms gap except the
 * last, which ends exactly at `durationMs`.
 */
export function devTimings({ surah, ayahCount, durationMs, intro }: DevTimingsOptions): Timings {
  const segments: TimingSegment[] = [];
  const base = intro ? INTRO_MS : 0;
  if (intro) segments.push({ ayah: 0, startMs: 0, endMs: INTRO_MS });

  const slot = Math.floor((durationMs - base) / ayahCount);
  if (slot <= GAP_MS) throw new Error(`surah ${surah}: ${durationMs} ms is too short for ${ayahCount} ayahs`);

  for (let i = 0; i < ayahCount; i++) {
    const startMs = base + i * slot;
    const endMs = i === ayahCount - 1 ? durationMs : startMs + slot - GAP_MS;
    segments.push({ ayah: i + 1, startMs, endMs });
  }
  return Timings.parse({ surah, reciter: DEV_RECITER_ID, segments });
}

/** Development word timings: each ayah's words share its slot evenly. `wordCounts` has one count per ayah. */
export function devWordTimings(timings: Timings, wordCounts: readonly number[]): WordTimings {
  const ayahs = timings.segments
    .filter((s) => s.ayah > 0)
    .map(({ ayah, startMs, endMs }) => {
      const n = wordCounts[ayah - 1];
      if (!n) throw new Error(`surah ${timings.surah}: no word count for ayah ${ayah}`);
      const at = (i: number) => startMs + Math.floor(((endMs - startMs) * i) / n);
      return [startMs, endMs, Array.from({ length: n }, (_, i) => [i + 1, at(i), at(i + 1)])];
    });
  return WordTimings.parse({ surah: timings.surah, reciter: timings.reciter, ayahs });
}
