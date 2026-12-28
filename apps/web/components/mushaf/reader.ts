// The mushaf itself: draws the pages, plays the recitation, and moves the light along the words. It works on
// the DOM directly, since the light moves on every frame; React draws the controls around it from `state`.
import type { AyahWords, WordTimings } from "@tilawah/contracts";
import { SILENT_WAV } from "@/lib/audio-unlock";
import type { MushafSettings } from "@/lib/settings";
import {
  type AyahRef,
  type Book,
  PAGES,
  type PageLine,
  arabicNumber,
  compareAyat,
  firstWord,
  juzOfPage,
} from "@/lib/mushaf/book";
import { SmoothClock, ease, lightAt } from "@/lib/mushaf/light";
import {
  ALONG,
  MEMORY,
  type Passage,
  type Step,
  ayatOf,
  endsMemory,
  hasLeft,
  inPassage,
  memoryStart,
  passageAfter,
  planSession,
  skipTo,
} from "@/lib/mushaf/session";
import { NAMES_FAMILY, definePalettes, loadNamesFont, loadPageFont, pageFamily, surahGlyph } from "./fonts";
import { CARTOUCHE, frameImage } from "./ornaments";

export interface SurahName {
  nameArabic: string;
  nameTransliterated: string;
}

export interface Reciter {
  id: string;
  name: string;
  short: string;
  nameArabic: string;
  /** The recording of a surah, or null when this reciter has none. */
  audio(surah: number): string | null;
}

export type Mode = "read" | "pick" | "session" | "done";

export interface ReaderState {
  status: "loading" | "ready" | "failed";
  /** The page in hand, and all the pages shown (two when the book lies open). */
  page: number;
  shown: readonly number[];
  mode: Mode;
  /** The ayah being recited, or the one Play starts from. */
  current: AyahRef | null;
  /** Something is playing or waiting to go on. */
  active: boolean;
  playing: boolean;
  /** From memory: waiting for the listener to recite, or to say how it went. */
  hold: "" | "recite" | "judge";
  step: Step | null;
  passage: Passage | null;
  /** Words covered, to be uncovered with a tap. */
  cover: boolean;
}

export interface ReaderOptions {
  /** The scrolling area, and the book inside it. */
  desk: HTMLElement;
  bookEl: HTMLElement;
  book: Book;
  surahs: readonly SurahName[];
  reciter: Reciter;
  settings: MushafSettings;
  save(patch: Partial<MushafSettings>): void;
  loadWords(reciterId: string, surah: number): Promise<WordTimings>;
  onChange(state: ReaderState): void;
  /** A short message to the listener. */
  say(message: string): void;
  /** Called when this recitation starts, so that any other can stop. */
  onPlay(): void;
}

interface Box {
  leaf: HTMLElement;
  word: HTMLElement;
  left: number;
  right: number;
  top: number;
  height: number;
}

interface Ink {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** How often the end of an ayah is looked for, and how far before it the next one may start. */
const TICK_MS = 30;
const END_SLACK_MS = 15;
/** The page turns this long before the first word on the next one. */
const TURN_EARLY_MS = 200;
const RESIZE_MS = 120;
/** Before the first page is measured: how wide a full line is, in em. */
const LINE_EM = 16.3;

const px = (n: number) => `${n}px`;
const wide = () => window.innerWidth >= 700;
const shallow = () => window.innerHeight < 520;

export class MushafReader {
  state: ReaderState;
  private readonly o: ReaderOptions;
  private settings: MushafSettings;
  private reciter: Reciter;
  private readonly audio = new Audio();
  private unlocked = false;
  /** The lock screen shows this recitation, not another one. */
  private titled = false;
  /** Which recording the audio element holds. */
  private source = "";
  private queue: Step[] = [];
  private at = 0;
  private token = 0;
  private turnToken = 0;
  /** Between steps: the sound is being fetched or moved. */
  private waiting = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private resizeTimer: ReturnType<typeof setTimeout> | undefined;
  private frame = 0;
  private litWord = -1;
  private readonly clock = new SmoothClock();
  private readonly boxes = new Map<string, Box | null>();
  private readonly rows = new Map<Element, { top: number; bottom: number }>();
  private readonly words = new Map<string, WordTimings>();
  private readonly ink = document.createElement("canvas").getContext("2d");
  private frameArt = "none";
  /** The space the pages were last sized for. */
  private fitted = "";
  private lineEm = 0;
  /** Words uncovered during this recitation from memory. */
  private peeked: string[] = [];
  private readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly unbind: () => void;

  constructor(options: ReaderOptions) {
    this.o = options;
    this.settings = options.settings;
    this.reciter = options.reciter;
    this.state = {
      status: "loading",
      page: options.settings.page,
      shown: [],
      mode: "read",
      current: null,
      active: false,
      playing: false,
      hold: "",
      step: null,
      passage: null,
      cover: false,
    };
    this.audio.preload = "auto";
    definePalettes();
    this.unbind = this.bind();
  }

