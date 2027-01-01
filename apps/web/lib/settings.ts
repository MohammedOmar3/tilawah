import { z } from "zod";
import { create } from "zustand";

/** Night is dark, Fajr is light, Auto follows the device. */
export type ThemeMode = "night" | "fajr" | "auto";

export const TEXT_SCALE_MIN = 0.8;
export const TEXT_SCALE_MAX = 1.4;
export const TEXT_SCALE_STEP = 0.1;

export const SETTINGS_KEY = "tilawah.settings";

/** What the mushaf remembers on this device. */
export interface MushafSettings {
  /** The page last opened. */
  page: number;
  /** The station whose reciter plays; empty = the default. */
  reciter: string;
  /** Tajwid rules in colour. */
  tajwid: boolean;
  /** A larger page that scrolls. */
  large: boolean;
  /** Memorizing: times to repeat each step, and whether to take one ayah at a time. */
  times: number;
  oneByOne: boolean;
  /** Ayat recited from memory, as "surah:ayah". */
  learned: string[];
  /** Words that had to be uncovered, as "surah:ayah:word", until they are recited without help. */
  watch: string[];
}

/** What the duas remember on this device. */
export interface DuaSettings {
  /** Saved duas, the newest first. */
  saved: string[];
  transliteration: boolean;
  meaning: boolean;
  /** Multiplies the size of the Arabic. */
  scale: number;
}

export interface Settings {
  theme: ThemeMode;
  /** Multiplies the ayah and translation size. */
  textScale: number;
  /** Show the translation when one is configured. */
  translation: boolean;
  /** Announce each new ayah to screen readers (spec §5.5). */
  announce: boolean;
  /** The station last chosen on this device; empty = the default. */
  station: string;
  /** The "swipe to change reciter" hint has been shown. */
  swipeHintSeen: boolean;
  mushaf: MushafSettings;
  duas: DuaSettings;
}

export const defaultMushaf: MushafSettings = {
  page: 1,
  reciter: "",
  tajwid: true,
  large: false,
  times: 3,
  oneByOne: true,
  learned: [],
  watch: [],
};

export const defaultDuas: DuaSettings = { saved: [], transliteration: true, meaning: true, scale: 1 };
export const DUA_SCALE_MIN = 0.7;
export const DUA_SCALE_MAX = 1.6;

export const defaultSettings: Settings = {
  theme: "auto",
  textScale: 1,
  translation: true,
  announce: false,
  station: "",
  swipeHintSeen: false,
  mushaf: defaultMushaf,
  duas: defaultDuas,
};

const StoredMushaf = z.object({
  page: z.number().int().min(1).max(604).catch(defaultMushaf.page),
  reciter: z.string().max(32).catch(defaultMushaf.reciter),
  tajwid: z.boolean().catch(defaultMushaf.tajwid),
  large: z.boolean().catch(defaultMushaf.large),
  times: z.number().int().min(1).max(10).catch(defaultMushaf.times),
  oneByOne: z.boolean().catch(defaultMushaf.oneByOne),
  learned: z.array(z.string().regex(/^\d+:\d+$/)).catch([]),
  watch: z.array(z.string().regex(/^\d+:\d+:\d+$/)).catch([]),
});

const StoredDuas = z.object({
  saved: z.array(z.string().max(64)).catch([]),
  transliteration: z.boolean().catch(defaultDuas.transliteration),
  meaning: z.boolean().catch(defaultDuas.meaning),
  scale: z.number().min(DUA_SCALE_MIN).max(DUA_SCALE_MAX).catch(defaultDuas.scale),
});

// Each field falls back on its own, so one bad value never resets the rest.
const Stored = z.object({
  theme: z.enum(["night", "fajr", "auto"]).catch(defaultSettings.theme),
  textScale: z.number().catch(defaultSettings.textScale),
  translation: z.boolean().catch(defaultSettings.translation),
  announce: z.boolean().catch(defaultSettings.announce),
  station: z.string().max(32).catch(defaultSettings.station),
  swipeHintSeen: z.boolean().catch(defaultSettings.swipeHintSeen),
  // Optional: settings saved before the mushaf existed have none.
  mushaf: z
    .unknown()
    .optional()
    .transform((m) => StoredMushaf.parse(typeof m === "object" && m !== null && !Array.isArray(m) ? m : {})),
  duas: z
    .unknown()
    .optional()
    .transform((d) => StoredDuas.parse(typeof d === "object" && d !== null && !Array.isArray(d) ? d : {})),
});

export function clampTextScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  const stepped = Math.round(scale / TEXT_SCALE_STEP) * TEXT_SCALE_STEP;
  return Math.round(Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, stepped)) * 100) / 100;
}

/** Settings saved on this device, or the defaults. Never throws. */
export function readSettings(storage: Pick<Storage, "getItem"> | null): Settings {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? "{}");
    const s = Stored.parse(typeof raw === "object" && raw !== null ? raw : {});
    return { ...s, textScale: clampTextScale(s.textScale) };
  } catch {
    return { ...defaultSettings };
  }
}

export function writeSettings(storage: Pick<Storage, "setItem"> | null, settings: Settings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* private mode: the settings last for this visit only */
  }
}

/** Whether the page shows the dark theme, given the mode and the device preference. */
export function isDark(theme: ThemeMode, prefersDark: boolean): boolean {
  return theme === "night" || (theme === "auto" && prefersDark);
}

export interface SettingsStore extends Settings {
  /** False until the saved settings have been read in the browser. */
  loaded: boolean;
  load(storage: Pick<Storage, "getItem"> | null): void;
  update(patch: Partial<Settings>, storage?: Pick<Storage, "setItem"> | null): void;
}

export function createSettingsStore() {
  return create<SettingsStore>()((set, get) => ({
    ...defaultSettings,
    loaded: false,
    load: (storage) => set({ ...readSettings(storage), loaded: true }),
    update: (patch, storage = null) => {
      const next: Settings = { ...pick(get()), ...patch };
      next.textScale = clampTextScale(next.textScale);
      set(next);
      writeSettings(storage, next);
    },
  }));
}

function pick(s: Settings): Settings {
  return {
    theme: s.theme,
    textScale: s.textScale,
    translation: s.translation,
    announce: s.announce,
    station: s.station,
    swipeHintSeen: s.swipeHintSeen,
    mushaf: s.mushaf,
    duas: s.duas,
  };
}

export type SettingsStoreApi = ReturnType<typeof createSettingsStore>;

/** The store the UI reads. */
export const useSettingsStore = createSettingsStore();

/** localStorage, or null where it is blocked. */
export function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
