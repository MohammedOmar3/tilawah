import { describe, expect, it } from "vitest";
import example from "../fixtures/duas.example.json";
import { Duas } from "../src/duas";

const bad = (change: (d: Record<string, unknown>[]) => void) => {
  const copy = structuredClone(example) as Record<string, unknown>[];
  change(copy);
  return Duas.safeParse(copy).success;
};

describe("Duas", () => {
  it("accepts the example", () => {
    expect(Duas.parse(example)).toEqual(example);
  });
  it("rejects a dua listed twice, an unknown category and a missing meaning", () => {
    expect(bad((d) => d.push(d[0]!))).toBe(false);
    expect(bad((d) => (d[0]!.categories = ["luck"]))).toBe(false);
    expect(bad((d) => (d[0]!.meaning = ""))).toBe(false);
  });
  it("rejects a passage that skips an ayah or runs backwards", () => {
    expect(bad((d) => (d[1]!.quran = { surah: 20, ayat: [[25, 1, 4], [27, 1, 4]] }))).toBe(false);
    expect(bad((d) => (d[1]!.quran = { surah: 20, ayat: [[25, 4, 1]] }))).toBe(false);
  });
});
