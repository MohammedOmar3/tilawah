import { type Dua, Duas } from "@tilawah/contracts/duas";
import { fetchJson } from "../data/loaders";

export const DUAS_URL = "/data/duas.json";

let loading: Promise<Dua[]> | null = null;

/** Loads the duas, once. After a failure, the next call tries again. */
export function loadDuas(fetchFn: (url: string) => Promise<Response> = (url) => globalThis.fetch(url)): Promise<Dua[]> {
  loading ??= fetchJson(fetchFn, DUAS_URL, Duas).catch((err: unknown) => {
    loading = null;
    throw err;
  });
  return loading;
}
