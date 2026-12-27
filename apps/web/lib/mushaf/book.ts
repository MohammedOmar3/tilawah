import type { MushafLayout } from "@tilawah/contracts";

/** An ayah, by surah and number. */
export interface AyahRef {
  s: number;
  a: number;
}

/** One word on a page, or an ayah marker (n = 0), as the page font draws it. */
export interface PageWord extends AyahRef {
  n: number;
  glyphs: string;
}

export type PageLine = { kind: "name"; surah: number } | { kind: "basmala" } | { kind: "text"; words: PageWord[] };

export interface Book {
  /** pages[0] is page 1. */
  pages: PageLine[][];
  juz: readonly (readonly [number, number])[];
  /** Number of ayat in a surah. */
  ayahCount(surah: number): number;
  /** The page a word is on (its ayah's first word by default), or 0 when there is no such word. */
  pageOf(surah: number, ayah: number, word?: number): number;
  /**
   * The word a recitation is on. Its words count from 1 in the ayah being recited; where the reciter goes back
   * to an earlier ayah, they count down from 0, the last word of the ayah before.
   */
  wordOf(surah: number, ayah: number, word: number): Omit<PageWord, "glyphs">;
}

export const PAGES = 604;
/** The page fonts draw their glyphs, in reading order, from this code point on. */
const FIRST_GLYPH = 0xfc41;

export const compareAyat = (x: AyahRef, y: AyahRef): number => x.s - y.s || x.a - y.a;

/** Lays the words of the Quran out on the pages of the mushaf. */
export function openBook(layout: MushafLayout): Book {
  const { words } = layout;
  let s = 1;
  let a = 1;
  let n = 1;
  const next = (): Omit<PageWord, "glyphs"> => {
    const word = { s, a, n };
    if (n === 0) {
      n = 1;
      if (a < words[s - 1]!.length) a++;
      else {
        s++;
        a = 1;
      }
    } else n = n < words[s - 1]![a - 1]! ? n + 1 : 0;
    return word;
  };
  const starts = new Map<string, number>();
  /** Where an ayah carries on to the next page: the first word there. */
  const turns = new Map<string, { page: number; from: number }>();
  const pages = layout.lines.map((lines, p) => {
    const extra = new Map<number, number>();
    for (const i of layout.signs[p]!) extra.set(i, (extra.get(i) ?? 0) + 1);
    let glyph = FIRST_GLYPH;
    let index = 0;
    return lines.map((line): PageLine => {
      if (line < 0) return { kind: "name", surah: -line };
      if (line === 0) return { kind: "basmala" };
      return {
        kind: "text",
        words: Array.from({ length: line }, () => {
          const word = next();
          const size = 1 + (extra.get(index) ?? 0);
          const glyphs = String.fromCodePoint(...Array.from({ length: size }, (_, i) => glyph + i));
          glyph += size;
          const key = `${word.s}:${word.a}`;
          const start = starts.get(key);
          if (start === undefined) starts.set(key, p + 1);
          else if (start !== p + 1 && !turns.has(key)) turns.set(key, { page: p + 1, from: word.n || Infinity });
          index++;
          return { ...word, glyphs };
        }),
      };
    });
  });
  return {
    pages,
    juz: layout.juz,
    ayahCount: (surah) => words[surah - 1]?.length ?? 0,
    pageOf: (surah, ayah, word = 1) => {
      const key = `${surah}:${ayah}`;
      const turn = turns.get(key);
      return turn && (word || Infinity) >= turn.from ? turn.page : (starts.get(key) ?? 0);
    },
    wordOf: (s, ayah, word) => {
      let a = ayah;
      let n = word;
      while (n < 1 && a > 1) n += words[s - 1]![--a - 1]!;
      return { s, a, n };
    },
  };
}

/** The first word on a page. */
export function firstWord(book: Book, page: number): PageWord | null {
  for (const line of book.pages[page - 1] ?? []) if (line.kind === "text") return line.words[0] ?? null;
  return null;
}

/** The surah that a page is titled with: the one that opens it. */
export function surahOfPage(book: Book, page: number): number {
  const top = book.pages[page - 1]?.[0];
  return top?.kind === "name" ? top.surah : (firstWord(book, page)?.s ?? 1);
}

/** The juz printed at the head of a page: every juz but the first opens on page 20j - 18. */
export const juzOfPage = (page: number): number => Math.min(30, Math.max(1, Math.floor((page + 18) / 20)));

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const arabicNumber = (n: number): string => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]!);
