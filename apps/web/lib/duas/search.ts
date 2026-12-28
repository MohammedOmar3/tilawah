// Search over the duas: English, transliteration and Arabic, forgiving about spelling, accents and vowel marks.
import type { Dua } from "@tilawah/contracts/duas";
import { CATEGORY_NAMES, FEELING_NAMES } from "./collection";

const latin = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ʿʾ'’`]/g, "")
    .replace(/[^a-z0-9\u0621-\u064a]+/g, " ")
    .trim();

const arabic = (s: string): string =>
  s
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ة/g, "ه")
    .replace(/ء/g, "")
    .replace(/[^\u0621-\u064a]+/g, " ")
    .trim();

/** Uthmani spelling leaves out many alefs, so Arabic is also compared without them. */
const bones = (s: string): string => arabic(s).replace(/ا/g, "");

const list = (s: string): string[] => s.split(" ");
/** "word: other other" lines, as a map from each other word to the word. */
const synonyms = (lines: Record<string, string>): ReadonlyMap<string, string> =>
  new Map(Object.entries(lines).flatMap(([to, from]) => list(from).map((f) => [f, to] as const)));

const STOP = new Set(
  list(
    "a an and the of to for my me i im is am be in on at it dua duas duaa prayer supplication when before after with from what say need want feeling feel help how can do some about our your you please during someone",
  ),
);

/** What people type, and the word the collection uses for it. */
const SAME = synonyms({
  anxiety: "stress stressed worried worry anxious panic",
  depression: "depressed",
  sad: "unhappy",
  heartbreak: "heartbroken",
  parents: "mom mum mommy mama mother dad baba father",
  children: "kids kid",
  rizq: "wealth income salary sustenance rozi",
  money: "cash",
  nightmare: "nightmares",
  exam: "exams tests",
  study: "studying studies",
  spouse: "husband wife partner",
  marriage: "married",
  sick: "ill illness sickness",
  shifa: "healing cure recovery",
  deceased: "dead died passed",
  toilet: "bathroom washroom",
  eating: "food meal dinner",
  flight: "flying",
  plane: "airplane aeroplane",
  travel: "trip travelling traveling journey",
  fear: "scared afraid frightened",
  sin: "guilt guilty sins",
  forgive: "forgiveness",
  mosque: "masjid",
  salah: "namaz salat",
  sujud: "sujood",
  sajdah: "sajda",
  wudu: "wudhu wuzu",
  ramadan: "ramadhan",
  umrah: "umra",
  pregnancy: "pregnant",
  conceive: "conceiving",
  job: "employment",
  enemy: "enemies",
  oppression: "oppressor oppressed",
  gratitude: "thankful grateful shukr",
  paradise: "jannah heaven",
  hell: "jahannam",
  guidance: "hidayah guide",
});

/** Words for a feeling, and the feeling that duas are listed under. */
const FEELS = synonyms({
  anxious: "anxiety stress stressed worry worried panic",
  sad: "depression depressed sadness grief",
  afraid: "fear scared",
  angry: "anger",
  envious: "jealousy jealous envy",
  tempted: "temptation",
  lonely: "loneliness",
  guilty: "guilt",
  overwhelmed: "burnout",
  grateful: "gratitude thankful",
  undecided: "confused decision",
  wronged: "injustice oppression bullied bully",
  tired: "exhausted",
});

/** Arabic subjects, which the duas themselves seldom name. */
const ARABIC_SUBJECTS = synonyms({
  rizq: "رزق الرزق",
  anxiety: "قلق القلق",
  worry: "هم",
  travel: "سفر السفر",
  sleep: "نوم النوم",
  morning: "صباح الصباح",
  evening: "مسا المسا",
  istikhara: "استخاره",
  shifa: "شفا الشفا",
  sick: "مريض",
  marriage: "الزواج زواج",
  exam: "امتحان الامتحان",
  debt: "دين",
  evil: "حسد",
  parents: "الوالدين",
  deceased: "ميت الميت",
  umrah: "عمره العمره",
  hajj: "حج",
  rain: "مطر المطر",
});

