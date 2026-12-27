// Memorizing a passage: listen to it, recite along while its words leave the page, then recite it from memory.
import { type AyahRef, compareAyat } from "./book";

export const LISTEN = 1;
export const ALONG = 2;
export const MEMORY = 3;
export type Stage = typeof LISTEN | typeof ALONG | typeof MEMORY;

export const REPEATS = [1, 3, 5, 10] as const;

export interface Passage {
  from: AyahRef;
  to: AyahRef;
}

/** One ayah to play. Consecutive steps with the same unit and stage are recited as one. */
export interface Step extends AyahRef {
  stage: Stage;
  /** This is repeat `rep` of `of`. */
  rep: number;
  of: number;
  /** The ayat being learned together, and a key for them. */
  unit: readonly AyahRef[];
  key: string;
  /** The first ayah of its unit, so a repeat starts here. */
  fresh: boolean;
}

type AyahCount = (surah: number) => number;

export const inPassage = (p: Passage, x: AyahRef): boolean => compareAyat(x, p.from) >= 0 && compareAyat(x, p.to) <= 0;

/** Every ayah of a passage, which may run into the next surahs. */
export function ayatOf(p: Passage, ayahCount: AyahCount): AyahRef[] {
  const out: AyahRef[] = [];
  let { s, a } = p.from;
  while (compareAyat({ s, a }, p.to) <= 0 && s <= 114) {
    out.push({ s, a });
    if (++a > ayahCount(s)) {
      s++;
      a = 1;
    }
  }
  return out;
}

/** A passage as long as this one, right after it in the same surah; null at the surah's end. */
export function passageAfter(p: Passage, ayahCount: AyahCount): Passage | null {
  const last = ayahCount(p.to.s);
  if (p.to.a >= last) return null;
  const length = ayatOf(p, ayahCount).length;
  return { from: { s: p.to.s, a: p.to.a + 1 }, to: { s: p.to.s, a: Math.min(last, p.to.a + length) } };
}

/**
 * The steps of a session. One ayah at a time, each ayah goes through every stage and is then joined, from
 * memory, to those before it; otherwise the whole passage goes through the stages together.
 */
export function planSession(ayat: readonly AyahRef[], times: number, oneByOne: boolean): Step[] {
  const steps: Step[] = [];
  const add = (from: number, to: number, stage: Stage, of: number) => {
    const unit = ayat.slice(from, to + 1);
    for (let rep = 1; rep <= of; rep++) {
      unit.forEach((x, i) => steps.push({ ...x, stage, rep, of, unit, key: `${from}-${to}`, fresh: i === 0 }));
    }
  };
  const learn = (from: number, to: number) => {
    add(from, to, LISTEN, times);
    add(from, to, ALONG, times);
    add(from, to, MEMORY, 1);
  };
  if (!oneByOne || ayat.length === 1) learn(0, ayat.length - 1);
  else {
    ayat.forEach((_, i) => {
      learn(i, i);
      if (i) add(0, i, MEMORY, 1);
    });
  }
  return steps;
}

const together = (x: Step | undefined, y: Step | undefined) =>
  x !== undefined && y !== undefined && x.key === y.key && x.stage === y.stage;

/** Where "Skip" or "Again" goes: a whole stage at a time, not a single repeat. `steps.length` means the end. */
export function skipTo(steps: readonly Step[], at: number, direction: 1 | -1): number {
  let i = at;
  if (direction > 0) {
    while (together(steps[i], steps[at])) i++;
    return i;
  }
  while (together(steps[i - 1], steps[at])) i--;
  if (i === at && i > 0) {
    i--;
    while (together(steps[i - 1], steps[i])) i--;
  }
  return i;
}

/** Where the recitation from memory that ends at `at` began. */
export function memoryStart(steps: readonly Step[], at: number): number {
  let i = at;
  while (!steps[i]!.fresh && together(steps[i - 1], steps[at])) i--;
  return i;
}

/** Whether a recitation from memory ends with this step. */
export function endsMemory(steps: readonly Step[], at: number): boolean {
  const next = steps[at + 1];
  return steps[at]!.stage === MEMORY && (!next || next.fresh || next.stage !== MEMORY);
}

/** While reciting along, whether a word has left the page: more of them do with every repeat. */
export const hasLeft = (step: Step, ayah: number, word: number): boolean =>
  step.stage === ALONG && step.of > 1 && (word * 7 + ayah * 3) % step.of < step.rep - 1;
