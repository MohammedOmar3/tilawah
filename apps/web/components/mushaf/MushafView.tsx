"use client";

import type { Programme, Station, Surah } from "@tilawah/contracts";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadMushafLayout, loadWordTimings } from "@/lib/mushaf/data";
import { type Book, PAGES, juzOfPage, openBook, surahOfPage } from "@/lib/mushaf/book";
import type { MushafSettings } from "@/lib/settings";
import { ChevronIcon } from "../icons";
import IndexSheet from "./IndexSheet";
import Panel from "./Panel";
import { DownIcon } from "./icons";
import { MushafReader, type ReaderState, type Reciter } from "./reader";
import "./mushaf.css";

export interface MushafViewProps {
  surahs: readonly Surah[];
  stations: readonly Station[];
  programmes: ReadonlyMap<string, Programme>;
  defaultStation: string;
  settings: MushafSettings;
  onSettings: (patch: Partial<MushafSettings>) => void;
  dark: boolean;
  /** The page in the address, when there is one. */
  linkedPage: number | null;
  onPage: (page: number) => void;
  /** Choosing a passage or memorizing: the rest of the site steps back. */
  onFocus: (focused: boolean) => void;
  /** This recitation is starting. True when that ended the live one. */
  onPlay: () => boolean;
}

const MESSAGE_MS = 2400;
/** The panel stands beside the book when there is width to spare. */
const BESIDE = "(min-width: 1080px) and (min-aspect-ratio: 115/100)";

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    useCallback(
      (onChange) => {
        const mql = window.matchMedia(query);
        mql.addEventListener("change", onChange);
        return () => mql.removeEventListener("change", onChange);
      },
      [query],
    ),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The mushaf: the printed page, a recitation that lights each word, and memorizing from the page itself. */
