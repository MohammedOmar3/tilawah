import { readFileSync } from "node:fs";
import path from "node:path";
import { Timings } from "@tilawah/contracts";
import { describe, expect, it } from "vitest";
import { pad3, webDataDir } from "./paths";
import { convertQuranComTimings, correctTimings, timingCorrections } from "./timings";

const source = (chapter: number, stamps: [string, number, number][]) => ({
  audio_file: {
    chapter_id: chapter,
    timestamps: stamps.map(([verse_key, timestamp_from, timestamp_to]) => ({ verse_key, timestamp_from, timestamp_to })),
  },
});

describe("convertQuranComTimings", () => {
  it("converts verse timestamps to spec segments", () => {
    const t = convertQuranComTimings(source(18, [["18:1", 500, 17840], ["18:2", 17840, 30210]]), "alafasy");
    expect(t).toEqual({
      surah: 18,
      reciter: "alafasy",
      segments: [
        { ayah: 1, startMs: 500, endMs: 17840 },
        { ayah: 2, startMs: 17840, endMs: 30210 },
      ],
    });
  });

  it("adds an ayah 0 segment when the first verse starts after 1 s", () => {
    const t = convertQuranComTimings(source(18, [["18:1", 5120, 17840]]), "alafasy");
    expect(t.segments[0]).toEqual({ ayah: 0, startMs: 0, endMs: 5120 });
    expect(t.segments[1]).toEqual({ ayah: 1, startMs: 5120, endMs: 17840 });
  });

  it("applies a global offset and clamps at 0", () => {
    const t = convertQuranComTimings(source(1, [["1:1", 200, 6090], ["1:2", 6090, 11680]]), "alafasy", { offsetMs: -300 });
    expect(t.segments).toEqual([
      { ayah: 1, startMs: 0, endMs: 5790 },
      { ayah: 2, startMs: 5790, endMs: 11380 },
    ]);
  });

  it("rejects a verse from another surah", () => {
    expect(() => convertQuranComTimings(source(2, [["2:1", 0, 10], ["3:2", 10, 20]]), "alafasy")).toThrow(/3:2/);
  });

  it("rejects missing ayahs", () => {
    expect(() => convertQuranComTimings(source(2, [["2:1", 0, 10], ["2:3", 10, 20]]), "alafasy")).toThrow(/ayah 2/);
  });

  it("starts a verse that overlaps the previous one where the previous ends", () => {
    // Quran.com's 60:12 starts 5.6 s before 60:11 ends; the previous verse's words run to its end.
    const t = convertQuranComTimings(source(60, [["60:1", 0, 370], ["60:2", 364, 414]]), "alafasy");
    expect(t.segments).toEqual([
      { ayah: 1, startMs: 0, endMs: 370 },
      { ayah: 2, startMs: 370, endMs: 414 },
    ]);
  });

  it("rejects a verse swallowed by the previous one", () => {
    expect(() => convertQuranComTimings(source(2, [["2:1", 0, 50], ["2:2", 10, 40]]), "alafasy")).toThrow();
  });
});

describe("correctTimings", () => {
  const wrong = {
    surah: 82,
    reciter: "alafasy",
    segments: [
      { ayah: 1, startMs: 0, endMs: 4000 },
      { ayah: 2, startMs: 4000, endMs: 6000 },
    ],
  };

  it("replaces the ayah starts and runs the last ayah to the end of the audio", () => {
    expect(correctTimings(wrong, 12000, { alafasy: { "82": [0, 7000] } }).segments).toEqual([
      { ayah: 1, startMs: 0, endMs: 7000 },
      { ayah: 2, startMs: 7000, endMs: 12000 },
    ]);
  });

  it("leaves surahs and reciters without a correction alone", () => {
    expect(correctTimings(wrong, 12000, { alafasy: { "78": [0, 7000] } })).toBe(wrong);
    expect(correctTimings(wrong, 12000, { shuraim: { "82": [0, 7000] } })).toBe(wrong);
  });

  it("rejects a correction with the wrong number of ayahs", () => {
    expect(() => correctTimings(wrong, 12000, { alafasy: { "82": [0] } })).toThrow(/1 starts for 2 ayahs/);
  });

  it("has a start for every ayah in the shipped corrections, and the shipped timings use them", () => {
    for (const [reciter, surahs] of Object.entries(timingCorrections)) {
      for (const [surah, starts] of Object.entries(surahs)) {
        const file = path.join(webDataDir, "timings", reciter, `${pad3(Number(surah))}.json`);
        const shipped = Timings.parse(JSON.parse(readFileSync(file, "utf8")));
        expect(shipped.segments.map((s) => s.startMs)).toEqual(starts);
      }
    }
  });
});
