import { describe, expect, it } from "vitest";
import { swipeAxis, swipeStep } from "./use-swipe";

describe("swipeAxis", () => {
  it("waits for the slop, then picks the dominant axis", () => {
    expect(swipeAxis(3, 4)).toBeNull();
    expect(swipeAxis(30, 5)).toBe("x");
    expect(swipeAxis(-30, 10)).toBe("x");
    expect(swipeAxis(10, 30)).toBe("y");
    expect(swipeAxis(20, 20)).toBe("y"); // diagonal: leave it to scrolling
  });
});

describe("swipeStep", () => {
  it("left goes to the next station, right to the previous, short drags stay", () => {
    expect(swipeStep(-120)).toBe(1);
    expect(swipeStep(120)).toBe(-1);
    expect(swipeStep(40)).toBe(0);
    expect(swipeStep(-69)).toBe(0);
  });
});