  destroy(): void {
    this.stop();
    this.turnToken++;
    this.unbind();
    clearTimeout(this.resizeTimer);
    this.audio.removeAttribute("src");
    this.audio.load();
    if (this.titled) setMediaSession(null);
  }

  private set(patch: Partial<ReaderState>): void {
    this.state = { ...this.state, ...patch };
    this.o.onChange(this.state);
  }

  private save(patch: Partial<MushafSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.o.save(patch);
  }

  // ---- The page -------------------------------------------------------------------------------------------

  /** A larger page scrolls; on a phone held sideways that is the only way to read one. */
  private get big(): boolean {
    return (this.settings.large && wide()) || shallow();
  }

  private get spread(): boolean {
    return !this.big && window.innerWidth >= 900 && window.innerWidth / window.innerHeight > 1.15;
  }

  private pagesWith(page: number): number[] {
    if (!this.spread) return [page];
    return page % 2 ? [page, page + 1] : [page - 1, page];
  }

  /** Opens a page. `direction` 1 turns forward, -1 back, 0 shows it in place. */
  async turn(to: number, direction: 0 | 1 | -1 = 0): Promise<void> {
    const page = Math.max(1, Math.min(PAGES, to));
    const token = ++this.turnToken;
    const shown = this.pagesWith(page);
    try {
      // Page 1's font also writes the basmala over every surah.
      await Promise.all([...new Set([1, ...shown])].map(loadPageFont).concat(loadNamesFont()));
    } catch {
      if (token === this.turnToken) this.set({ status: "failed", page });
      return;
    }
    if (token !== this.turnToken) return;
    this.save({ page });
    for (const p of [shown[0]! - 1, shown.at(-1)! + 1, shown.at(-1)! + 2]) {
      if (p >= 1 && p <= PAGES) loadPageFont(p).catch(() => undefined);
    }
    const { bookEl, desk, book } = this.o;
    const root = desk.parentElement!;
    root.toggleAttribute("data-big", this.big);
    bookEl.className = `book ${shown.length > 1 ? "spread" : "single"}`;
    bookEl.innerHTML = shown.map((p) => this.leafHtml(p)).join("");
    this.fit();
    if (direction && !this.reduced.matches) {
      void bookEl.offsetWidth; // restart the animation
      bookEl.classList.add(direction > 0 ? "turn-next" : "turn-back");
    }
    if (this.big) desk.scrollTop = 0;
    let { current } = this.state;
    if (!this.state.active && (!current || !shown.includes(book.pageOf(current.s, current.a)))) {
      const first = firstWord(book, page);
      current = first && { s: first.s, a: first.a };
    }
    this.set({ status: "ready", page, shown, current });
    this.mark();
  }

  turnBy(direction: 1 | -1): void {
    const { shown, page } = this.state;
    const by = this.spread ? 2 : 1;
    const from = this.spread ? (shown[0] ?? page) : page;
    const to = from + direction * by;
    if (to + by > 1 && to <= PAGES) void this.turn(to, direction);
  }

  private leafHtml(page: number): string {
    const { book, surahs } = this.o;
    const lines = book.pages[page - 1]!;
    const word = (s: number, a: number, n: number, glyphs: string) =>
      `<span class="w${n ? "" : " end"}" data-k="${s}:${a}" data-n="${n}"><i>${glyphs}</i></span>`;
    const line = (l: PageLine, i: number): string => {
      const row = `style="grid-row:${i + 1}`;
      if (l.kind === "name") {
        return `<div class="ln" ${row}"><div class="sh">${CARTOUCHE}${this.nameSvg(l.surah)}</div></div>`;
      }
      if (l.kind === "basmala") {
        const first = book.pages[0]![1]!;
        const glyphs = first.kind === "text" ? first.words.slice(0, 4).map((w) => w.glyphs) : [];
        return `<div class="ln bs" ${row};font-family:${pageFamily(1)}">${glyphs.map((g) => `<span class="w end"><i>${g}</i></span>`).join("")}</div>`;
      }
      return `<div class="ln tx" ${row};font-family:${pageFamily(page)}">${l.words.map((w) => word(w.s, w.a, w.n, w.glyphs)).join("")}</div>`;
    };
    const surah = surahs[(firstWord(book, page)?.s ?? 1) - 1]?.nameArabic ?? "";
    const light = `<div class="gl"><u></u></div>`;
    return `<div class="leaf ${page % 2 ? "right" : "left"}" data-p="${page}"><div class="frame"></div><div class="head"><span>سورة ${surah}</span><span>الجزء ${arabicNumber(juzOfPage(page))}</span></div><div class="lamp"></div>${light}${light}<div class="lines">${lines.map(line).join("")}</div><div class="folio">${arabicNumber(page)}</div></div>`;
  }

