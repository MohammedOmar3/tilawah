import { readFileSync } from "node:fs";
import { MushafLayout } from "@tilawah/contracts";
import { describe, expect, it } from "vitest";
import { arabicNumber, firstWord, juzOfPage, openBook, surahOfPage } from "./book";

const layout = MushafLayout.parse(JSON.parse(readFileSync("public/data/mushaf/layout.json", "utf8")));
const book = openBook(layout);

describe("openBook", () => {
  it("puts every word of the Quran on 604 pages", () => {
    expect(book.pages).toHaveLength(604);
    const words = book.pages.flat().flatMap((l) => (l.kind === "text" ? l.words : []));
    expect(words[0]).toMatchObject({ s: 1, a: 1, n: 1 });
    expect(words.at(-1)).toMatchObject({ s: 114, a: 6, n: 0 });
    expect(words.filter((w) => w.n === 0)).toHaveLength(6236);
    expect(words.filter((w) => w.n > 0)).toHaveLength(77429);
  });

  it("finds the words of an earlier ayah that the reciter goes back to", () => {
    expect(book.wordOf(81, 18, 2)).toEqual({ s: 81, a: 18, n: 2 });
    expect(book.wordOf(81, 18, 0)).toEqual({ s: 81, a: 17, n: 3 });
    expect(book.wordOf(81, 18, -2)).toEqual({ s: 81, a: 17, n: 1 });
    expect(book.wordOf(81, 18, -3)).toEqual({ s: 81, a: 16, n: 2 });
  });

  it("opens Al-Fatihah with its name line and one glyph per word", () => {
    const [name, basmala] = book.pages[0]!;
    expect(name).toEqual({ kind: "name", surah: 1 });
    expect(basmala).toEqual({
      kind: "text",
      words: [
        { s: 1, a: 1, n: 1, glyphs: "\ufc41" },
        { s: 1, a: 1, n: 2, glyphs: "\ufc42" },
        { s: 1, a: 1, n: 3, glyphs: "\ufc43" },
        { s: 1, a: 1, n: 4, glyphs: "\ufc44" },
        { s: 1, a: 1, n: 0, glyphs: "\ufc45" },
      ],
    });
  });

  it("names every surah once and gives each a basmala but the first and the ninth", () => {
    const lines = book.pages.flat();
    expect(lines.flatMap((l) => (l.kind === "name" ? [l.surah] : []))).toEqual(
      Array.from({ length: 114 }, (_, i) => i + 1),
    );
    expect(lines.filter((l) => l.kind === "basmala")).toHaveLength(112);
  });

  it("knows where ayat are, also the ones that cross a page", () => {
    expect(book.pageOf(2, 255)).toBe(42);
    expect(book.pageOf(18, 1)).toBe(293);
    expect(book.pageOf(67, 1)).toBe(562);
    expect(book.pageOf(114, 6)).toBe(604);
    expect(book.pageOf(1, 8)).toBe(0);
    for (const [p, lines] of book.pages.entries()) {
      for (const l of lines)
        if (l.kind === "text") for (const w of l.words) expect(book.pageOf(w.s, w.a, w.n)).toBe(p + 1);
    }
  });

  it("titles pages like the print", () => {
    expect(surahOfPage(book, 562)).toBe(67);
    expect(surahOfPage(book, 604)).toBe(112);
    expect(firstWord(book, 2)).toMatchObject({ s: 2, a: 1, n: 1 });
    expect([1, 21, 22, 562, 582, 604].map(juzOfPage)).toEqual([1, 1, 2, 29, 30, 30]);
    expect(arabicNumber(604)).toBe("٦٠٤");
  });
});
