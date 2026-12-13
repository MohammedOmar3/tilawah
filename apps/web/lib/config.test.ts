import { afterEach, describe, expect, it, vi } from "vitest";
import { getTranslationId, readConfig } from "./config";

const base = {
  NEXT_PUBLIC_API_URL: "http://localhost:8080",
  NEXT_PUBLIC_WS_URL: "ws://localhost:8080/v1/ws",
};

describe("readConfig", () => {
  it("applies defaults", () => {
    expect(readConfig(base)).toEqual({
      apiUrl: "http://localhost:8080",
      wsUrl: "ws://localhost:8080/v1/ws",
      stationsUrl: "/data/stations.json",
      rateNudgeMax: 0.02,
      translationId: "en.pickthall",
      presencePollMs: 15000,
      e2e: false,
    });
  });

  it("treats empty strings as unset", () => {
    const c = readConfig({
      ...base,
      NEXT_PUBLIC_STATIONS_URL: "",
      NEXT_PUBLIC_RATE_NUDGE_MAX: "",
    });
    expect(c.stationsUrl).toBe("/data/stations.json");
    expect(c.rateNudgeMax).toBe(0.02);
  });

  it("shows Pickthall by default and no translation when set to off", () => {
    expect(readConfig({ ...base, NEXT_PUBLIC_TRANSLATION_ID: "" }).translationId).toBe("en.pickthall");
    expect(readConfig({ ...base, NEXT_PUBLIC_TRANSLATION_ID: "off" }).translationId).toBe("");
  });

  it("rejects a translation id that is not a Tanzil-style id", () => {
    expect(() => readConfig({ ...base, NEXT_PUBLIC_TRANSLATION_ID: "../x" })).toThrow(/NEXT_PUBLIC_TRANSLATION_ID/);
  });

  it("strips a trailing slash from the API URL", () => {
    expect(readConfig({ ...base, NEXT_PUBLIC_API_URL: "https://api.example/" }).apiUrl).toBe("https://api.example");
  });

  it("reads every variable", () => {
    const c = readConfig({
      ...base,
      NEXT_PUBLIC_STATIONS_URL: "/data/stations.dev.json",
      NEXT_PUBLIC_RATE_NUDGE_MAX: "0",
      NEXT_PUBLIC_TRANSLATION_ID: "en.sahih",
      NEXT_PUBLIC_PRESENCE_POLL_MS: "1000",
      NEXT_PUBLIC_E2E: "1",
    });
    expect(c).toMatchObject({
      stationsUrl: "/data/stations.dev.json",
      rateNudgeMax: 0,
      translationId: "en.sahih",
      presencePollMs: 1000,
      e2e: true,
    });
  });

  it.each([
    ["NEXT_PUBLIC_API_URL", { NEXT_PUBLIC_API_URL: undefined }],
    ["NEXT_PUBLIC_WS_URL", { NEXT_PUBLIC_WS_URL: "" }],
    ["NEXT_PUBLIC_WS_URL", { NEXT_PUBLIC_WS_URL: "http://localhost:8080/v1/ws" }],
    ["NEXT_PUBLIC_RATE_NUDGE_MAX", { NEXT_PUBLIC_RATE_NUDGE_MAX: "0.06" }],
    ["NEXT_PUBLIC_RATE_NUDGE_MAX", { NEXT_PUBLIC_RATE_NUDGE_MAX: "-0.01" }],
    ["NEXT_PUBLIC_RATE_NUDGE_MAX", { NEXT_PUBLIC_RATE_NUDGE_MAX: "fast" }],
    ["NEXT_PUBLIC_PRESENCE_POLL_MS", { NEXT_PUBLIC_PRESENCE_POLL_MS: "999" }],
    ["NEXT_PUBLIC_E2E", { NEXT_PUBLIC_E2E: "yes" }],
  ])("rejects a bad %s", (name, override) => {
    expect(() => readConfig({ ...base, ...override })).toThrow(name);
  });
});

describe("getTranslationId", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("works without the API URLs, so the page can prerender", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    vi.stubEnv("NEXT_PUBLIC_TRANSLATION_ID", "");
    expect(getTranslationId()).toBe("en.pickthall");
    vi.stubEnv("NEXT_PUBLIC_TRANSLATION_ID", "off");
    expect(getTranslationId()).toBe("");
  });
});
