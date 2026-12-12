"use client";

import { useEffect, useRef, type RefObject } from "react";

/** How far a finger must travel before the gesture picks an axis. */
export const SWIPE_SLOP_PX = 8;
/** How far a horizontal drag must go to switch station. */
export const SWIPE_COMMIT_PX = 70;

/** Which way a drag is going once it has moved past the slop, or null before that. */
export function swipeAxis(dx: number, dy: number): "x" | "y" | null {
  if (Math.hypot(dx, dy) < SWIPE_SLOP_PX) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
}

/** Released after dragging dx: switch to the next (-1 → previous, 1 → next) station, or stay (0). */
export function swipeStep(dx: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_COMMIT_PX) return 0;
  return dx < 0 ? 1 : -1;
}

export interface SwipeHandlers {
  enabled: boolean;
  onMove(dx: number): void;
  onEnd(dx: number): void;
  onCancel(): void;
}

/**
 * Horizontal swipes on an element, by touch, pen or mouse. Vertical drags and
 * presses on buttons are left alone, so scrolling and the controls still work.
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, handlers: SwipeHandlers): void {
  const h = useRef(handlers);
  useEffect(() => {
    h.current = handlers;
  });
  const enabled = handlers.enabled;
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let drag: {
      id: number;
      x: number;
      y: number;
      dx: number;
      axis: "x" | "y" | null;
    } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest("button, a, input")) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, axis: null };
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (drag.axis === null) {
        drag.axis = swipeAxis(dx, e.clientY - drag.y);
        if (drag.axis === "y") {
          drag = null;
          return;
        }
        if (drag.axis === "x") el.setPointerCapture?.(e.pointerId);
      }
      if (drag.axis === "x") {
        drag.dx = dx;
        h.current.onMove(dx);
      }
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { axis, dx } = drag;
      drag = null;
      if (axis === "x") h.current.onEnd(dx);
    };
    const cancel = () => {
      if (drag?.axis === "x") h.current.onCancel();
      drag = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
    };
  }, [ref, enabled]);
}
