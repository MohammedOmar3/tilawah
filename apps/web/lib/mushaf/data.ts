import { MushafLayout, WordTimings } from "@tilawah/contracts/mushaf";
import type { z } from "zod";
import { fetchJson } from "../data/loaders";

type Fetch = (url: string) => Promise<Response>;

export const MUSHAF_LAYOUT_URL = "/data/mushaf/layout.json";

export function wordTimingsUrl(reciterId: string, surah: number): string {
  return `/data/words/${reciterId}/${String(surah).padStart(3, "0")}.json`;
}

/** Loads the mushaf's static files, each of them once. A failed one is fetched again the next time. */
export function createMushafLoaders(fetchFn: Fetch = (url) => globalThis.fetch(url)) {
  const cache = new Map<string, Promise<unknown>>();
  const load = <T extends z.ZodType>(url: string, schema: T): Promise<z.infer<T>> => {
    const known = cache.get(url);
    if (known) return known as Promise<z.infer<T>>;
    const p = fetchJson(fetchFn, url, schema);
    cache.set(url, p);
    p.catch(() => cache.delete(url));
    return p;
  };
  return {
    loadMushafLayout: () => load(MUSHAF_LAYOUT_URL, MushafLayout),
    loadWordTimings: (reciterId: string, surah: number) => load(wordTimingsUrl(reciterId, surah), WordTimings),
  };
}

export const { loadMushafLayout, loadWordTimings } = createMushafLoaders();