/** The same word but for one letter wrong, missing, extra or swapped. */
export function near(a: string, b: string): boolean {
  if (a === b) return true;
  const d = a.length - b.length;
  if (Math.abs(d) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i);
  const y = b.slice(i);
  if (d > 0) return x.slice(1) === y;
  if (d < 0) return x === y.slice(1);
  return x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

interface Entry {
  dua: Dua;
  /** The words, and how much a match on each is worth. */
  words: ReadonlyMap<string, number>;
  fields: readonly (readonly [string, number])[];
  arabic: string;
  bones: string;
}

function entryOf(d: Dua): Entry {
  const weighted: [string, number][] = [
    [d.title, 9],
    [d.keywords, 7],
    [d.quran?.by ?? "", 6],
    [[...d.categories.map((c) => CATEGORY_NAMES[c]), ...d.feelings.map((f) => FEELING_NAMES[f])].join(" "), 4],
    [d.transliteration, 3],
    [d.meaning, 3],
    [`${d.when} ${d.reference}`, 1.5],
  ];
  const fields = weighted.map(([s, w]) => [latin(s), w] as const);
  const words = new Map<string, number>();
  for (const [s, w] of fields) for (const t of list(s)) if (t) words.set(t, Math.max(words.get(t) ?? 0, w));
  return { dua: d, words, fields, arabic: ` ${arabic(d.arabic)} `, bones: ` ${bones(d.arabic)} ` };
}

/** How well a dua matches one word that was typed. */
function scoreWord(entry: Entry, t: string, loose: boolean): number {
  const exact = entry.words.get(t);
  if (exact) return exact * 1.4;
  let best = 0;
  for (const [k, v] of entry.words) {
    if (t.length > 2 && k.startsWith(t)) best = Math.max(best, v * (k.length - t.length < 4 ? 1 : 0.6));
    else if (t.length > 4 && k.length > 4 && t.startsWith(k)) best = Math.max(best, v * 0.8);
    else if (loose && t.length > 4 && k.length > 3 && near(t, k)) best = Math.max(best, v * 0.6);
  }
  return best;
}

function scoreMeant(entry: Entry, t: string, loose: boolean): number {
  const same = SAME.get(t);
  const feeling = FEELS.get(t);
  return Math.max(
    scoreWord(entry, t, loose),
    same ? scoreWord(entry, same, false) * 0.95 : 0,
    feeling ? scoreWord(entry, feeling, false) * 0.7 : 0,
  );
}

export type DuaSearch = (query: string) => Dua[];

export function createSearch(duas: readonly Dua[]): DuaSearch {
  const entries = duas.map(entryOf);
  const byScore = (x: { score: number }, y: { score: number }) => y.score - x.score;

  const inArabic = (query: string): Dua[] => {
    const a = arabic(query);
    const b = bones(query);
    const direct = entries
      .map((e) => {
        const score = e.arabic.includes(` ${a}`) ? 3 : e.arabic.includes(a) ? 2 : b.length > 2 && e.bones.includes(b) ? 1 : 0;
        return { dua: e.dua, score };
      })
      .filter((x) => x.score > 0)
      .sort(byScore)
      .map((x) => x.dua);
    const subject = ARABIC_SUBJECTS.get(a);
    return subject ? [...new Set([...inLatin(subject), ...direct])] : direct;
  };

  const inLatin = (query: string): Dua[] => {
    const phrase = latin(query);
    const all = list(phrase).filter(Boolean);
    const meant = all.filter((t) => !STOP.has(t));
    const terms = meant.length > 0 ? meant : all;
    if (terms.length === 0) return [];
    const best = (loose: boolean) =>
      entries.map((e) => ({ dua: e.dua, score: Math.max(...terms.map((t) => scoreMeant(e, t, loose))) }));
    const match = (loose: boolean) =>
      entries
        .map((e) => {
          const scores = terms.map((t) => scoreMeant(e, t, loose)).filter((s) => s > 0);
          const missed = terms.length - scores.length;
          if (missed > (terms.length < 3 ? 0 : 1)) return { dua: e.dua, score: 0 };
          let score = scores.reduce((t, s) => t + s, 0);
          const whole = phrase.length > 3 ? e.fields.find(([f]) => f.includes(phrase)) : undefined;
          if (whole) score += whole[1] * 0.8;
          return { dua: e.dua, score: (score * scores.length) / terms.length };
        })
        .filter((x) => x.score > 1.4);

    let found = match(false);
    if (found.length === 0) found = match(true);
    if (found.length === 0 && terms.length > 1) found = best(true).filter((x) => x.score >= 4);
    found.sort(byScore);
    const top = found[0]?.score ?? 0;
    found = found.filter((x) => x.score > top * 0.22);
    // With few full matches, what matches one of the words well follows them.
    if (terms.length > 1 && found.length < 6) {
      const have = new Set(found.map((x) => x.dua));
      const more = best(false).filter((x) => x.score >= 7 && !have.has(x.dua));
      found.push(...more.sort(byScore).slice(0, 10));
    }
    return found.map((x) => x.dua);
  };

  return (query) => (/[\u0621-\u064a]/.test(query) ? inArabic(query) : inLatin(query));
}
