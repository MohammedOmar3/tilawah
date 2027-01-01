// How the duas are arranged: by the moment of the day, by feeling, by prophet, in the order of an act of
// worship, and by category.
import type { Dua, DuaCategory, DuaFeeling } from "@tilawah/contracts/duas";

export const CATEGORY_GROUPS: readonly { name: string; categories: readonly (readonly [DuaCategory, string])[] }[] = [
  {
    name: "Your day",
    categories: [
      ["morning", "Morning and evening"],
      ["sleep", "Sleeping and waking"],
      ["home", "Home and clothing"],
      ["wudu", "Wudu"],
      ["food", "Food and drink"],
      ["weather", "Weather and nature"],
    ],
  },
  {
    name: "Worship",
    categories: [
      ["masjid", "Adhan and mosque"],
      ["prayer", "In the prayer"],
      ["afterprayer", "After the prayer"],
      ["fasting", "Fasting and Ramadan"],
      ["hajj", "Hajj and Umrah"],
      ["salawat", "Blessings on the Prophet ﷺ"],
    ],
  },
  {
    name: "Your life",
    categories: [
      ["family", "Parents and family"],
      ["marriage", "Marriage"],
      ["children", "Children"],
      ["provision", "Provision, work and debt"],
      ["knowledge", "Study and exams"],
      ["travel", "Travel"],
      ["health", "Illness and healing"],
      ["death", "Death and funerals"],
      ["social", "People and manners"],
    ],
  },
  {
    name: "Your heart",
    categories: [
      ["hardship", "Worry and hardship"],
      ["forgive", "Forgiveness"],
      ["protect", "Protection"],
      ["guide", "Guidance and faith"],
      ["praise", "Gratitude and praise"],
      ["paradise", "Paradise and the hereafter"],
    ],
  },
];

export const CATEGORY_NAMES = Object.fromEntries(CATEGORY_GROUPS.flatMap((g) => g.categories)) as Record<
  DuaCategory,
  string
>;

export const FEELING_NAMES: Readonly<Record<DuaFeeling, string>> = {
  anx: "anxious",
  gra: "grateful",
  sad: "sad",
  ovr: "overwhelmed",
  gui: "guilty",
  afr: "afraid",
  far: "far from Allah",
  hrt: "wronged",
  und: "undecided",
  lon: "lonely",
  sic: "unwell",
  ang: "angry",
  tir: "tired",
  tem: "tempted",
  env: "envious",
};

/** Lists of dua ids; "id:1" says it once, where it is otherwise repeated. */
const QULS = "kursi ikhlas falaq nas";
const twiceDaily = (own: string) =>
  `${QULS} ${own} sayyid-istighfar health-body wellbeing knower-unseen nothing-harms living-sustainer pleased`;

export interface Moment {
  id: string;
  name: string;
  /** The hour it begins. */
  from: number;
  note: string;
  duas: string;
}

export const DAY: readonly Moment[] = [
  {
    id: "waking-up",
    name: "Waking up",
    from: 4,
    note: "Praise for being given another day.",
    duas: "waking waking-body toilet-enter toilet-leave clothes",
  },
  {
    id: "morning",
    name: "Morning",
    from: 6.5,
    note: "From Fajr, to guard and open the day.",
    duas: `${twiceDaily("morning-dominion morning-by-you")} fitrah-morning four-words knowledge-provision-deeds subhanallah-100 tahlil-100 istighfar-100`,
  },
  {
    id: "going-out",
    name: "Going out",
    from: 8.5,
    note: "At the door and on the road.",
    duas: "leaving-home leaving-home-refuge travel-ride",
  },
  {
    id: "eating",
    name: "Eating",
    from: 12,
    note: "Before, after, and for whoever fed you.",
    duas: "eat-before eat-forgot eat-after eat-after-praise host",
  },
  {
    id: "after-prayer",
    name: "After prayer",
    from: 14,
    note: "Once you have said the salam.",
    duas: "after-istighfar help-remember after-none-withhold after-sincere tasbih-33-subhan tasbih-33-hamd tasbih-33-akbar tasbih-close kursi ikhlas:1 falaq:1 nas:1",
  },
  {
    id: "evening",
    name: "Evening",
    from: 16.5,
    note: "From Asr, until the night settles.",
    duas: `${twiceDaily("evening-dominion evening-by-you")} perfect-words subhanallah-100`,
  },
  {
    id: "coming-home",
    name: "Coming home",
    from: 18.5,
    note: "With His name and with salam.",
    duas: "home-enter greeting",
  },
  {
    id: "before-sleep",
    name: "Before sleep",
    from: 21,
    note: "The last words of the day.",
    duas: `baqarah-end ${QULS} sleep-side sleep-name sleep-soul sleep-praise sleep-debt tasbih-33-subhan tasbih-33-hamd sleep-34 sleep-surrender`,
  },
];

export interface Path {
  id: string;
  name: string;
  note: string;
  duas: string;
}

