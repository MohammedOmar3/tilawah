// The words of a Quran dua, and when each of them is recited.
import type { AyahWords } from "@tilawah/contracts/mushaf";
import type { QuranPassage } from "@tilawah/contracts/duas";

/** A piece of the text: a word that can be lit, a waqf sign, or the end of an ayah. */
export type Token = { kind: "word"; text: string; key: string } | { kind: "sign"; text: string } | { kind: "end"; ayah: number };

const LETTER = /[\u0621-\u064a\u0671]/;

export function tokensOf(arabic: string, { ayat }: Pick<QuranPassage, "ayat">): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let word = ayat[0]![1];
  for (const text of arabic.split(" ")) {
    if (text === "۝") {
      tokens.push({ kind: "end", ayah: ayat[i++]![0] });
      word = ayat[i]![1];
    } else if (LETTER.test(text)) tokens.push({ kind: "word", text, key: `${ayat[i]![0]}:${word++}` });
    else tokens.push({ kind: "sign", text });
  }
  // One ayah, or a part of it, stands without a number.
  if (i > 0) tokens.push({ kind: "end", ayah: ayat[i]![0] });
  return tokens;
}

/** The part of a surah's recording that recites a passage. */
export interface Clip {
  startMs: number;
  endMs: number;
  /** Each word as it is heard, by the key of its token. */
  words: readonly { key: string; at: number }[];
}

export function clipOf({ ayat }: Pick<QuranPassage, "ayat">, times: readonly AyahWords[]): Clip {
  const heard = ayat.flatMap(([ayah, from, to]) => {
    const words = times[ayah - 1]?.[2] ?? [];
    const first = words.findIndex(([n]) => n === from);
    // The reciter may go back over words, so the passage ends where its last word is last heard.
    const last = words.findLastIndex(([n]) => n === to);
    if (first < 0 || last < first) throw new Error(`the recitation of ayah ${ayah} has no words ${from} to ${to}`);
    return words.slice(first, last + 1).map(([n, start, end]) => ({ key: `${ayah}:${n}`, at: start, end }));
  });
  return { startMs: heard[0]!.at, endMs: heard.at(-1)!.end, words: heard.map(({ key, at }) => ({ key, at })) };
}

/** Which word is being recited; -1 before the first. */
export function heardAt(clip: Clip, ms: number): number {
  return clip.words.findLastIndex((w) => w.at <= ms);
}
