"use client";

import { useSyncExternalStore } from "react";

/** The mushaf's place in the address: "#page-562" opens that page, "#quran" the last one read. */
export function mushafHash(hash: string): { page: number | null } | null {
  if (hash === "#quran") return { page: null };
  const m = /^#page-(\d{1,3})$/.exec(hash);
  if (!m) return null;
  const page = Number(m[1]);
  return { page: page >= 1 && page <= 604 ? page : null };
}

/**
 * The place in the duas: "#duas" is the front page, "#duas/morning" a list, and "#dua/kursi" one dua, open to be read.
 */
export function duasHash(hash: string): { set: string | null; dua: string | null } | null {
  if (hash === "#duas") return { set: null, dua: null };
  const m = /^#(duas?)\/([a-z0-9-]+)$/.exec(hash);
  if (!m) return null;
  return m[1] === "dua" ? { set: null, dua: m[2]! } : { set: m[2]!, dua: null };
}

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener("hashchange", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("hashchange", onChange);
  };
}

/** The address's #hash; empty while prerendering. */
export function useHash(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
}

/** Changes the #hash; `push` adds a step that the back button undoes. */
export function setHash(hash: string, push = false): void {
  if (window.location.hash === hash) return;
  const url = `${window.location.pathname}${window.location.search}${hash}`;
  if (push) window.history.pushState(window.history.state, "", url);
  else window.history.replaceState(window.history.state, "", url);
  for (const l of [...listeners]) l();
}
