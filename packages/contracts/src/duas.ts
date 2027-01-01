// The duas section's own shape. Apart from the others so that the live page does not load it.
import { z } from "zod";

export const DUA_CATEGORIES = [
  "morning", "sleep", "home", "wudu", "food", "weather",
  "masjid", "prayer", "afterprayer", "fasting", "hajj", "salawat",
  "family", "marriage", "children", "provision", "knowledge", "travel", "health", "death", "social",
  "hardship", "forgive", "protect", "guide", "praise", "paradise",
] as const;

export const DUA_FEELINGS = [
  "anx", "gra", "sad", "ovr", "gui", "afr", "far", "hrt", "und", "lon", "sic", "ang", "tir", "tem", "env",
] as const;

/** Where a dua stands in the Quran, so that its recitation can be found and followed. */
export const QuranPassage = z.object({
  surah: z.number().int().min(1).max(114),
  /** [ayah, first word, last word], with words counted from 1 as in words/<reciterId>/NNN.json. */
  ayat: z
    .array(z.tuple([z.number().int().positive(), z.number().int().positive(), z.number().int().positive()]))
    .min(1)
    .refine((x) => x.every(([a, from, to], i) => from <= to && (i === 0 || a === x[i - 1]![0] + 1)), {
      message: "ayat must follow each other and hold at least one word",
    }),
  /** Whose dua it was. */
  by: z.string().min(1).optional(),
  /** The dua of a prophet. */
  prophet: z.literal(true).optional(),
});

export const Dua = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  title: z.string().min(1),
  /** For the Quran, the ayat are divided by "۝" standing alone. */
  arabic: z.string().min(1),
  transliteration: z.string().min(1),
  meaning: z.string().min(1),
  reference: z.string().min(1),
  /** The hadith's grade; "Quran" for the Quran. */
  grade: z.string().min(1),
  categories: z.array(z.enum(DUA_CATEGORIES)).min(1),
  feelings: z.array(z.enum(DUA_FEELINGS)),
  /** How many times it is said. */
  times: z.number().int().min(1),
  /** When to say it, or what is said of it. */
  when: z.string(),
  /** More words that people search for. */
  keywords: z.string(),
  quran: QuranPassage.optional(),
});

/** duas.json: the whole collection. */
export const Duas = z
  .array(Dua)
  .min(1)
  .superRefine((all, ctx) => {
    const seen = new Set<string>();
    all.forEach((d, i) => {
      if (seen.has(d.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: `${d.id} is listed twice` });
      seen.add(d.id);
    });
  });

export type QuranPassage = z.infer<typeof QuranPassage>;
export type Dua = z.infer<typeof Dua>;
export type DuaCategory = (typeof DUA_CATEGORIES)[number];
export type DuaFeeling = (typeof DUA_FEELINGS)[number];
