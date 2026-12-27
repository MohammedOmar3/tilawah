import type { WordTimings } from "@tilawah/contracts";
import { describe, expect, it } from "vitest";
import { devTimings, devWordTimings } from "./dev-timings";
import { validateWords } from "./validate";

const counts = [4, 2, 2, 5];
const track = { surah: 112, durationMs: 45_000, audio: "/a.wav", timings: "/t.json" };
const good = devWordTimings(devTimings({ surah: 112, ayahCount: 4, durationMs: 45_000, intro: true }), counts);
const change = (edit: (w: WordTimings) => void) => {
  const w = structuredClone(good);
  edit(w);
  return validateWords(track, counts, w);
};

describe("word timings", () => {
  it("share out each ayah's time in development", () => {
    expect(good.ayahs.map(([, , w]) => w.length)).toEqual(counts);
    expect(good.ayahs[0]![0]).toBe(3000);
    expect(good.ayahs[3]![1]).toBe(45_000);
    expect(validateWords(track, counts, good)).toEqual([]);
  });

  it("may say words again", () => {
    expect(change((w) => (w.ayahs[0]![2] = [1, 2, 3, 2, 3, 4].map((n, i) => [n, 3000 + i, 3001 + i])))).toEqual([]);
  });

  it("may go back to earlier ayat, but not before the surah", () => {
    const back = (from: number) => change((w) => (w.ayahs[1]![2] = Array.from({ length: 5 - from }, (_, i) => i < 2 ? i + 1 : from + i - 2).map((n, i) => [n, 13_500 + i, 13_501 + i])));
    expect(back(-3)).toEqual([]);
    expect(back(-4)).not.toEqual([]);
  });

  it("must not lose words", () => {
    expect(change((w) => w.ayahs[0]![2].pop())).toHaveLength(1);
    expect(change((w) => w.ayahs[3]![2].splice(1, 1))).not.toEqual([]);
    expect(change((w) => w.ayahs.pop())).toHaveLength(1);
    expect(change((w) => (w.ayahs[3]![1] = 46_000))).toHaveLength(1);
  });
});
