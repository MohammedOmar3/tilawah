import { MushafLayout, Programme, Stations, Surahs, Timings, WordTimings } from "@tilawah/contracts";
import { existsSync, readFileSync } from "node:fs";
import type { z } from "zod";
import path from "node:path";
import { DEV_RECITER_ID } from "./lib/dev-timings";
import { validateProgramme, validateWords } from "./lib/validate";
import { webDataDir } from "./paths";

const publicDir = path.dirname(webDataDir);

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Validates one programme and its timings; returns the problems found. */
function checkProgramme(file: string, surahs: z.infer<typeof Surahs>, layout: MushafLayout): { programme: Programme | null; production: boolean; errors: string[] } {
  const errors: string[] = [];
  let programme: Programme;
  try {
    programme = Programme.parse(readJson(file));
  } catch (err) {
    return { programme: null, production: false, errors: [`${file}: ${err instanceof Error ? err.message : String(err)}`] };
  }
  const timingsBySurah = new Map<number, Timings>();
  for (const track of programme.tracks) {
    if (!track.timings.startsWith("/")) {
      errors.push(`surah ${track.surah}: timings path ${track.timings} must be root-relative`);
      continue;
    }
    try {
      timingsBySurah.set(track.surah, Timings.parse(readJson(path.join(publicDir, track.timings))));
    } catch (err) {
      errors.push(`surah ${track.surah}: cannot load ${track.timings}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  for (const track of programme.tracks) {
    const words = path.join(webDataDir, "words", programme.reciter.id, `${String(track.surah).padStart(3, "0")}.json`);
    try {
      errors.push(...validateWords(track, layout.words[track.surah - 1]!, WordTimings.parse(readJson(words))));
    } catch (err) {
      errors.push(`surah ${track.surah}: cannot load its word timings: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const production = programme.reciter.id !== DEV_RECITER_ID;
  errors.push(...validateProgramme(programme, surahs, timingsBySurah, { production }));
  return { programme, production, errors: errors.map((e) => `${path.relative(publicDir, file)}: ${e}`) };
}

function main(): void {
  const errors: string[] = [];
  const surahs = Surahs.parse(readJson(path.join(webDataDir, "surahs.json")));
  const layout = MushafLayout.parse(readJson(path.join(webDataDir, "mushaf/layout.json")));
  layout.words.forEach((counts, i) => {
    const { ayahCount } = surahs[i]!;
    if (counts.length !== ayahCount) errors.push(`mushaf/layout.json: surah ${i + 1} has ${counts.length} ayat, not ${ayahCount}`);
  });
  const lines: string[] = [];

  // stations.json is what the site serves; stations.dev.json (from data:dev) is for local runs and e2e.
  for (const name of ["stations.json", "stations.dev.json"]) {
    const file = path.join(webDataDir, name);
    if (name !== "stations.json" && !existsSync(file)) continue;
    const parsed = Stations.safeParse(readJson(file));
    if (!parsed.success) {
      errors.push(`${name}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
      continue;
    }
    for (const station of parsed.data.stations) {
      const r = checkProgramme(path.join(publicDir, station.programme), surahs, layout);
      errors.push(...r.errors);
      if (!r.programme) continue;
      // build-programme writes timings under the station id, so a real station's reciter id must match it.
      if (r.production && r.programme.reciter.id !== station.id) {
        errors.push(`${name}: station ${station.id} plays reciter ${r.programme.reciter.id}; the ids must match`);
      }
      lines.push(`${name} ${station.id}: ${r.programme.version} (${r.production ? "production" : "dev"}), ${r.programme.tracks.length} tracks`);
    }
  }

  if (errors.length > 0) {
    for (const e of errors) console.error(e);
    process.exit(1);
  }
  for (const l of lines) console.log(l);
  console.log("no errors");
}

main();
