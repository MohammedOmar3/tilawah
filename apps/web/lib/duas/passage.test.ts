import { Duas } from "@tilawah/contracts/duas";
import { WordTimings } from "@tilawah/contracts/mushaf";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clipOf, heardAt, tokensOf } from "./passage";

const read = (file: string) => JSON.parse(readFileSync(`public/data/${file}`, "utf8"));
const duas = Duas.parse(read("duas.json")).filter((d) => d.quran);
const words = (d: (typeof duas)[number]) => tokensOf(d.arabic, d.quran!).filter((t) => t.kind === "word");

describe("tokensOf", () => {
  it("numbers the words as the word timings do", () => {
    for (const d of duas) {
      const wanted = d.quran!.ayat.flatMap(([a, from, to]) => Array.from({ length: to - from + 1 }, (_, i) => `${a}:${from + i}`));
      expect(words(d).map((t) => t.key), d.id).toEqual(wanted);
    }
  });
  it("numbers the ayat only where there are several", () => {
    const ends = (id: string) => {
      const d = duas.find((x) => x.id === id)!;
      return tokensOf(d.arabic, d.quran!).flatMap((t) => (t.kind === "end" ? [t.ayah] : []));
    };
    expect(ends("kursi")).toEqual([]);
    expect(ends("open-my-heart")).toEqual([25, 26, 27, 28]);
  });
});

describe("clipOf", () => {
  it.each(["alafasy", "shuraim"])("finds every dua in the recitation of %s", (reciter) => {
    for (const d of duas) {
      const file = `words/${reciter}/${String(d.quran!.surah).padStart(3, "0")}.json`;
      const clip = clipOf(d.quran!, WordTimings.parse(read(file)).ayahs);
      expect(clip.endMs, d.id).toBeGreaterThan(clip.startMs);
      const heard = new Set(clip.words.map((w) => w.key));
      expect(words(d).filter((t) => !heard.has(t.key)), d.id).toEqual([]);
    }
  });
  it("follows words that are said again", () => {
    const clip = clipOf({ ayat: [[1, 2, 3]] }, [[0, 900, [[1, 0, 100], [2, 100, 200], [3, 200, 300], [2, 300, 400], [3, 400, 500], [4, 500, 900]]]]);
    expect(clip).toMatchObject({ startMs: 100, endMs: 500 });
    expect([99, 100, 250, 350, 450].map((t) => clip.words[heardAt(clip, t)]?.key)).toEqual([undefined, "1:2", "1:3", "1:2", "1:3"]);
  });
});
