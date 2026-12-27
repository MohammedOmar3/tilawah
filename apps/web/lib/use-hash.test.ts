import { describe, expect, it } from "vitest";
import { mushafHash } from "./use-hash";

describe("mushafHash", () => {
  it("reads the page from the address", () => {
    expect(mushafHash("#page-562")).toEqual({ page: 562 });
    expect(mushafHash("#quran")).toEqual({ page: null });
    expect(mushafHash("#page-605")).toEqual({ page: null });
    expect(mushafHash("")).toBeNull();
    expect(mushafHash("#page-abc")).toBeNull();
  });
});
