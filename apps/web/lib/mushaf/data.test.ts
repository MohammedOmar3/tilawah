import { describe, expect, it, vi } from "vitest";
import { createMushafLoaders } from "./data";

const words = { surah: 112, reciter: "dev", ayahs: [1, 2, 3, 4].map((i) => [i * 100, i * 100 + 90, [[1, i * 100, i * 100 + 90]]]) };

describe("mushaf data", () => {
  it("is validated and fetched once", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify(words)));
    const { loadWordTimings } = createMushafLoaders(fetchFn);
    expect((await loadWordTimings("dev", 112)).ayahs).toHaveLength(4);
    await loadWordTimings("dev", 112);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith("/data/words/dev/112.json");
  });

  it("is tried again after a failure", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("{}"));
    const { loadMushafLayout } = createMushafLoaders(fetchFn);
    await expect(loadMushafLayout()).rejects.toThrow("503");
    await expect(loadMushafLayout()).rejects.toThrow("unexpected shape");
  });
});
