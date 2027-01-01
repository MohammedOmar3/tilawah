import { Duas } from "@tilawah/contracts/duas";
import { MushafLayout, Surahs } from "@tilawah/contracts";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sourcesDir, webDataDir } from "../paths";
import { buildDuas, wordsOfAyah } from "./duas";
import { parseTanzilText } from "./text";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
const text = parseTanzilText(readFileSync(path.join(sourcesDir, "tanzil/quran-uthmani.txt"), "utf8"));
const surahs = Surahs.parse(read(path.join(webDataDir, "surahs.json")));
const layout = MushafLayout.parse(read(path.join(webDataDir, "mushaf/layout.json")));
const curated = read(path.join(sourcesDir, "duas/duas.json"));
const served = Duas.parse(read(path.join(webDataDir, "duas.json")));

describe("wordsOfAyah", () => {
  const ayah = (s: number, a: number) => text.get(s)![a - 1]!;
  it("leaves out the basmala before the first ayah, and keeps the waqf signs", () => {
    expect(wordsOfAyah(112, ayah(112, 1), 1, 4)).toBe(ayah(112, 1).text.split(" ").slice(4).join(" "));
    expect(wordsOfAyah(2, ayah(2, 255), 1, 50)).toBe(ayah(2, 255).text);
  });
  it("fails on a word that is not there", () => {
    expect(() => wordsOfAyah(112, ayah(112, 1), 1, 5)).toThrow("112:1 has 4 words, not 5");
  });
});

describe("duas.json", () => {
  it("is what the build makes from the curated list and the Tanzil text", () => {
    expect(served).toEqual(buildDuas(curated, text, surahs));
  });
  it("quotes the Quran within the ayat it names", () => {
    for (const { id, quran } of served) {
      for (const [a, , to] of quran?.ayat ?? []) {
        expect(to, `${id}, ayah ${a}`).toBeLessThanOrEqual(layout.words[quran!.surah - 1]![a - 1]!);
      }
    }
  });
  it("names a grade that is not weak for every hadith", () => {
    const weak = served.filter((d) => !d.quran && !/^(Sahih|Hasan|Not from the Prophet)/.test(d.grade));
    expect(weak.map((d) => `${d.id}: ${d.grade}`)).toEqual([]);
  });
  it("has no broken characters in the Arabic", () => {
    // Letters with their marks, spaces, Arabic and Latin punctuation, and the salawat sign. A mark never starts a word.
    const clean = /^(?!.*(?:^| )[\u064b-\u065f\u0670])[\u0621-\u065f\u0670\u0671\u06d6-\u06ed،.:* ﷺ]+$/;
    expect(served.filter((d) => !clean.test(d.arabic)).map((d) => d.id)).toEqual([]);
    expect(JSON.stringify(served)).not.toContain("\ufffd");
  });
  it("does not list the Quran as a hadith", () => {
    expect(served.every((d) => (d.grade === "Quran") === (d.quran !== undefined))).toBe(true);
  });
});
