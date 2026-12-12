import { describe, expect, it } from "vitest";
import programme from "../fixtures/programme.example.json";
import timings from "../fixtures/timings.example.json";
import surahs from "../fixtures/surahs.sample.json";
import text from "../fixtures/text.sample.json";
import translation from "../fixtures/translation.sample.json";
import presence from "../fixtures/presence.example.json";
import ws from "../fixtures/ws-messages.json";
import stations from "../fixtures/stations.example.json";
import { ClientMessage, Presence, Programme, ServerMessage, Surah, SurahText, SurahTranslation, Stations, Timings } from "../src";

describe("schemas accept fixtures", () => {
  it("programme", () => expect(Programme.parse(programme)).toBeTruthy());
  it("timings", () => expect(Timings.parse(timings)).toBeTruthy());
  it("surahs", () => surahs.forEach((s) => expect(Surah.parse(s)).toBeTruthy()));
  it("text", () => expect(SurahText.parse(text)).toBeTruthy());
  it("translation", () => expect(SurahTranslation.parse(translation)).toBeTruthy());
  it("presence", () => expect(Presence.parse(presence)).toBeTruthy());
  it("stations", () => expect(Stations.parse(stations)).toBeTruthy());
  it("presence from an API without totals", () => {
    const { totals: _, ...older } = presence;
    expect(Presence.parse(older).totals).toBeUndefined();
  });
  it("client messages", () => ws.clientValid.forEach((m) => expect(ClientMessage.parse(m)).toBeTruthy()));
  it("server messages", () => ws.serverValid.forEach((m) => expect(ServerMessage.parse(m)).toBeTruthy()));
});

describe("schemas reject bad input", () => {
  it("stations whose default is not listed", () =>
    expect(Stations.safeParse({ ...stations, default: "nobody" }).success).toBe(false));
  it("stations with a repeated id", () =>
    expect(Stations.safeParse({ ...stations, stations: [stations.stations[0], stations.stations[0]] }).success).toBe(false));
  it("a station programme outside /data", () =>
    expect(
      Stations.safeParse({ ...stations, stations: [{ ...stations.stations[0], programme: "https://x.test/p.json" }] }).success,
    ).toBe(false));
  it("a translation id without a language code", () =>
    expect(SurahTranslation.safeParse({ ...translation, id: "pickthall" }).success).toBe(false));
  it("invalid client messages", () =>
    ws.clientInvalid.forEach((m) => expect(ClientMessage.safeParse(m).success).toBe(false)));
  it("overlapping segments", () =>
    expect(
      Timings.safeParse({
        surah: 1,
        reciter: "x",
        segments: [
          { ayah: 1, startMs: 0, endMs: 5000 },
          { ayah: 2, startMs: 4000, endMs: 6000 },
        ],
      }).success,
    ).toBe(false));
  it("unsorted segments", () =>
    expect(
      Timings.safeParse({
        surah: 1,
        reciter: "x",
        segments: [
          { ayah: 2, startMs: 5000, endMs: 6000 },
          { ayah: 1, startMs: 0, endMs: 1000 },
        ],
      }).success,
    ).toBe(false));
  it("segment ending before it starts", () =>
    expect(
      Timings.safeParse({ surah: 1, reciter: "x", segments: [{ ayah: 1, startMs: 10, endMs: 5 }] }).success,
    ).toBe(false));
  it("empty programme", () => expect(Programme.safeParse({ ...programme, tracks: [] }).success).toBe(false));
});
