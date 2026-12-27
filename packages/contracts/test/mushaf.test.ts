import { describe, expect, it } from "vitest";
import layout from "../../../apps/web/public/data/mushaf/layout.json";
import words from "../fixtures/words.example.json";
import { MushafLayout, WordTimings } from "../src/mushaf";

const first = (ayah: unknown) => ({ ...words, ayahs: [ayah, ...words.ayahs.slice(1)] });

describe("word timings", () => {
  it("accept the fixture, repeated words included", () => expect(WordTimings.parse(words)).toEqual(words));
  it("reject an ayah that starts before the last one ends", () =>
    expect(WordTimings.safeParse({ ...words, ayahs: [...words.ayahs].reverse() }).success).toBe(false));
  it("reject words out of order", () =>
    expect(WordTimings.safeParse(first([3000, 8000, [[1, 4000, 5000], [2, 3000, 4000]]])).success).toBe(false));
  it("reject a word that runs past its ayah", () =>
    expect(WordTimings.safeParse(first([3000, 8000, [[1, 3000, 8001]]])).success).toBe(false));
});

describe("mushaf layout", () => {
  it("accepts the generated layout", () => expect(MushafLayout.parse(layout)).toEqual(layout));
  it("rejects a layout that loses a word", () => {
    const lines = layout.lines.map((page, i) => (i === 603 ? page.map((n, j) => (j === page.length - 1 ? n - 1 : n)) : page));
    expect(MushafLayout.safeParse({ ...layout, lines }).success).toBe(false);
  });
});
