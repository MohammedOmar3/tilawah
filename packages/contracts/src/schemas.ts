import { z } from "zod";

const SurahNumber = z.number().int().min(1).max(114);
const Ms = z.number().int().min(0);

export const Surah = z.object({
  number: SurahNumber,
  nameArabic: z.string().min(1),
  nameTransliterated: z.string().min(1),
  nameEnglish: z.string().min(1),
  ayahCount: z.number().int().positive(),
  revelation: z.enum(["meccan", "medinan"]),
});
export const Surahs = z.array(Surah).length(114);

const Ayahs = z.array(z.object({ n: z.number().int().positive(), text: z.string().min(1) })).min(1);

export const SurahText = z.object({
  surah: SurahNumber,
  source: z.string().min(1),
  ayahs: Ayahs,
});

/** A translation of one surah, keyed by ayah number like the Arabic text. */
export const SurahTranslation = z.object({
  surah: SurahNumber,
  /** Tanzil-style id: language code, a dot, the translation's slug ("en.pickthall"). */
  id: z.string().regex(/^[a-z]{2,3}\.[a-z0-9-]+$/),
  /** Shown under the translation ("Pickthall"). */
  name: z.string().min(1),
  /** BCP 47 language tag, for the lang attribute ("en"). */
  language: z.string().min(2),
  source: z.string().min(1),
  ayahs: Ayahs,
});

export const TimingSegment = z
  .object({ ayah: z.number().int().min(0), startMs: Ms, endMs: Ms })
  .refine((s) => s.endMs > s.startMs, "endMs must be greater than startMs");

export const Timings = z
  .object({ surah: SurahNumber, reciter: z.string().min(1), segments: z.array(TimingSegment).min(1) })
  .superRefine((t, ctx) => {
    for (let i = 1; i < t.segments.length; i++) {
      const prev = t.segments[i - 1]!;
      const cur = t.segments[i]!;
      if (cur.startMs < prev.endMs) {
        ctx.addIssue({ code: "custom", message: `segment ${i} overlaps or is unsorted` });
      }
    }
  });

export const Track = z.object({
  surah: SurahNumber,
  durationMs: z.number().int().positive(),
  audio: z.string().min(1),
  timings: z.string().min(1),
});

export const Programme = z.object({
  version: z.string().min(1),
  epoch: z.iso.datetime(),
  reciter: z.object({ id: z.string().min(1), name: z.string().min(1), riwayah: z.string().min(1) }),
  tracks: z.array(Track).min(1),
});

/** A station id: lowercase letters, digits and hyphens ("alafasy"). */
export const StationId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,31}$/);

/** One station: a reciter and the programme they recite around the clock. */
export const Station = z.object({
  id: StationId,
  /** Full name, shown on the station card ("Mishary Rashid Alafasy"). */
  name: z.string().min(1),
  /** Short name for tight spaces, like the dock on a phone ("Alafasy"). */
  short: z.string().min(1),
  nameArabic: z.string().min(1),
  /** Root-relative URL of the station's programme.json. */
  programme: z.string().regex(/^\/data\/[a-z0-9./-]+\.json$/),
});

/** stations.json: every station, in the order they are offered, and the one new listeners start on. */
export const Stations = z
  .object({ default: StationId, stations: z.array(Station).min(1).max(12) })
  .superRefine((s, ctx) => {
    const ids = s.stations.map((x) => x.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "station ids must be unique" });
    if (!ids.includes(s.default)) ctx.addIssue({ code: "custom", message: `default ${s.default} is not a station` });
  });

export const ClientMessage = z.discriminatedUnion("t", [
  z.object({
    t: z.literal("hello"),
    v: z.literal(1),
    anon: z.boolean(),
    programme: z.string(),
    /** Optional so older clients still connect: they count towards the first station. */
    station: StationId.optional(),
  }),
  z.object({ t: z.literal("ping"), id: z.number().int(), c: z.number() }),
  z.object({ t: z.literal("state"), playing: z.boolean() }),
  z.object({ t: z.literal("hb") }),
  z.object({ t: z.literal("stat"), rttMs: z.number(), offsetMs: z.number(), errMs: z.number() }),
]);

export const ServerMessage = z.discriminatedUnion("t", [
  z.object({ t: z.literal("welcome"), v: z.literal(1), programme: z.string(), s: z.number() }),
  z.object({ t: z.literal("pong"), id: z.number().int(), c: z.number(), s: z.number() }),
  z.object({ t: z.literal("programme"), version: z.string() }),
]);

const Cell = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  n: z.number().int().positive(),
});

/** All-time listening totals, kept by the API across restarts and deploys. */
const PresenceTotals = z.object({
  since: z.iso.datetime(),
  listeningMinutes: z.number().int().min(0),
  peakListeners: z.number().int().min(0),
  peakAt: z.iso.datetime().optional(),
  countries: z.number().int().min(0),
});

export const Presence = z.object({
  v: z.literal(1),
  generatedAt: z.iso.datetime(),
  listeners: z.number().int().min(0),
  countries: z.number().int().min(0),
  cells: z.array(Cell),
  joins: z.array(Cell),
  /** Optional so a web build can read an API that predates it. */
  totals: PresenceTotals.optional(),
  /** Listeners per station (they add up to at most `listeners`). Optional like `totals`. */
  stations: z.array(z.object({ id: StationId, listeners: z.number().int().min(0) })).optional(),
});

export type Surah = z.infer<typeof Surah>;
export type SurahText = z.infer<typeof SurahText>;
export type SurahTranslation = z.infer<typeof SurahTranslation>;
export type TimingSegment = z.infer<typeof TimingSegment>;
export type Timings = z.infer<typeof Timings>;
export type Track = z.infer<typeof Track>;
export type Programme = z.infer<typeof Programme>;
export type ClientMessage = z.infer<typeof ClientMessage>;
export type ServerMessage = z.infer<typeof ServerMessage>;
export type Presence = z.infer<typeof Presence>;
export type Station = z.infer<typeof Station>;
export type Stations = z.infer<typeof Stations>;
export type PresenceCell = z.infer<typeof Cell>;
export type PresenceTotals = z.infer<typeof PresenceTotals>;