  /** A surah's name, cropped to its ink so that it fills the panel. */
  private nameSvg(surah: number): string {
    const text = surahGlyph(surah);
    const name = this.o.surahs[surah - 1]?.nameTransliterated ?? "";
    let view = "0 -150 800 200";
    if (this.ink) {
      this.ink.font = `200px ${NAMES_FAMILY}`;
      this.ink.direction = "ltr";
      this.ink.textAlign = "left";
      const m = this.ink.measureText(text);
      const width = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
      const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (width > 0 && height > 0)
        view = `${-m.actualBoundingBoxLeft} ${-m.actualBoundingBoxAscent} ${width} ${height}`;
    }
    return `<svg class="nm" viewBox="${view}" role="img" aria-label="Surah ${name}"><text x="0" y="0" font-family="${NAMES_FAMILY}" font-size="200" direction="ltr" fill="currentColor">${text}</text></svg>`;
  }

  /** Sizes the page to the space: the type is as large as the width and the 15 lines allow. */
  private fit(): void {
    const { desk, bookEl } = this.o;
    const space = desk.getBoundingClientRect();
    this.fitted = `${desk.clientWidth}x${desk.clientHeight}`;
    const two = bookEl.classList.contains("spread");
    const phone = !two && space.width < 620;
    const { big } = this;
    const width = two
      ? Math.min(space.width - 34, 1900) / 2
      : Math.min(space.width - (phone ? 0 : 24), big ? 980 : 760);
    let height = space.height - (two ? 12 : phone ? 2 : 8);
    const base = big ? width * 1.45 : height;
    const border = phone ? 8 : Math.max(12, Math.round(Math.min(base * 0.026, 24)));
    const head = phone ? 20 : Math.min(34, Math.round(base * 0.036));
    const foot = phone ? 19 : Math.min(32, Math.round(base * 0.034));
    const pad = phone ? 0 : Math.round(Math.min(base * 0.014, 14));
    const side = phone ? 5 : border + pad;

    bookEl.querySelectorAll<HTMLElement>(".leaf").forEach((leaf) => {
      const opening = Number(leaf.dataset.p) < 3; // Al-Fatihah and the start of Al-Baqarah: 8 lines
      const lines = [...leaf.querySelectorAll<HTMLElement>(".tx")];
      for (const l of lines) {
        l.style.fontSize = "100px";
        l.style.justifyContent = "flex-start";
        l.classList.remove("full");
      }
      const widths = lines.map(
        (l) => [...l.querySelectorAll(".w")].reduce((t, w) => t + w.getBoundingClientRect().width, 0) / 100,
      );
      for (const l of lines) l.style.justifyContent = "";
      const widest = Math.max(...widths);
      if (!opening) this.lineEm = widest;
      const em = opening ? this.lineEm || LINE_EM : widest;

      let size = (width - 2 * side) / em;
      let lineHeight: number;
      if (big) {
        lineHeight = size * 1.72;
        height = lineHeight * 15 + 2 * border + head + foot + pad;
      } else {
        lineHeight = (height - 2 * border - head - foot - pad) / 15;
        size = Math.min(size, lineHeight / 1.55);
        lineHeight = Math.min(lineHeight, size * (phone ? 2.35 : 1.95));
      }
      // Whole pixels, with the same space on both sides, so that nothing is drawn between two pixels.
      const wanted = Math.min(width, size * em + 2 * side);
      const w = two ? Math.round(wanted) : space.width - 2 * Math.floor((space.width - wanted) / 2);
      const h = Math.round(lineHeight * 15 + 2 * border + head + foot + pad);
      let row = lineHeight;
      if (opening) {
        row = lineHeight * 1.78;
        size = Math.min(((w - 2 * side) * 0.93) / widest, row / 1.6);
      }
      leaf.style.width = px(w);
      leaf.style.height = px(h);
      const frame = leaf.querySelector<HTMLElement>(".frame")!;
      frame.style.cssText = `inset:${head}px 0 ${foot}px 0;border-width:${phone ? `${border}px 0` : px(border)};border-image:${this.frameArt} 40 / ${phone ? `${border}px 0` : px(border)} / 0 round`;
      leaf.querySelector<HTMLElement>(".head")!.style.cssText =
        `top:0;height:${head}px;left:${side + 2}px;right:${side + 2}px;font-size:${phone ? 12.5 : Math.max(13, head * 0.52)}px`;
      leaf.querySelector<HTMLElement>(".folio")!.style.cssText =
        `bottom:0;height:${foot}px;line-height:${foot}px;font-size:${phone ? 13 : Math.max(14, foot * 0.56)}px`;
      leaf.querySelector<HTMLElement>(".lines")!.style.cssText =
        `left:${side}px;right:${side}px;top:${head + border + pad / 2}px;height:${lineHeight * 15}px;grid-template-rows:repeat(${opening ? 8 : 15},${row}px);${opening ? "align-content:center" : ""}`;
      lines.forEach((l, i) => {
        l.style.fontSize = px(size);
        const full = !opening && widths[i]! > em * 0.86;
        l.classList.toggle("full", full);
        l.style.gap = full ? "" : px(size * 0.02);
      });
      leaf.querySelectorAll<HTMLElement>(".bs").forEach((l) => (l.style.fontSize = px(size * 0.98)));
      leaf.style.setProperty("--lamp-size", px(size * 9));
      leaf.style.setProperty("--glow-size", px(size * 0.34));
    });
    this.forgetBoxes();
  }

