// The light that follows the recitation. Where it is follows from the audio's clock on every frame, so it
// never lags or jumps: it leaves a word just before the next one starts and arrives as that one is said.
import type { AyahWords } from "@tilawah/contracts";

export type WordTime = AyahWords[2][number];

/** The light is drawn this much ahead, for the frame to reach the screen. */
const LEAD_MS = 25;
/** The longest it takes to move from one word to the next; at most half of the word. */
const GLIDE_MS = 240;
/** Before the first word, the light comes up this early. */
const EARLY_MS = 120;
/** A word shorter than this still fills its line in this time. */
const FILL_MIN_MS = 80;

export interface Light {
  /** Which of the ayah's words is being recited (its place in the list, since words can repeat). */
  index: number;
  /** 0 while on the word, rising to 1 as the light arrives on the next one. */
  move: number;
  /** How much of the word has been recited, 0 to 1. */
  fill: number;
  visible: boolean;
}

/** `nextStart` is when the word after this ayah's last one starts, or null when nothing follows. */
export function lightAt(words: readonly WordTime[], positionMs: number, nextStart: number | null): Light {
  const t = positionMs + LEAD_MS;
  let index = 0;
  while (index + 1 < words.length && words[index + 1]![1] <= t) index++;
  const [, start, end] = words[index]!;
  const until = words[index + 1]?.[1] ?? nextStart;
  let move = 0;
  if (until !== null) {
    const glide = Math.max(1, Math.min(GLIDE_MS, (until - start) * 0.5));
    move = clamp((t - (until - glide)) / glide);
  }
  return {
    index,
    move,
    fill: clamp((t - start) / Math.max(FILL_MIN_MS, end - start)),
    visible: t >= words[0]![1] - EARLY_MS,
  };
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Smooth start and stop. */
export const ease = (x: number): number => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};

/**
 * The audio's position between its own coarse updates. It runs with the frame clock and leans gently towards
 * what the element reports. After a seek it holds still until the element is seen moving (Safari on iPhone
 * can hold the playhead for over a second without saying so).
 */
export class SmoothClock {
  private at = 0;
  private estimate = 0;
  private reported = 0;
  private moving = false;

  /** The element was moved to `positionMs`, or started again from there. */
  reset(positionMs: number, now: number): void {
    this.estimate = positionMs;
    this.reported = positionMs;
    this.at = now;
    this.moving = false;
  }

  read(reportedMs: number, running: boolean, rate: number, now: number): number {
    if (reportedMs !== this.reported) this.moving = true;
    this.reported = reportedMs;
    if (!running) this.moving = false;
    const guess = this.estimate + (running && this.moving ? (now - this.at) * rate : 0);
    const off = reportedMs - guess;
    this.estimate = !this.moving || Math.abs(off) > 150 ? reportedMs : guess + off * 0.12;
    this.at = now;
    return this.estimate;
  }
}
