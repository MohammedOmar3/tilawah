import { describe, expect, it } from "vitest";
import { fadeVolume, type FadeTimers } from "./fade";

function manualTimers() {
  let fn: (() => void) | null = null;
  const timers: FadeTimers = {
    setInterval: (f) => {
      fn = f;
      return 1 as never;
    },
    clearInterval: () => {
      fn = null;
    },
  };
  return { timers, tick: () => fn?.(), running: () => fn !== null };
}

describe("fadeVolume", () => {
  it("moves every element to the target in even steps, then stops", async () => {
    const t = manualTimers();
    const els = [{ volume: 1 }, { volume: 0.5 }];
    const f = fadeVolume(els, 0, 200, t.timers); // 4 steps of 50 ms
    t.tick();
    expect(els[0]!.volume).toBeCloseTo(0.75);
    expect(els[1]!.volume).toBeCloseTo(0.375);
    t.tick();
    t.tick();
    t.tick();
    expect(els.map((e) => e.volume)).toEqual([0, 0]);
    expect(t.running()).toBe(false);
    await f.done;
  });

  it("can be cancelled part way", async () => {
    const t = manualTimers();
    const el = { volume: 0 };
    const f = fadeVolume([el], 1, 200, t.timers);
    t.tick();
    f.cancel();
    expect(el.volume).toBeCloseTo(0.25);
    expect(t.running()).toBe(false);
    await f.done;
  });
});