  /** The theme changed: redraw what is coloured from it. */
  restyle(): void {
    const style = getComputedStyle(this.o.bookEl);
    const get = (name: string) => style.getPropertyValue(name).trim();
    this.frameArt = frameImage({ ground: get("--orn"), gold: get("--orn-2"), paper: get("--paper") });
    if (this.state.status === "ready") this.fit();
  }

  /** The space for the book changed, as when the panel under it grows. */
  private readonly refit = (): void => {
    const { clientWidth, clientHeight } = this.o.desk;
    const size = `${clientWidth}x${clientHeight}`;
    if (this.state.status !== "ready" || size === this.fitted) return;
    this.fit();
    this.mark();
  };

  // ---- Marks on the page ----------------------------------------------------------------------------------

  private all(selector: string): NodeListOf<HTMLElement> {
    return this.o.bookEl.querySelectorAll<HTMLElement>(selector);
  }

  /** Brings the page's classes in line with the mode: what is picked, hidden, learned or to be watched. */
  private mark(): void {
    const { mode, step, passage, cover } = this.state;
    const { tajwid } = this.settings;
    const session = mode === "session" && step !== null;
    const learned = new Set(this.settings.learned);
    const watch = new Set(this.settings.watch);
    this.forgetBoxes();
    this.all(".leaf").forEach((l) => {
      l.classList.toggle("tajwid", tajwid);
      l.classList.toggle("session", session);
      l.classList.toggle("along", session && step.stage === ALONG);
      l.classList.toggle("memory", session && step.stage === MEMORY);
      l.classList.toggle("cover", cover && !session);
    });
    this.all(".tx").forEach((line) => {
      line.querySelectorAll(".picked").forEach((x) => x.remove());
      const picked: HTMLElement[] = [];
      line.querySelectorAll<HTMLElement>(".w").forEach((w) => {
        const { s, a, n } = wordOf(w);
        const key = `${s}:${a}`;
        if (mode === "pick" && passage && inPassage(passage, { s, a })) picked.push(w);
        w.classList.toggle("in", session && step.unit.some((u) => u.s === s && u.a === a));
        w.classList.toggle("gone", session && n > 0 && hasLeft(step, a, n));
        w.classList.toggle("watch", watch.has(`${key}:${n}`));
        w.classList.toggle("learned", n === 0 && learned.has(key));
      });
      if (picked.length > 0) {
        const box = line.getBoundingClientRect();
        const left = picked.at(-1)!.getBoundingClientRect().left - box.left;
        const right = picked[0]!.getBoundingClientRect().right - box.left;
        const band = document.createElement("b");
        band.className = "picked";
        band.style.cssText = `left:${left - 5}px;width:${right - left + 10}px`;
        line.prepend(band);
      }
    });
  }

  private uncoverNone(): void {
    this.all(".w.back").forEach((w) => w.classList.remove("back"));
  }

  /** Shows an ayah found through the index. */
  async show(page: number, ayah: AyahRef | null): Promise<void> {
    this.stop();
    await this.turn(page, page > this.state.page ? 1 : -1);
    if (!ayah || this.state.status !== "ready") return;
    this.set({ current: ayah });
    const words = this.all(`.w[data-k="${ayah.s}:${ayah.a}"]`);
    words.forEach((w) => w.classList.add("found"));
    setTimeout(() => words.forEach((w) => w.classList.remove("found")), 2200);
  }

  // ---- The light ------------------------------------------------------------------------------------------

  private forgetBoxes(): void {
    this.boxes.clear();
    this.rows.clear();
  }

  /**
   * Where a word's ink is on the screen. A letter often reaches past its own box (a tail, a madd, a raised
   * mark), so the light is sized from the ink.
   */
  private inkOf(word: Element): Ink {
    const glyphs = word.firstElementChild!;
    const box = glyphs.getBoundingClientRect();
    if (!this.ink) return box;
    const style = getComputedStyle(glyphs);
    this.ink.font = `${style.fontSize} ${style.fontFamily}`;
    this.ink.direction = "ltr";
    this.ink.textAlign = "left";
    const m = this.ink.measureText(glyphs.textContent ?? "");
    const baseline = box.top + box.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
    return {
      left: Math.min(box.left, box.left - m.actualBoundingBoxLeft),
      right: Math.max(box.right, box.left + m.actualBoundingBoxRight),
      top: baseline - m.actualBoundingBoxAscent,
      bottom: baseline + m.actualBoundingBoxDescent,
    };
  }

  private boxOf(ayah: AyahRef, heard: number): Box | null {
    const { s, a, n } = this.o.book.wordOf(ayah.s, ayah.a, heard);
    const key = `${s}:${a}:${n}`;
    const known = this.boxes.get(key);
    if (known !== undefined) return known;
    const word = this.o.bookEl.querySelector<HTMLElement>(`.w[data-k="${s}:${a}"][data-n="${n}"]`);
    let box: Box | null = null;
    if (word) {
      const leaf = word.closest<HTMLElement>(".leaf")!;
      const page = leaf.getBoundingClientRect();
      const line = word.parentElement!;
      let row = this.rows.get(line);
      if (!row) {
        // One height for the whole line, so the light doesn't bob.
        const inks = [...line.querySelectorAll(".w:not(.end)")].map((w) => this.inkOf(w));
        row = { top: Math.min(...inks.map((i) => i.top)), bottom: Math.max(...inks.map((i) => i.bottom)) };
        this.rows.set(line, row);
      }
      const ink = this.inkOf(word);
      box = {
        leaf,
        word,
        left: ink.left - page.left,
        right: ink.right - page.left,
        top: row.top - page.top,
        height: row.bottom - row.top,
      };
    }
    this.boxes.set(key, box);
    return box;
  }

