// Finding a place in the mushaf: a surah's name in Arabic, English or any common spelling, "67:5", "juz 30" or "page 582".
import type { Surah } from "@tilawah/contracts";
import { PAGES } from "./book";

export type Place =
  | { kind: "surah"; surah: number }
  | { kind: "ayah"; surah: number; ayah: number }
  | { kind: "juz"; juz: number }
  | { kind: "page"; page: number };

const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff:]+/g, "");

/** Spellings differ (Al-Mulk, mulk, Yaseen, Ya-Sin), so names match with doubled letters folded. */
const fold = (t: string) =>
  plain(t)
    .replace(/aa/g, "a")
    .replace(/ee|ii/g, "i")
    .replace(/oo|uu|ou/g, "u")
    .replace(/(.)\1/g, "$1")
    .replace(/ah$/, "a");

const surah = (n: number): Place => ({ kind: "surah", surah: n });
const KURSI: Place = { kind: "ayah", surah: 2, ayah: 255 };
const AMMA: Place = { kind: "juz", juz: 30 };
const ALIASES: Readonly<Record<string, Place>> = {
  aleimran: surah(3),
  aliimran: surah(3),
  alimran: surah(3),
  yasin: surah(36),
  yasen: surah(36),
  yasn: surah(36),
  dahr: surah(76),
  insan: surah(76),
  tabarak: surah(67),
  bani: surah(17),
  tawbah: surah(9),
  ikhlas: surah(112),
  qulhuallah: surah(112),
  kursi: KURSI,
  ayatulkursi: KURSI,
  ayatalkursi: KURSI,
  amma: AMMA,
  juzamma: AMMA,
};

/** Returns the places a query means, best first, or null for an empty query. */
export function createSearch(surahs: readonly Surah[]): (query: string) => Place[] | null {
  const names = surahs.map((x) => ({
    n: x.number,
    latin: [fold(x.nameTransliterated), fold(x.nameTransliterated.replace(/^[A-Za-z]+-/, ""))],
    english: plain(x.nameEnglish),
    arabic: plain(x.nameArabic),
    bare: plain(x.nameArabic).replace(/^ال/, ""),
  }));
  const byName = (folded: string, raw: string): number[] =>
    names
      .map((k) => {
        const score =
          k.latin.includes(folded) || k.arabic === raw
            ? 0
            : k.latin.some((x) => x.startsWith(folded)) || k.bare.startsWith(raw)
              ? 1
              : k.latin.some((x) => x.includes(folded)) || k.english.includes(raw) || k.arabic.includes(raw)
                ? 2
                : 9;
        return { n: k.n, score };
      })
      .filter((x) => x.score < 9)
      .sort((x, y) => x.score - y.score || x.n - y.n)
      .map((x) => x.n);
  const ayah = (s: number, a: number): Place[] =>
    a >= 1 && a <= (surahs[s - 1]?.ayahCount ?? 0) ? [{ kind: "ayah", surah: s, ayah: a }] : [];
  const juz = (n: number): Place[] => (n >= 1 && n <= 30 ? [{ kind: "juz", juz: n }] : []);
  const page = (n: number): Place[] => (n >= 1 && n <= PAGES ? [{ kind: "page", page: n }] : []);

  return (query) => {
    const raw = plain(query);
    if (!raw) return null;
    const text = query.trim();
    const alias = ALIASES[raw] ?? ALIASES[fold(query)];
    if (alias && alias.kind !== "surah") return [alias];
    let m = /^(\d{1,3})\s*[:\s.]\s*(\d{1,3})$/.exec(text);
    if (m) return ayah(Number(m[1]), Number(m[2]));
    if ((m = /^(?:juz|para)(\d{1,2})$/.exec(raw))) return juz(Number(m[1]));
    if ((m = /^p(?:age)?(\d{1,3})$/.exec(raw))) return page(Number(m[1]));
    if (/^\d+$/.test(raw)) {
      const n = Number(raw);
      return [...(n >= 1 && n <= 114 ? [surah(n)] : []), ...juz(n), ...page(n)];
    }
    if ((m = /^(.+?)[\s:]+(\d{1,3})$/.exec(text))) {
      const s = byName(fold(m[1]!), plain(m[1]!))[0];
      if (s) return ayah(s, Number(m[2]));
    }
    const found = byName(fold(query), raw);
    if (alias?.kind === "surah" && !found.includes(alias.surah)) found.unshift(alias.surah);
    return found.map(surah);
  };
}
