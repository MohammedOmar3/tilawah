import { Duas } from "@tilawah/contracts/duas";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSearch, near } from "./search";

const search = createSearch(Duas.parse(JSON.parse(readFileSync("public/data/duas.json", "utf8"))));
const ids = (q: string) => search(q).map((d) => d.id);
const top = (q: string, n = 5) => ids(q).slice(0, n);

describe("search", () => {
  it.each([
    ["anxiety", "distress-servant"],
    ["dua for my mother", "parents-mercy"],
    ["istikhara", "istikhara"],
    ["istikara", "istikhara"],
    ["ayatul kursi", "kursi"],
    ["2:255", "kursi"],
    ["rabbi shrah li sadri", "open-my-heart"],
    ["travelling", "travel-farewell-go"],
    ["رب اشرح لي", "open-my-heart"],
    ["استخارة", "istikhara"],
  ])("%s finds %s near the top", (query, id) => {
    expect(top(query)).toContain(id);
  });
  it("reads anger as a feeling too", () => {
    expect(ids("anger").length).toBeGreaterThan(3);
  });
  it("finds nothing for nothing and for nonsense", () => {
    expect(ids("   ")).toEqual([]);
    expect(ids("?!")).toEqual([]);
    expect(ids("zzzz")).toEqual([]);
  });
});

describe("near", () => {
  it("allows one slip", () => {
    expect(near("anxiety", "anxity")).toBe(true);
    expect(near("anxiety", "anxitey")).toBe(true);
    expect(near("anxiety", "anxious")).toBe(false);
  });
});
