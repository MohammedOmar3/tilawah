import { describe, expect, it } from "vitest";
import { surahGlyph } from "@/components/mushaf/fonts";

describe("surahGlyph", () => {
  it("is one character of the font, numbered as the surah is written", () => {
    expect(surahGlyph(1)).toBe("\ue001");
    expect(surahGlyph(95)).toBe("\ue095");
    expect(surahGlyph(114)).toBe("\ue114");
  });
});
