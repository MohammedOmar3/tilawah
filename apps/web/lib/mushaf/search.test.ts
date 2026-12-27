import { readFileSync } from "node:fs";
import { Surahs } from "@tilawah/contracts";
import { describe, expect, it } from "vitest";
import { createSearch } from "./search";

const search = createSearch(Surahs.parse(JSON.parse(readFileSync("public/data/surahs.json", "utf8"))));
const first = (q: string) => search(q)?.[0];

describe("search", () => {
  it.each([
    ["Al-Mulk", 67],
    ["mulk", 67],
    ["الملك", 67],
    ["ya-sin", 36],
    ["Yaseen", 36],
    ["ali imran", 3],
    ["al fatihah", 1],
    ["ikhlas", 112],
    ["the cow", 2],
  ])("finds %s", (q, n) => expect(first(q)).toEqual({ kind: "surah", surah: n }));

  it("finds ayat, juz and pages", () => {
    expect(search("67:5")).toEqual([{ kind: "ayah", surah: 67, ayah: 5 }]);
    expect(search("mulk 5")).toEqual([{ kind: "ayah", surah: 67, ayah: 5 }]);
    expect(search("ayatul kursi")).toEqual([{ kind: "ayah", surah: 2, ayah: 255 }]);
    expect(search("juz 30")).toEqual([{ kind: "juz", juz: 30 }]);
    expect(search("juz amma")).toEqual([{ kind: "juz", juz: 30 }]);
    expect(search("page 582")).toEqual([{ kind: "page", page: 582 }]);
    expect(search("2")).toEqual([
      { kind: "surah", surah: 2 },
      { kind: "juz", juz: 2 },
      { kind: "page", page: 2 },
    ]);
  });

  it("finds nothing past the end", () => {
    expect(search("67:31")).toEqual([]);
    expect(search("page 700")).toEqual([]);
    expect(search("zzzz")).toEqual([]);
    expect(search("  ")).toBeNull();
  });
});