export default function MushafView(props: MushafViewProps) {
  const { surahs, stations, programmes, defaultStation, settings, dark, linkedPage } = props;
  const deskRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reader, setReader] = useState<MushafReader | null>(null);
  const [state, setState] = useState<ReaderState | null>(null);
  const [indexOpen, setIndexOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const beside = useMedia(BESIDE);

  const reciters = useMemo<Reciter[]>(
    () =>
      stations.flatMap((st) => {
        const programme = programmes.get(st.id);
        if (!programme) return [];
        const audio = new Map(programme.tracks.map((t) => [t.surah, t.audio]));
        return [
          {
            id: programme.reciter.id,
            name: st.name,
            short: st.short,
            nameArabic: st.nameArabic,
            audio: (surah: number) => audio.get(surah) ?? null,
          },
        ];
      }),
    [stations, programmes],
  );
  const fallback = programmes.get(defaultStation)?.reciter.id;
  const reciter =
    reciters.find((r) => r.id === settings.reciter) ?? reciters.find((r) => r.id === fallback) ?? reciters[0]!;

  // The reader lives as long as the view; what it calls back is always the latest.
  const latest = useRef({ ...props, reciter });
  useEffect(() => {
    latest.current = { ...props, reciter };
  });

  const messageTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(null), MESSAGE_MS);
  }, []);
  useEffect(() => () => clearTimeout(messageTimer.current), []);

  useEffect(() => {
    let live = true;
    loadMushafLayout().then(
      (layout) => live && setBook(openBook(layout)),
      (err: unknown) => {
        console.error(err);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(() => {
    const desk = deskRef.current;
    const bookEl = bookRef.current;
    if (!book || !desk || !bookEl) return;
    const now = latest.current;
    const r = new MushafReader({
      desk,
      bookEl,
      book,
      surahs: now.surahs,
      reciter: now.reciter,
      settings: now.linkedPage ? { ...now.settings, page: now.linkedPage } : now.settings,
      save: (patch) => latest.current.onSettings(patch),
      loadWords: loadWordTimings,
      onChange: setState,
      say,
      onPlay: () => {
        if (latest.current.onPlay()) say("You left the live recitation");
      },
    });
    r.restyle();
    void r.turn(r.state.page);
    // Handed over once it is built, so the controls appear with it.
    queueMicrotask(() => {
      setReader(r);
      setState(r.state);
    });
    return () => {
      r.destroy();
      setReader(null);
    };
  }, [book, say]);

  useEffect(() => {
    reader?.restyle();
  }, [reader, dark]);
  useEffect(() => {
    reader?.setReciter(reciter);
  }, [reader, reciter]);
  // The address changed under the open book, as with the back button.
  useEffect(() => {
    if (reader && linkedPage && linkedPage !== reader.state.page) void reader.turn(linkedPage);
  }, [reader, linkedPage]);

  const page = state?.page ?? linkedPage ?? settings.page;
  const ready = state?.status === "ready";
  const mode = state?.mode ?? "read";
  const { onPage, onFocus } = props;
  useEffect(() => {
    if (ready) onPage(page);
  }, [ready, page, onPage]);
  useEffect(() => {
    onFocus(mode !== "read");
    return () => onFocus(false);
  }, [mode, onFocus]);

  useEffect(() => {
    if (!reader) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as Element | null;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (target?.closest?.("input, textarea, select, .pop")) return;
      const { mode } = reader.state;
      if (e.key === " " && !target?.closest?.("button, a") && (mode === "read" || mode === "session")) {
        e.preventDefault();
        reader.togglePlay();
      } else if (mode === "read" && e.key === "ArrowLeft") reader.turnBy(1);
      else if (mode === "read" && e.key === "ArrowRight") reader.turnBy(-1);
      else if (mode !== "read" && e.key === "Escape") reader.endSession();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reader]);

  const broken = failed || state?.status === "failed";
  const retry = () => {
    if (reader) void reader.turn(reader.state.page);
    else {
      setFailed(false);
      setAttempt((n) => n + 1);
    }
  };
  const surah = book ? surahOfPage(book, page) : 0;
  const shown = state?.shown ?? [];

  return (
    <div className="mushaf" data-dark={dark || undefined} data-focus={mode !== "read" || undefined}>
      <div className="where" role="group" aria-label="Pages">
        {/* An Arabic book turns the other way: the next page is on the left. */}
        <button
          type="button"
          className="pg"
          aria-label="Next page"
          disabled={!ready || shown.at(-1)! >= PAGES || mode === "session"}
          onClick={() => reader?.turnBy(1)}
        >
          <ChevronIcon direction="left" />
        </button>
        <button
          type="button"
          className="ttl"
          aria-haspopup="dialog"
          disabled={!ready || mode !== "read"}
          onClick={() => setIndexOpen(true)}
        >
          {ready && (
            <>
              <span className="sr-only">Open the index. </span>
              <span>{surahs[surah - 1]?.nameTransliterated}</span>
              <small>
                <i>Page </i>
                {page}
                <i>, juz {juzOfPage(page)}</i>
              </small>
              <DownIcon />
            </>
          )}
        </button>
        <button
          type="button"
          className="pg"
          aria-label="Previous page"
          disabled={!ready || shown[0]! <= 1 || mode === "session"}
          onClick={() => reader?.turnBy(-1)}
        >
          <ChevronIcon direction="right" />
        </button>
      </div>

      <main className="stage" aria-label="Mushaf">
        <div className="desk" ref={deskRef}>
          <div className="book single" ref={bookRef} lang="ar" />
          {!ready && !broken && <p className="load">Opening the mushaf…</p>}
          {broken && (
            <p className="load" role="alert">
              The mushaf did not load.{" "}
              <button type="button" className="tb line" onClick={retry}>
                Try again
              </button>
            </p>
          )}
        </div>
        {reader && state && ready && (
          <Panel
            reader={reader}
            state={state}
            settings={settings}
            surahs={surahs}
            reciters={reciters}
            reciter={reciter}
            onReciter={(r) => props.onSettings({ reciter: r.id })}
            beside={beside}
          />
        )}
      </main>

      <div className="say" role="status" data-show={message !== null || undefined}>
        {message}
      </div>

      {book && (
        <IndexSheet
          open={indexOpen}
          onClose={() => setIndexOpen(false)}
          book={book}
          surahs={surahs}
          current={surah}
          onGo={(to, ayah) => {
            setIndexOpen(false);
            void reader?.show(to, ayah);
          }}
        />
      )}
    </div>
  );
}
