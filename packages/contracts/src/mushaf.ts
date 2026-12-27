// The mushaf's own shapes. Apart from the others so that the live page does not load them.
import { z } from "zod";

const Ms = z.number().int().min(0);

/**
 * mushaf/layout.json: where every word sits in the 15-line Madinah mushaf. Words are listed in reading
 * order with each ayah's marker after its last word, and laid out line by line, page by page.
 */
export const MushafLayout = z
  .object({
    /** Per surah, the number of words in each ayah, without its marker. */
    words: z.array(z.array(z.number().int().positive()).min(3)).length(114),
    /** Per page, top to bottom: -s is the name of surah s, 0 the basmala, n a line of n words and markers. */
    lines: z.array(z.array(z.number().int().min(-114)).min(8).max(15)).length(604),
    /** Per page: the word on the page that each extra glyph (a waqf, rub or sajdah sign) belongs to. */
    signs: z.array(z.array(z.number().int().min(0))).length(604),
    /** Where each juz starts, as [surah, ayah]. */
    juz: z.array(z.tuple([z.number().int().min(1).max(114), z.number().int().min(1)])).length(30),
  })
  .superRefine((m, ctx) => {
    const words = m.words.flat().reduce((t, n) => t + n + 1, 0);
    const placed = m.lines.flat().reduce((t, n) => t + Math.max(0, n), 0);
    if (words !== placed) ctx.addIssue({ code: "custom", message: `${placed} words on the lines, ${words} in the ayat` });
  });

/**
 * One ayah of a recitation: its start and end, and [word, start, end] as each word is heard. Words count from 1.
 * Where the reciter goes back to an earlier ayah, its words count down from 0, the last word before this ayah.
 */
export const AyahWords = z.tuple([Ms, Ms, z.array(z.tuple([z.number().int(), Ms, Ms])).min(1)]);

/**
 * words/<reciterId>/NNN.json: when each word is recited, in ms from the start of the surah's audio. A word
 * the reciter repeats is listed again, in the order it is heard.
 */
export const WordTimings = z
  .object({
    surah: z.number().int().min(1).max(114),
    reciter: z.string().min(1),
    ayahs: z.array(AyahWords).min(3),
  })
  .superRefine((t, ctx) => {
    let at = 0;
    t.ayahs.forEach(([start, end, words], i) => {
      const bad = (message: string) => ctx.addIssue({ code: "custom", path: ["ayahs", i], message });
      if (start < at || end <= start) bad("ayat must be in order and not overlap");
      at = start;
      for (const [, from, to] of words) {
        if (from < at || to < from || to > end) bad("words must be in order, inside their ayah");
        at = to;
      }
      at = end;
    });
  });

export type MushafLayout = z.infer<typeof MushafLayout>;
export type AyahWords = z.infer<typeof AyahWords>;
export type WordTimings = z.infer<typeof WordTimings>;
