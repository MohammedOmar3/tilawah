import { ayahAt, positionAt, type CompiledProgramme, type Stations, type Timings } from "@tilawah/contracts";

/** The query parameter of a station's own link: tilawah.mxmd.dev/?station=shuraim. */
export const STATION_PARAM = "station";

/** The station to show: the one in the link, then the one last chosen on this device, then the default. */
export function pickStation(stations: Stations, linked: string | null, saved: string | null): string {
  const ids = new Set(stations.stations.map((s) => s.id));
  if (linked && ids.has(linked)) return linked;
  if (saved && ids.has(saved)) return saved;
  return stations.default;
}

/** The station named in a location.search string, if any. */
export function linkedStation(search: string): string | null {
  return new URLSearchParams(search).get(STATION_PARAM);
}

/** location.search for a station's link. The default station has the plain address. Other parameters are kept. */
export function stationSearch(search: string, id: string, defaultId: string): string {
  const params = new URLSearchParams(search);
  if (id === defaultId) params.delete(STATION_PARAM);
  else params.set(STATION_PARAM, id);
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** The station `step` places away from `current` (no wrap-around), or null at either end. */
export function neighbour(ids: readonly string[], current: string, step: 1 | -1): string | null {
  const i = ids.indexOf(current);
  if (i < 0) return null;
  return ids[i + step] ?? null;
}

export interface StationNow {
  trackIndex: number;
  surah: number;
  posInTrackMs: number;
  durationMs: number;
  msToNextTrack: number;
  /** Null until the track's timings are known. 0 = the opening before ayah 1. */
  ayah: number | null;
  timingsUrl: string;
}

/** Where a station is at nowMs, from its own clock (spec §3.1). `timings` must be for the current track. */
export function stationNow(c: CompiledProgramme, nowMs: number, timings?: Timings | null): StationNow {
  const p = positionAt(c, nowMs);
  const track = c.programme.tracks[p.trackIndex]!;
  const ayah = timings && timings.surah === track.surah ? ayahAt(timings.segments, p.posInTrackMs) : null;
  return {
    trackIndex: p.trackIndex,
    surah: track.surah,
    posInTrackMs: p.posInTrackMs,
    durationMs: track.durationMs,
    msToNextTrack: p.msToNextTrack,
    ayah,
    timingsUrl: track.timings,
  };
}
