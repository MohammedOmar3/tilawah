import { describe, expect, it } from "vitest";
import { duasHash, mushafHash } from "./use-hash";

describe("mushafHash", () => {
  it("reads the page from the address", () => {
    expect(mushafHash("#page-562")).toEqual({ page: 562 });
    expect(mushafHash("#quran")).toEqual({ page: null });
    expect(mushafHash("#page-605")).toEqual({ page: null });
    expect(mushafHash("")).toBeNull();
    expect(mushafHash("#page-abc")).toBeNull();
  });
});

describe("duasHash", () => {
  it("tells the front page, a list and a dua apart", () => {
    expect(duasHash("#duas")).toEqual({ set: null, dua: null });
    expect(duasHash("#duas/feeling-far-from-allah")).toEqual({ set: "feeling-far-from-allah", dua: null });
    expect(duasHash("#dua/kursi")).toEqual({ set: null, dua: "kursi" });
    expect(duasHash("#quran")).toBeNull();
    expect(duasHash("")).toBeNull();
    expect(duasHash("#duas/%3Cscript")).toBeNull();
  });
});
