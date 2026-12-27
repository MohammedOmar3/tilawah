import type { Programme, Surah, Timings, Track, WordTimings } from "@tilawah/contracts";

export interface ValidateOptions {
  /** Production programmes must be a full khatm: surahs 1 to 114 in order. */
  production?: boolean;
}

/** Real timings run to within about a second of the audio's end; a longer tail means they drifted. */
const MAX_TAIL_MS = 3000;

/**
 * Cross-check a programme against surah metadata and its timings files.
 * `timingsBySurah` is keyed by the track's surah number. Returns a list of errors.
 */
export function validateProgramme(
  programme: Programme,
  surahs: readonly Surah[],
  timingsBySurah: ReadonlyMap<number, Timings>,
  { production = false }: ValidateOptions = {},
): string[] {
  const errors: string[] = [];
  const bySurah = new Map(surahs.map((s) => [s.number, s]));

  programme.tracks.forEach((track, i) => {
    const where = `track ${i} (surah ${track.surah})`;
    const meta = bySurah.get(track.surah);
    if (!meta) {
      errors.push(`${where}: surah not in surahs.json`);
      return;
    }
    const timings = timingsBySurah.get(track.surah);
    if (!timings) {
      errors.push(`${where}: no timings loaded from ${track.timings}`);
      return;
    }
    if (timings.surah !== track.surah) {
      errors.push(`${where}: timings file ${track.timings} is for surah ${timings.surah}`);
    }
    for (const seg of timings.segments) {
      if (seg.ayah > meta.ayahCount) {
        errors.push(`${where}: segment ayah ${seg.ayah} exceeds ayahCount ${meta.ayahCount}`);
      }
    }
    const last = timings.segments.at(-1);
    if (last && last.endMs > track.durationMs) {
      errors.push(`${where}: last segment ends at ${last.endMs} ms, after durationMs ${track.durationMs}`);
    }
    if (production && last && track.durationMs - last.endMs > MAX_TAIL_MS) {
      errors.push(`${where}: timings end ${track.durationMs - last.endMs} ms before the audio does`);
    }
  });

  if (production) {
    const order = programme.tracks.map((t) => t.surah);
    const full = order.length === 114 && order.every((s, i) => s === i + 1);
    if (!full) errors.push("production programme must cover surahs 1 to 114 in order");
  }
  return errors;
}

/** A word is never held this long; more means its timings lost the recitation. */
const MAX_WORD_MS = 30_000;

/**
 * Checks a surah's word timings against the mushaf and the recording: every word of every ayah is there, in
 * order apart from what the reciter says again, and none runs past the audio. Returns a list of errors.
 */
export function validateWords(track: Track, wordCounts: readonly number[], timings: WordTimings): string[] {
  const errors: string[] = [];
  const where = `surah ${track.surah}`;
  if (timings.surah !== track.surah) errors.push(`${where}: word timings are for surah ${timings.surah}`);
  if (timings.ayahs.length !== wordCounts.length) {
    return [...errors, `${where}: word timings for ${timings.ayahs.length} ayat, not ${wordCounts.length}`];
  }
  let before = 0; // words in the ayat before this one, which the reciter may go back to
  timings.ayahs.forEach(([, , words], i) => {
    const ayah = `${where}:${i + 1}`;
    let reached = 0;
    let last = 0;
    if (words[0]?.[0] !== 1) errors.push(`${ayah}: starts on word ${words[0]?.[0]}`);
    for (const [n, start, end] of words) {
      if (n <= -before) errors.push(`${ayah}: word ${n} is before the surah`);
      if (n > last + 1 || n > reached + 1) errors.push(`${ayah}: word ${n} comes after word ${last}`);
      if (end - start > MAX_WORD_MS) errors.push(`${ayah}: word ${n} lasts ${end - start} ms`);
      reached = Math.max(reached, n);
      last = n;
    }
    if (reached !== wordCounts[i] || last !== reached) errors.push(`${ayah}: ends on word ${last} of ${wordCounts[i]}`);
    before += wordCounts[i]!;
  });
  const end = timings.ayahs.at(-1)![1];
  if (end > track.durationMs + 500) errors.push(`${where}: words end at ${end} ms, after durationMs ${track.durationMs}`);
  return errors;
}
