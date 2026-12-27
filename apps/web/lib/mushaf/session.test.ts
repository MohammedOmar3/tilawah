import { describe, expect, it } from "vitest";
import {
  ALONG,
  LISTEN,
  MEMORY,
  ayatOf,
  endsMemory,
  hasLeft,
  inPassage,
  memoryStart,
  passageAfter,
  planSession,
  skipTo,
} from "./session";

const counts = (s: number) => ({ 112: 4, 113: 5, 114: 6 })[s] ?? 0;
const ayat = [1, 2, 3].map((a) => ({ s: 112, a }));
const brief = (steps: ReturnType<typeof planSession>) => steps.map((x) => `${x.a}/${x.stage}/${x.rep}`);

describe("passages", () => {
  it("run into the next surah", () => {
    const p = { from: { s: 112, a: 3 }, to: { s: 113, a: 2 } };
    expect(ayatOf(p, counts)).toEqual([
      { s: 112, a: 3 },
      { s: 112, a: 4 },
      { s: 113, a: 1 },
      { s: 113, a: 2 },
    ]);
    expect(inPassage(p, { s: 112, a: 4 })).toBe(true);
    expect(inPassage(p, { s: 113, a: 3 })).toBe(false);
  });

  it("are followed by one as long, cut at the end of the surah", () => {
    expect(passageAfter({ from: { s: 113, a: 1 }, to: { s: 113, a: 2 } }, counts)).toEqual({
      from: { s: 113, a: 3 },
      to: { s: 113, a: 4 },
    });
    expect(passageAfter({ from: { s: 113, a: 1 }, to: { s: 113, a: 4 } }, counts)?.to.a).toBe(5);
    expect(passageAfter({ from: { s: 113, a: 1 }, to: { s: 113, a: 5 } }, counts)).toBeNull();
  });
});

describe("planSession", () => {
  it("takes one ayah at a time and joins it to those before", () => {
    expect(brief(planSession(ayat.slice(0, 2), 2, true))).toEqual([
      "1/1/1",
      "1/1/2",
      "1/2/1",
      "1/2/2",
      "1/3/1",
      "2/1/1",
      "2/1/2",
      "2/2/1",
      "2/2/2",
      "2/3/1",
      "1/3/1",
      "2/3/1",
    ]);
  });

  it("or takes the passage whole", () => {
    expect(brief(planSession(ayat.slice(0, 2), 1, false))).toEqual([
      "1/1/1",
      "2/1/1",
      "1/2/1",
      "2/2/1",
      "1/3/1",
      "2/3/1",
    ]);
  });

  it("skips and repeats whole stages", () => {
    const steps = planSession(ayat, 3, true);
    expect(steps[skipTo(steps, 1, 1)]).toMatchObject({ a: 1, stage: ALONG, rep: 1 });
    expect(steps[skipTo(steps, 4, -1)]).toMatchObject({ a: 1, stage: ALONG, rep: 1 });
    expect(steps[skipTo(steps, 3, -1)]).toMatchObject({ a: 1, stage: LISTEN, rep: 1 });
    expect(skipTo(steps, 0, -1)).toBe(0);
    expect(skipTo(steps, steps.length - 1, 1)).toBe(steps.length);
  });

  it("knows where a recitation from memory begins and ends", () => {
    const steps = planSession(ayat, 1, true);
    const last = steps.length - 1;
    expect(steps[last]).toMatchObject({ a: 3, stage: MEMORY });
    expect(endsMemory(steps, last)).toBe(true);
    expect(endsMemory(steps, last - 1)).toBe(false);
    expect(memoryStart(steps, last)).toBe(last - 2);
    expect(endsMemory(steps, 0)).toBe(false);
  });

  it("takes more words off the page with every repeat, starting with none", () => {
    const steps = planSession([{ s: 112, a: 1 }], 5, true).filter((x) => x.stage === ALONG);
    const left = steps.map((x) => Array.from({ length: 20 }, (_, i) => i + 1).filter((n) => hasLeft(x, 1, n)).length);
    expect(left).toEqual([0, 4, 8, 12, 16]);
  });
});