  private dim(): void {
    this.all(".gl").forEach((g) => (g.style.opacity = "0"));
    this.all(".lamp").forEach((l) => l.classList.remove("lit"));
  }

  private now(word: HTMLElement | null): void {
    this.all(".w.now").forEach((w) => w !== word && w.classList.remove("now"));
    word?.classList.add("now");
  }

  private readonly glide = (time: number): void => {
    cancelAnimationFrame(this.frame);
    if (!this.state.active) return this.dim();
    this.frame = requestAnimationFrame(this.glide);
    const step = this.queue[this.at];
    const words = step && this.timesOf(step)?.[2];
    if (this.waiting || this.state.hold || !step || !words) return this.dim();

    const running = !this.audio.paused && !this.audio.seeking;
    const position = this.clock.read(this.audio.currentTime * 1000, running, this.audio.playbackRate, time);
    const follower = this.queue[this.at + 1];
    const follows =
      follower &&
      follower.s === step.s &&
      follower.a === step.a + 1 &&
      follower.stage !== MEMORY &&
      step.stage !== MEMORY
        ? follower
        : null;
    const followerFirst = follows ? this.timesOf(follows)?.[2][0] : undefined;
    const light = lightAt(words, position, followerFirst?.[1] ?? null);
    const word = words[light.index]!;
    const here = this.boxOf(step, word[0]);
    if (!here) return this.dim();
    const after = words[light.index + 1];
    const next = after
      ? this.boxOf(step, after[0])
      : follows && followerFirst
        ? this.boxOf(follows, followerFirst[0])
        : null;
    const move = next && !this.reduced.matches ? light.move : 0;

    this.all(".leaf").forEach((leaf) => {
      const [first, second] = leaf.querySelectorAll<HTMLElement>(".gl");
      const lamp = leaf.querySelector<HTMLElement>(".lamp");
      if (!first || !second || !lamp) return;
      let lit: { x: number; y: number } | null = null;
      if (leaf === here.leaf && next?.leaf === leaf && Math.abs(next.top - here.top) < 4) {
        // Along a line, the light slides: its leading edge first, then the edge behind it.
        const left = here.left + (next.left - here.left) * ease(move * 1.25);
        const right = here.right + (next.right - here.right) * ease(move * 1.25 - 0.25);
        place(first, here, Math.min(left, right - 6), right, light.visible ? 1 : 0, move > 0.5 ? 0 : light.fill);
        second.style.opacity = "0";
        lit = { x: (left + right) / 2, y: here.top + here.height / 2 };
      } else {
        // Between lines and pages, it fades out here while it fades in there.
        const out = leaf === here.leaf && light.visible ? 1 - ease(move) : 0;
        const arriving = next?.leaf === leaf ? ease(move) : 0;
        place(first, here, here.left, here.right, out, light.fill);
        if (next) place(second, next, next.left, next.right, arriving, 0);
        else second.style.opacity = "0";
        const at = out >= arriving && out > 0 ? here : arriving > 0 ? next : null;
        if (at) lit = { x: (at.left + at.right) / 2, y: at.top + at.height / 2 };
      }
      lamp.classList.toggle("lit", lit !== null);
      if (lit) lamp.style.transform = `translate(${lit.x}px,${lit.y}px)`;
    });

    if (this.litWord !== light.index) {
      this.litWord = light.index;
      this.now(here.word);
      if (step.stage === MEMORY) {
        // The page comes back as the reciter confirms it.
        this.all(`.w[data-k="${step.s}:${step.a}"]`).forEach((w) => {
          if (Number(w.dataset.n) <= word[0]) w.classList.add("back");
        });
      }
      if (this.big) this.follow(here.word);
    }
  };

  /** On a large page, keeps the word being recited in the upper part of the screen. */
  private follow(word: HTMLElement): void {
    const { desk } = this.o;
    const w = word.getBoundingClientRect();
    const d = desk.getBoundingClientRect();
    if (w.top >= d.top + d.height * 0.18 && w.bottom <= d.top + d.height * 0.62) return;
    desk.scrollTo({
      top: desk.scrollTop + w.top - d.top - d.height * 0.3,
      behavior: this.reduced.matches ? "auto" : "smooth",
    });
  }

  // ---- Playing --------------------------------------------------------------------------------------------

  private timesOf(x: AyahRef): AyahWords | null {
    return this.words.get(`${this.reciter.id}/${x.s}`)?.ayahs[x.a - 1] ?? null;
  }

