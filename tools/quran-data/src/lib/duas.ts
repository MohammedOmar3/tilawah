import { Duas, type Dua } from "@tilawah/contracts/duas";
import type { Surah } from "@tilawah/contracts";

/** The curated list: like duas.json, except that a Quran dua names its words instead of holding them. */
type Curated = Omit<Dua, "arabic" | "reference" | "grade"> & Partial<Pick<Dua, "arabic" | "reference" | "grade">>;
type Ayah = { n: number; text: string };

const LETTER = /[\u0621-\u064a\u0671]/;
const BASMALA_WORDS = 4;

/** Words `from` to `to` of an ayah, with the waqf signs between them. A rub sign before the first word is left out. */
export function wordsOfAyah(surah: number, ayah: Ayah, from: number, to: number): string {
  // Tanzil writes the basmala before the first ayah of a surah; it is part of the ayah only in Al-Fatihah.
  const skip = ayah.n === 1 && surah !== 1 && surah !== 9 ? BASMALA_WORDS : 0;
  const tokens = ayah.text.split(" ");
  const at = tokens.flatMap((t, i) => (LETTER.test(t) ? [i] : []));
  const start = at[skip + from - 1];
  const end = at[skip + to - 1];
  if (start === undefined || end === undefined) {
    throw new Error(`${surah}:${ayah.n} has ${at.length - skip} words, not ${to}`);
  }
  return tokens.slice(start, end + 1).join(" ");
}

/** Completes the curated list with the text of the Quran duas. */
export function buildDuas(curated: readonly Curated[], text: ReadonlyMap<number, Ayah[]>, surahs: readonly Surah[]): Dua[] {
  return Duas.parse(
    curated.map((d) => {
      if (!d.quran) return d;
      const { surah, ayat } = d.quran;
      if (d.arabic !== undefined) throw new Error(`${d.id}: the text of the Quran is not written in the list`);
      const first = ayat[0]![0];
      const last = ayat.at(-1)![0];
      const { id, title, ...rest } = d;
      return {
        id,
        title,
        arabic: ayat.map(([a, from, to]) => wordsOfAyah(surah, text.get(surah)![a - 1]!, from, to)).join(" ۝ "),
        ...rest,
        reference: `${surahs[surah - 1]!.nameTransliterated} ${surah}:${first}${last > first ? `–${last}` : ""}`,
        grade: "Quran",
      };
    }),
  );
}