export const PATHS: readonly Path[] = [
  {
    id: "the-prayer",
    name: "The prayer",
    note: "From the opening takbir to the salam",
    duas: "opening-distance opening-glory fatihah ruku-glory ruku-forgive ruku-holy rising rising-full sujud-glory sujud-all-sins sujud-refuge between-sujud between-sujud-full tashahhud salawat-ibrahim four-refuges abu-bakr help-remember",
  },
  {
    id: "umrah",
    name: "Umrah",
    note: "From ihram to the last lap of sai",
    duas: "talbiyah mosque-enter black-stone yemeni-corner safa-ayah safa mosque-leave",
  },
  {
    id: "ruqyah",
    name: "Ruqyah",
    note: "Recitation for healing and protection",
    duas: "fatihah kursi ikhlas falaq nas healing-lord jibril-ruqyah heal-seven pain-1 pain-2 child-protect devils-plots",
  },
  {
    id: "journey",
    name: "A journey",
    note: "From your door until you are back",
    duas: "leaving-home travel-farewell-stay travel-ride travel-full travel-forgive climbing descending perfect-words travel-town travel-return",
  },
];

export const PROPHETS: readonly { name: string; arabic: string }[] = [
  { name: "Adam", arabic: "آدم" },
  { name: "Nuh", arabic: "نوح" },
  { name: "Ibrahim", arabic: "إبراهيم" },
  { name: "Lut", arabic: "لوط" },
  { name: "Yaqub", arabic: "يعقوب" },
  { name: "Yusuf", arabic: "يوسف" },
  { name: "Shuayb", arabic: "شعيب" },
  { name: "Ayyub", arabic: "أيوب" },
  { name: "Musa", arabic: "موسى" },
  { name: "Sulayman", arabic: "سليمان" },
  { name: "Yunus", arabic: "يونس" },
  { name: "Zakariyya", arabic: "زكريا" },
  { name: "Isa", arabic: "عيسى" },
  { name: "Muhammad", arabic: "محمد" },
];
const THE_PROPHET = "Muhammad";

export const POPULAR = ["Anxiety", "Exams", "Provision", "Parents", "Marriage", "Evil eye", "Istikhara", "Healing", "Debt"];

/** A list of duas with its own place in the address. */
export interface DuaSet {
  id: string;
  name: string;
  note: string;
  duas: readonly Dua[];
  /** Meant to be said in this order. */
  guided: boolean;
}

export interface Collection {
  duas: readonly Dua[];
  byId: ReadonlyMap<string, Dua>;
  sets: ReadonlyMap<string, DuaSet>;
}

export const feelingId = (f: DuaFeeling): string => `feeling-${FEELING_NAMES[f].toLowerCase().replace(/ /g, "-")}`;
export const prophetId = (name: string): string => `prophet-${name.toLowerCase()}`;
export const categoryId = (c: DuaCategory): string => `about-${c}`;

function isBy(d: Dua, prophet: string): boolean {
  if (prophet === THE_PROPHET) return d.quran?.by === "The Prophet ﷺ";
  return d.quran?.prophet === true && new RegExp(`\\b${prophet}\\b`).test(d.quran.by ?? "");
}

export function arrange(duas: readonly Dua[]): Collection {
  const byId = new Map(duas.map((d) => [d.id, d]));
  const sets = new Map<string, DuaSet>();
  const add = (id: string, name: string, note: string, list: readonly Dua[], guided = false) =>
    sets.set(id, { id, name, note, duas: list, guided });
  const named = (ids: string) =>
    ids.split(" ").map((x) => {
      const [id, times] = x.split(":") as [string, string?];
      const dua = byId.get(id);
      if (!dua) throw new Error(`no dua is called ${id}`);
      return times ? { ...dua, times: Number(times) } : dua;
    });
  for (const m of DAY) add(m.id, m.name, m.note, named(m.duas), true);
  for (const p of PATHS) add(p.id, p.name, `${p.note}.`, named(p.duas), true);
  for (const [c, name] of CATEGORY_GROUPS.flatMap((g) => g.categories)) {
    add(categoryId(c), name, "", duas.filter((d) => d.categories.includes(c)));
  }
  for (const [f, name] of Object.entries(FEELING_NAMES) as [DuaFeeling, string][]) {
    add(feelingId(f), `When you feel ${name}`, "", duas.filter((d) => d.feelings.includes(f)));
  }
  for (const { name } of PROPHETS) {
    add(prophetId(name), name === THE_PROPHET ? `${name} ﷺ` : name, "Duas from the Quran.", duas.filter((d) => isBy(d, name)));
  }
  return { duas, byId, sets };
}

/** Which moment of the day it is; the night belongs to "Before sleep" until it is time to wake. */
export function momentAt(date: Date): number {
  const hour = date.getHours() + date.getMinutes() / 60;
  const i = DAY.findLastIndex((m) => hour >= m.from);
  return i < 0 ? DAY.length - 1 : i;
}

export const countOf = (n: number): string => (n === 1 ? "1 dua" : `${n} duas`);