  private async loadTimes(reciter: Reciter, surah: number): Promise<void> {
    const key = `${reciter.id}/${surah}`;
    if (!this.words.has(key)) this.words.set(key, await this.o.loadWords(reciter.id, surah));
  }

  /** iOS only plays sound on an element that a tap started, so every control that plays calls this first. */
  private unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.audio.src = SILENT_WAV;
    this.audio.play().catch(() => undefined);
  }

  /** Recites from an ayah on, to the end of the Quran. */
  playFrom(from: AyahRef): void {
    const { book } = this.o;
    if (!this.reciter.audio(from.s)) return this.o.say(`${this.reciter.short} has no recording of this surah yet`);
    this.unlock();
    const ayat: AyahRef[] = [];
    for (let s = from.s; s <= 114 && this.reciter.audio(s); s++) {
      for (let a = s === from.s ? from.a : 1; a <= book.ayahCount(s); a++) ayat.push({ s, a });
    }
    this.queue = ayat.map((x, i) => ({ ...x, stage: 1, rep: 1, of: 1, unit: [], key: "read", fresh: i === 0 }));
    void this.go(0);
  }

  /** Plays a step of the queue. `runsOn` when the recording simply continues into it. */
  private async go(index: number, runsOn = false): Promise<void> {
    const step = this.queue[index];
    if (!step) return;
    const token = ++this.token;
    const { reciter } = this;
    const { book } = this.o;
    this.o.onPlay();
    this.at = index;
    this.litWord = -1;
    this.waiting = true;
    this.set({ active: true, playing: true, hold: "", step, current: { s: step.s, a: step.a } });
    clearInterval(this.timer);
    this.timer = setInterval(this.tick, TICK_MS);
    const page = book.pageOf(step.s, step.a);
    if (!this.state.shown.includes(page)) {
      await this.turn(page, page > this.state.page ? 1 : -1);
      if (token !== this.token) return;
    }
    if (step.stage !== MEMORY || step.fresh) this.uncoverNone();
    this.mark();
    this.frame = requestAnimationFrame(this.glide);
    try {
      const source = `${reciter.id}/${step.s}`;
      if (!this.timesOf(step)) await this.loadTimes(reciter, step.s);
      if (token !== this.token) return;
      if (this.source !== source) {
        this.audio.pause();
        this.audio.src = reciter.audio(step.s)!;
        this.source = source;
        runsOn = false;
        await loaded(this.audio);
        if (token !== this.token) return;
      }
      const times = this.timesOf(step);
      if (!times) throw new Error(`no word timings for ${step.s}:${step.a}`);
      if (!runsOn) {
        this.audio.currentTime = times[0] / 1000;
        this.clock.reset(times[0], performance.now());
      }
      this.waiting = false;
      if (step.stage === MEMORY && step.fresh) {
        // The page is blank and waits. The reciter only comes in when asked to check.
        this.audio.pause();
        this.peeked = [];
        this.now(null);
        this.set({ hold: "recite", playing: false });
        return;
      }
      this.titled = true;
      setMediaSession({
        title: `${this.o.surahs[step.s - 1]?.nameTransliterated ?? "Surah"}, ayah ${step.a}`,
        artist: reciter.name,
        play: () => this.resume(),
        pause: () => this.pause(),
      });
      if (this.state.playing && this.audio.paused) await this.audio.play();
    } catch (err) {
      if (token !== this.token) return;
      console.error(err);
      this.waiting = false;
      this.source = "";
      this.pause();
      this.o.say("The recitation did not start. Press play to try again.");
    }
  }

  private readonly tick = (): void => {
    const { active, playing, hold, shown } = this.state;
    if (!active || !playing || this.waiting || hold) return;
    const step = this.queue[this.at]!;
    const times = this.timesOf(step);
    if (!times) return;
    const t = this.audio.currentTime * 1000;
    if (t >= times[1] - END_SLACK_MS || this.audio.ended) return this.advance();
    let word = times[2][0]!;
    for (const w of times[2]) {
      if (w[1] > t + TURN_EARLY_MS) break;
      word = w;
    }
    const heard = this.o.book.wordOf(step.s, step.a, word[0]);
    const page = this.o.book.pageOf(heard.s, heard.a, heard.n);
    if (page && !shown.includes(page)) {
      this.litWord = -1;
      void this.turn(page, page > this.state.page ? 1 : -1);
    }
  };

  private advance(): void {
    const step = this.queue[this.at]!;
    if (endsMemory(this.queue, this.at)) {
      this.audio.pause();
      this.now(null);
      this.set({ playing: false, hold: "judge" });
      return;
    }
    const next = this.queue[this.at + 1];
    if (!next) {
      if (this.state.mode === "session") return this.finish();
      return this.stop();
    }
    void this.go(this.at + 1, next.s === step.s && next.a === step.a + 1 && !next.fresh);
  }

  pause(): void {
    this.audio.pause();
    this.set({ playing: false });
  }

