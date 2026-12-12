import { compileProgramme, type Stations, type Timings } from "@tilawah/contracts";
import { describe, expect, it } from "vitest";
import { linkedStation, neighbour, pickStation, stationNow, stationSearch } from "./stations";

const stations: Stations = {
  default: "alafasy",
  stations: [
    {
      id: "alafasy",
      name: "Mishary Rashid Alafasy",
      short: "Alafasy",
      nameArabic: "مشاري راشد العفاسي",
      programme: "/data/programme.json",
    },
    {
      id: "shuraim",
      name: "Saud Al-Shuraim",
      short: "Al-Shuraim",
      nameArabic: "سعود الشريم",
      programme: "/data/programmes/shuraim.json",
    },
  ],
};

describe("pickStation", () => {
  it("prefers the link, then the saved choice, then the default", () => {
    expect(pickStation(stations, "shuraim", "alafasy")).toBe("shuraim");
    expect(pickStation(stations, null, "shuraim")).toBe("shuraim");
    expect(pickStation(stations, null, null)).toBe("alafasy");
  });
  it("ignores stations that no longer exist", () => {
    expect(pickStation(stations, "gone", "also-gone")).toBe("alafasy");
    expect(pickStation(stations, "gone", "shuraim")).toBe("shuraim");
  });
});

describe("station links", () => {
  it("reads the station parameter", () => {
    expect(linkedStation("?station=shuraim")).toBe("shuraim");
    expect(linkedStation("")).toBeNull();
  });
  it("gives the default station the plain address and keeps other parameters", () => {
    expect(stationSearch("?station=shuraim", "alafasy", "alafasy")).toBe("");
    expect(stationSearch("", "shuraim", "alafasy")).toBe("?station=shuraim");
    expect(stationSearch("?x=1&station=shuraim", "alafasy", "alafasy")).toBe("?x=1");
  });
});

describe("neighbour", () => {
  const ids = ["a", "b", "c"];
  it("steps without wrapping around", () => {
    expect(neighbour(ids, "b", 1)).toBe("c");
    expect(neighbour(ids, "b", -1)).toBe("a");
    expect(neighbour(ids, "c", 1)).toBeNull();
    expect(neighbour(ids, "a", -1)).toBeNull();
    expect(neighbour(ids, "zz", 1)).toBeNull();
  });
});

describe("stationNow", () => {
  const c = compileProgramme({
    version: "t.1",
    epoch: "2026-12-13T00:00:00Z",
    reciter: { id: "shuraim", name: "Saud Al-Shuraim", riwayah: "hafs" },
    tracks: [
      {
        surah: 1,
        durationMs: 10_000,
        audio: "/a/001.m4a",
        timings: "/data/timings/shuraim/001.json",
      },
      {
        surah: 2,
        durationMs: 20_000,
        audio: "/a/002.m4a",
        timings: "/data/timings/shuraim/002.json",
      },
    ],
  });
  const t0 = Date.parse("2026-12-13T00:00:00Z");
  const timings2: Timings = {
    surah: 2,
    reciter: "shuraim",
    segments: [
      { ayah: 1, startMs: 0, endMs: 5000 },
      { ayah: 2, startMs: 5000, endMs: 20_000 },
    ],
  };

  it("follows the station's own clock", () => {
    expect(stationNow(c, t0 + 16_000, timings2)).toEqual({
      trackIndex: 1,
      surah: 2,
      posInTrackMs: 6000,
      durationMs: 20_000,
      msToNextTrack: 14_000,
      ayah: 2,
      timingsUrl: "/data/timings/shuraim/002.json",
    });
  });
  it("has no ayah until the right timings are loaded", () => {
    expect(stationNow(c, t0 + 16_000).ayah).toBeNull();
    expect(stationNow(c, t0 + 1000, timings2).ayah).toBeNull(); // timings for another surah
  });
});
