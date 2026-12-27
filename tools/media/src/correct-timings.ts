// Applies timing-corrections.json to timings already in apps/web/public/data, without re-fetching or re-encoding audio.
// Usage: pnpm --filter media correct-timings
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Programme, Stations, Timings } from "@tilawah/contracts";
import { pad3, webDataDir } from "./paths";
import { correctTimings, timingCorrections } from "./timings";

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));
const stations = Stations.parse(readJson(path.join(webDataDir, "stations.json"))).stations;

for (const [reciter, surahs] of Object.entries(timingCorrections)) {
  const station = stations.find((s) => s.id === reciter);
  if (!station) throw new Error(`no station with id "${reciter}" in stations.json`);
  const programme = Programme.parse(readJson(path.join(webDataDir, station.programme.replace(/^\/data\//, ""))));
  for (const surah of Object.keys(surahs).map(Number)) {
    const track = programme.tracks.find((t) => t.surah === surah);
    if (!track) throw new Error(`${station.programme} has no surah ${surah}`);
    const file = path.join(webDataDir, "timings", reciter, `${pad3(surah)}.json`);
    writeFileSync(file, JSON.stringify(correctTimings(Timings.parse(readJson(file)), track.durationMs)) + "\n");
    console.log(`${reciter} ${surah}: corrected`);
  }
}
