import type { TimerId } from "./sync/runtime";

export interface Fadable {
  volume: number;
}

export interface FadeTimers {
  setInterval(fn: () => void, ms: number): TimerId;
  clearInterval(id: TimerId): void;
}

export interface Fade {
  /** Resolves when the fade ends or is cancelled. */
  done: Promise<void>;
  /** Stops where it is. */
  cancel(): void;
}

export const FADE_STEP_MS = 50;

/**
 * Moves the elements' volume to `to` over `ms`, in small linear steps. iOS Safari
 * ignores `volume` (the hardware buttons own it), so there it changes nothing and
 * the switch is a cut.
 */
export function fadeVolume(elements: readonly Fadable[], to: number, ms: number, timers: FadeTimers): Fade {
  const from = elements.map((el) => el.volume);
  const steps = Math.max(1, Math.round(ms / FADE_STEP_MS));
  let step = 0;
  let id: TimerId | null = null;
  let finish = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const stop = () => {
    if (id !== null) timers.clearInterval(id);
    id = null;
    finish();
  };
  const apply = () => {
    step++;
    const k = Math.min(1, step / steps);
    elements.forEach((el, i) => {
      el.volume = Math.min(1, Math.max(0, from[i]! + (to - from[i]!) * k));
    });
    if (k >= 1) stop();
  };
  id = timers.setInterval(apply, ms / steps);
  return { done, cancel: stop };
}
