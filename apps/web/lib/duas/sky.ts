// The drawing behind the moments of the day: their arc, the edge of the earth, stars, and the lights of towns.
import { DAY } from "./collection";

export interface Dot {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

export interface Sky {
  width: number;
  height: number;
  /** The earth is a circle far larger than the page; only its top is seen. */
  earth: { x: number; y: number; r: number };
  haloDepth: number;
  /** The edge of the earth, from side to side, as an SVG path. */
  edge: string;
  /** The way of the sun, as an SVG path. */
  path: string;
  stars: Dot[];
  towns: Dot[];
}

const SMALL = 640;
const HALO_DEPTH = 120;
const PATH_STEPS = 60;
const round = (n: number) => Math.round(n * 100) / 100;

/** A point on the arc; `t` runs from 0, waking, to 1, sleep. */
function arcPoint(t: number, width: number, height: number): { x: number; y: number } {
  const small = width < SMALL;
  const margin = small ? 30 : Math.max(70, width * 0.075);
  const top = small ? 74 : 92;
  const foot = height * (small ? 0.56 : 0.6);
  return { x: round(margin + (width - 2 * margin) * t), y: round(top + (foot - top) * (2 * t - 1) ** 2) };
}

export const momentPoint = (i: number, width: number, height: number) => arcPoint(i / (DAY.length - 1), width, height);

/** The same "random" numbers every time, so the sky doesn't change when the page is resized a little. */
function sequence(): () => number {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function drawSky(width: number, height: number): Sky {
  const next = sequence();
  const horizon = height * 0.85;
  const r = Math.max(900, (width * width) / (8 * height * 0.13));
  const earth = { x: width / 2, y: horizon + r, r };
  const edgeAt = (x: number) => earth.y - Math.sqrt(r * r - (x - earth.x) ** 2);
  const side = round(edgeAt(0));

  const stars = Array.from({ length: Math.round(width / 9) }, () => ({
    x: round(next() * width),
    y: round(next() * horizon),
    r: round(next() * 1.1 + 0.3),
    alpha: round(next() * 0.6 + 0.2),
  }));
  const towns = Array.from({ length: Math.round(width / 5) }, () => {
    const x = next() * width;
    const y = edgeAt(x) + 7 + next() ** 1.5 * (height - horizon);
    // Towns gather on land, with dark seas between.
    const land = Math.sin((x / width) * 9) + Math.sin((x / width) * 23 + 1) * 0.6 > -0.15;
    const dot = { x: round(x), y: round(y), r: round(next() * 1.1 + 0.5), alpha: round(next() * 0.6 + 0.25) };
    return land && y < height ? dot : null;
  }).filter((d) => d !== null);

  const path = Array.from({ length: PATH_STEPS + 1 }, (_, i) => {
    const { x, y } = arcPoint(i / PATH_STEPS, width, height);
    return `${i ? "L" : "M"}${x} ${y}`;
  }).join("");
  return {
    width,
    height,
    earth,
    haloDepth: HALO_DEPTH,
    edge: `M0 ${side}A${r} ${r} 0 0 1 ${width} ${side}`,
    path,
    stars,
    towns,
  };
}
