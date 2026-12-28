// The King Fahd Complex's page fonts (one per page, tajwid colours built in) and its surah name font. They are
// loaded from Quran Foundation's documented font addresses as pages are opened, and are not part of this
// repository: their terms ask for that and for a credit, which the About sheet and the privacy page give.
import { PAGES } from "@/lib/mushaf/book";

export const FONT_ORIGIN = "https://verses.quran.foundation";
const pageFontUrl = (page: number) => `${FONT_ORIGIN}/fonts/quran/hafs/v4/colrv1/woff2/p${page}.woff2`;
const NAMES_URL = `${FONT_ORIGIN}/fonts/quran/surah-names/v1/sura_names.woff2`;

export const pageFamily = (page: number): string => `qcf-p${page}`;
export const NAMES_FAMILY = "qcf-surah-names";

/**
 * The character that is a surah's name in the names font. The font also joins the digits "001" into it, but its
 * digits are blank and it declares the joining for Latin text only, so an iPhone shows nothing for them.
 */
export const surahGlyph = (surah: number): string =>
  String.fromCodePoint(parseInt(`e${String(surah).padStart(3, "0")}`, 16));

const loading = new Map<string, Promise<void>>();

function load(family: string, url: string): Promise<void> {
  const known = loading.get(family);
  if (known) return known;
  const p = (async () => {
    const face = new FontFace(family, `url(${url}) format("woff2")`);
    await face.load();
    document.fonts.add(face);
  })();
  loading.set(family, p);
  p.catch(() => loading.delete(family)); // so that it can be tried again
  return p;
}

export const loadPageFont = (page: number): Promise<void> => load(pageFamily(page), pageFontUrl(page));
export const loadNamesFont = (): Promise<void> => load(NAMES_FAMILY, NAMES_URL);

const PALETTES_ID = "mushaf-palettes";

/** Names the fonts' own palettes: tajwid colours, and the same letters in one ink. */
export function definePalettes(): void {
  if (document.getElementById(PALETTES_ID)) return;
  const families = Array.from({ length: PAGES }, (_, i) => pageFamily(i + 1)).join(",");
  const style = document.createElement("style");
  style.id = PALETTES_ID;
  style.textContent = [
    ["--mushaf-tajwid", 0],
    ["--mushaf-plain", 3],
  ]
    .map(([name, palette]) => `@font-palette-values ${name}{font-family:${families};base-palette:${palette}}`)
    .join("");
  document.head.append(style);
}
