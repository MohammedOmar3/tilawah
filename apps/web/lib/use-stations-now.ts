"use client";

import type { CompiledProgramme, Surah, Timings } from "@tilawah/contracts";
import { useEffect, useState } from "react";
import { loadTimings } from "./data/loaders";
import { stationNow, type StationNow } from "./stations";

export const STATIONS_TICK_MS = 1000;

export interface StationPosition extends StationNow {
  surahInfo: Surah | null;
  next: Surah | null;
}

/**
 * Where every station is right now, from each one's own clock. For the station
 * cards, the list and the switch; display only, so the wall clock is enough.
 */
export function useStationsNow(
  programmes: ReadonlyMap<string, CompiledProgramme>,
  surahs: readonly Surah[] | null,
): ReadonlyMap<string, StationPosition> {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [timings, setTimings] = useState<ReadonlyMap<string, Timings>>(new Map());

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, STATIONS_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const out = new Map<string, StationPosition>();
  const wanted: string[] = [];
  if (nowMs !== null) {
    for (const [id, c] of programmes) {
      const first = stationNow(c, nowMs);
      const t = timings.get(first.timingsUrl);
      if (!t) wanted.push(first.timingsUrl);
      const now = t ? stationNow(c, nowMs, t) : first;
      const tracks = c.programme.tracks;
      const nextSurah = tracks[(now.trackIndex + 1) % tracks.length]!.surah;
      out.set(id, {
        ...now,
        surahInfo: surahs?.find((s) => s.number === now.surah) ?? null,
        next: surahs?.find((s) => s.number === nextSurah) ?? null,
      });
    }
  }

  // Each station's current timings (cached by URL in the loaders).
  const key = wanted.join("|");
  useEffect(() => {
    if (!key) return;
    let live = true;
    for (const url of key.split("|")) {
      loadTimings(url)
        .then((t) => live && setTimings((m) => new Map(m).set(url, t)))
        .catch(() => {
          /* retried on a later tick */
        });
    }
    return () => {
      live = false;
    };
  }, [key]);

  return out;
}