  resume(): void {
    this.unlock();
    const { active, hold, current } = this.state;
    if (!active) {
      if (current) this.playFrom(current);
      return;
    }
    if (hold === "recite") return this.check();
    if (hold === "judge") return this.judge(true);
    const step = this.queue[this.at]!;
    if (this.source !== `${this.reciter.id}/${step.s}` || this.waiting) return void this.go(this.at);
    this.set({ playing: true });
    this.clock.reset(this.audio.currentTime * 1000, performance.now());
    this.audio.play().catch(() => this.pause());
  }

  togglePlay(): void {
    if (this.state.active && this.state.playing) this.pause();
    else this.resume();
  }

  stop(): void {
    this.token++;
    this.waiting = false;
    this.queue = [];
    this.at = 0;
    this.audio.pause();
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    this.dim();
    this.now(null);
    this.uncoverNone();
    this.set({ active: false, playing: false, hold: "", step: null });
    if (this.state.status === "ready") this.mark();
  }

  stepAyah(direction: 1 | -1): void {
    const { current } = this.state;
    if (!current) return;
    const a = current.a + direction;
    if (a >= 1 && a <= this.o.book.ayahCount(current.s)) this.playFrom({ s: current.s, a });
  }

  setReciter(reciter: Reciter): void {
    if (reciter.id === this.reciter.id) return;
    const { active, playing, hold } = this.state;
    this.reciter = reciter;
    if (!active) return;
    this.unlock();
    this.audio.pause();
    this.source = "";
    if (playing || hold) void this.go(this.at);
    else this.token++;
  }

  // ---- Page options ---------------------------------------------------------------------------------------

  setTajwid(on: boolean): void {
    this.save({ tajwid: on });
    this.mark();
  }

  setLarge(on: boolean): void {
    this.save({ large: on });
    const { current, page } = this.state;
    void this.turn((current && this.o.book.pageOf(current.s, current.a)) || page);
  }

  setCover(on: boolean): void {
    if (on && this.state.active) this.stop();
    this.uncoverNone();
    this.set({ cover: on });
    this.mark();
    if (on) this.o.say("Recite, then tap a word to check it");
  }

  // ---- Memorizing -----------------------------------------------------------------------------------------

  private setMode(mode: Mode, patch: Partial<ReaderState> = {}): void {
    this.set({ mode, ...patch });
    if (this.state.status !== "ready") return;
    this.mark();
  }

  /** Starts choosing a passage: the ayah in hand and the two after it, as far as they are on the page. */
  pick(): void {
    const { current, shown } = this.state;
    if (!current) return;
    const { book } = this.o;
    this.stop();
    const from = { s: current.s, a: current.a };
    const to = { s: from.s, a: Math.min(book.ayahCount(from.s), from.a + 2) };
    while (to.a > from.a && !shown.includes(book.pageOf(to.s, to.a))) to.a--;
    this.setMode("pick", { cover: false, passage: { from, to } });
  }

  setTimes(times: number): void {
    this.save({ times });
  }

  setOneByOne(oneByOne: boolean): void {
    this.save({ oneByOne });
  }

  begin(): void {
    const { passage } = this.state;
    if (!passage) return;
    const ayat = ayatOf(passage, this.o.book.ayahCount);
    if (ayat.some((x) => !this.reciter.audio(x.s))) {
      return this.o.say(`${this.reciter.short} has no recording of this surah yet`);
    }
    this.unlock();
    this.queue = planSession(ayat, this.settings.times, this.settings.oneByOne);
    this.setMode("session", { step: this.queue[0]! });
    void this.go(0);
  }

  beginNext(): void {
    const { passage } = this.state;
    const next = passage && passageAfter(passage, this.o.book.ayahCount);
    if (!next) return;
    this.set({ passage: next });
    this.begin();
  }

  endSession(): void {
    this.stop();
    this.setMode("read", { passage: null });
  }

  private finish(): void {
    const { passage } = this.state;
    if (passage) {
      const learned = new Set(this.settings.learned);
      for (const x of ayatOf(passage, this.o.book.ayahCount)) learned.add(`${x.s}:${x.a}`);
      this.save({ learned: [...learned] });
    }
    this.stop();
    this.setMode("done");
  }

  /** From memory: the reciter recites it, so the listener can check. */
  check(): void {
    this.unlock();
    this.set({ hold: "", playing: true });
    this.clock.reset(this.audio.currentTime * 1000, performance.now());
    this.audio.play().catch(() => this.pause());
  }

  /** From memory: it went well, or once more. Words that had to be uncovered stay marked until it does. */
  judge(well: boolean): void {
    this.unlock();
    const step = this.queue[this.at];
    if (!step) return;
    const watch = new Set(this.settings.watch);
    if (well) {
      for (const u of step.unit) for (const k of [...watch]) if (k.startsWith(`${u.s}:${u.a}:`)) watch.delete(k);
    }
    for (const k of this.peeked) watch.add(k);
    this.save({ watch: [...watch] });
    if (!well) return void this.go(memoryStart(this.queue, this.at));
    if (this.at + 1 < this.queue.length) void this.go(this.at + 1);
    else this.finish();
  }

  skip(direction: 1 | -1): void {
    this.unlock();
    const to = skipTo(this.queue, this.at, direction);
    if (to < this.queue.length) void this.go(to);
    else this.finish();
  }

