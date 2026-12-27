import { describe, expect, it } from "vitest";
import { SmoothClock, ease, lightAt, type WordTime } from "./light";

const words: WordTime[] = [
  [1, 1000, 1400],
  [2, 1500, 2500],
  [3, 3000, 4000],
];

describe("lightAt", () => {
  it("comes up just before the first word", () => {
    expect(lightAt(words, 800, null).visible).toBe(false);
    expect(lightAt(words, 900, null)).toMatchObject({ index: 0, visible: true, fill: 0 });
  });

  it("fills the line as the word is held, then keeps it full", () => {
    expect(lightAt(words, 1975, null)).toMatchObject({ index: 1, fill: 0.5, move: 0 });
    expect(lightAt(words, 2600, null)).toMatchObject({ index: 1, fill: 1 });
  });

  it("arrives on the next word as it starts", () => {
    expect(lightAt(words, 2974, null)).toMatchObject({ index: 1 });
    expect(lightAt(words, 2974, null).move).toBeGreaterThan(0.99);
    expect(lightAt(words, 2975, null)).toMatchObject({ index: 2, move: 0, fill: 0 });
  });

  it("moves on to the next ayah only when one follows", () => {
    expect(lightAt(words, 4190, 4200).move).toBe(1);
    expect(lightAt(words, 4190, null).move).toBe(0);
  });

  it("eases between 0 and 1", () => {
    expect([ease(-1), ease(0.5), ease(2)]).toEqual([0, 0.5, 1]);
  });
});

describe("SmoothClock", () => {
  it("runs smoothly between coarse reports", () => {
    const c = new SmoothClock();
    c.reset(1000, 0);
    c.read(1010, true, 1, 10);
    let last = c.read(1010, true, 1, 20);
    for (let now = 36; now < 2000; now += 16) {
      const reported = 1000 + Math.floor(now / 100) * 100; // an element that updates ten times a second
      const t = c.read(reported, true, 1, now);
      expect(t).toBeGreaterThan(last);
      last = t;
    }
    expect(Math.abs(last - 2990)).toBeLessThan(100);
  });

  it("holds still after a seek until the element moves", () => {
    const c = new SmoothClock();
    c.reset(5000, 0);
    expect(c.read(5000, true, 1, 400)).toBe(5000);
    expect(c.read(5000, true, 1, 1200)).toBe(5000);
    expect(c.read(5020, true, 1, 1220)).toBeCloseTo(5020, 0);
  });

  it("jumps with the element when they are far apart, and stops with it", () => {
    const c = new SmoothClock();
    c.reset(0, 0);
    c.read(16, true, 1, 16);
    expect(c.read(9000, true, 1, 32)).toBe(9000);
    expect(c.read(9000, false, 1, 500)).toBe(9000);
  });
});