  // ---- Touch ----------------------------------------------------------------------------------------------

  private bind(): () => void {
    const { desk } = this.o;
    const wordAt = (e: PointerEvent): HTMLElement | null =>
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".w[data-k]") ?? null;
    let down: { x: number; y: number; word: HTMLElement | null; dragging: boolean } | null = null;

    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest("button")) return;
      down = { x: e.clientX, y: e.clientY, word: wordAt(e), dragging: false };
      if (this.state.mode === "pick" && down.word) {
        try {
          desk.setPointerCapture(e.pointerId);
        } catch {
          /* the pointer is already gone */
        }
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!down?.word || this.state.mode !== "pick") return;
      const over = wordAt(e);
      if (!over) return;
      const from = ayahOf(down.word);
      const to = ayahOf(over);
      if (!down.dragging && compareAyat(from, to) === 0) return;
      down.dragging = true;
      const [first, last] = [from, to].sort(compareAyat) as [AyahRef, AyahRef];
      this.setPassage({ from: first, to: last });
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const { x, y, word, dragging } = down;
      down = null;
      if (dragging) return;
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      const { mode } = this.state;
      if (mode !== "pick" && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (mode !== "session") this.turnBy(dx > 0 ? 1 : -1); // an Arabic book turns to the right
        return;
      }
      if (Math.hypot(dx, dy) <= 10 && word) this.tap(word);
    };
    const onCancel = () => {
      down = null;
    };
    const onResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => {
        if (this.state.status === "ready") void this.turn(this.state.page);
      }, RESIZE_MS);
    };
    desk.addEventListener("pointerdown", onDown);
    desk.addEventListener("pointermove", onMove);
    desk.addEventListener("pointerup", onUp);
    desk.addEventListener("pointercancel", onCancel);
    window.addEventListener("resize", onResize);
    const observer = new ResizeObserver(this.refit);
    observer.observe(desk);
    return () => {
      observer.disconnect();
      desk.removeEventListener("pointerdown", onDown);
      desk.removeEventListener("pointermove", onMove);
      desk.removeEventListener("pointerup", onUp);
      desk.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("resize", onResize);
    };
  }

  private setPassage(passage: Passage): void {
    this.set({ passage });
    this.mark();
  }

  private tap(el: HTMLElement): void {
    const { mode, passage, cover, step, hold } = this.state;
    const word = wordOf(el);
    const ayah = { s: word.s, a: word.a };
    if (mode === "pick" && passage) {
      if (compareAyat(ayah, passage.from) < 0) return this.setPassage({ ...passage, from: ayah });
      if (compareAyat(ayah, passage.to) > 0) return this.setPassage({ ...passage, to: ayah });
      return this.setPassage({ from: ayah, to: ayah });
    }
    if (cover || (mode === "session" && step?.stage === MEMORY)) {
      el.classList.toggle("back");
      if (hold === "recite" && word.n && el.classList.contains("in")) this.peeked.push(`${word.s}:${word.a}:${word.n}`);
      return;
    }
    if (mode !== "session") this.playFrom(ayah);
  }
}

function wordOf(el: HTMLElement): AyahRef & { n: number } {
  const [s, a] = el.dataset.k!.split(":").map(Number) as [number, number];
  return { s, a, n: Number(el.dataset.n) };
}

function ayahOf(el: HTMLElement): AyahRef {
  const { s, a } = wordOf(el);
  return { s, a };
}

/** Puts a light on part of a line; `fill` is how much of the line under it is drawn, from the right. */
function place(light: HTMLElement, box: Box, left: number, right: number, opacity: number, fill: number): void {
  light.style.opacity = String(opacity);
  if (opacity <= 0) return;
  light.style.transform = `translate(${left}px,${box.top}px)`;
  light.style.width = px(right - left);
  light.style.height = px(box.height);
  (light.firstElementChild as HTMLElement).style.transform = `scaleX(${fill})`;
}

/** Resolves once the element knows its length, so that it can be moved. */
function loaded(audio: HTMLAudioElement): Promise<void> {
  if (audio.readyState >= 1 && !audio.error) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const done = (then: () => void) => () => {
      audio.removeEventListener("loadedmetadata", ok);
      audio.removeEventListener("error", failed);
      then();
    };
    const ok = done(resolve);
    const failed = done(() => reject(new Error(`cannot play ${audio.src}`)));
    audio.addEventListener("loadedmetadata", ok);
    audio.addEventListener("error", failed);
  });
}

interface NowPlaying {
  title: string;
  artist: string;
  play: () => void;
  pause: () => void;
}

/** The lock screen's title and buttons. */
function setMediaSession(now: NowPlaying | null): void {
  if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  navigator.mediaSession.metadata = now
    ? new MediaMetadata({
        title: now.title,
        artist: now.artist,
        album: "Tilawah",
        artwork: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
      })
    : null;
  try {
    navigator.mediaSession.setActionHandler("play", now?.play ?? null);
    navigator.mediaSession.setActionHandler("pause", now?.pause ?? null);
  } catch {
    /* not supported here */
  }
}
