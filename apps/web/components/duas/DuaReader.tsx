"use client";

import type { Dua } from "@tilawah/contracts/duas";
import { type CSSProperties, memo, useEffect, useMemo, useRef, useState } from "react";
import { arabicNumber } from "@/lib/mushaf/book";
import { tokensOf } from "@/lib/duas/passage";
import { DUA_SCALE_MAX, DUA_SCALE_MIN, type DuaSettings } from "@/lib/settings";
import { BackIcon, CloseIcon, CopyIcon, NextIcon, PlayIcon, SavedIcon, StopIcon, TextIcon } from "./icons";
import { type DuaReciter, useRecitation } from "./use-recitation";

export interface DuaReaderProps {
  name: string;
  duas: readonly Dua[];
  /** The dua to open on. */
  first: string;
  /** The words of the Quran that the closing page ends with. */
  closing: string;
  settings: DuaSettings;
  onSettings: (patch: Partial<DuaSettings>) => void;
  reciter: DuaReciter | null;
  /** The page turned to another dua. */
  onTurn: (id: string) => void;
  onClose: () => void;
  /** A recitation is starting. */
  onPlay: () => void;
}

/** After the last count, the next dua comes this much later. */
const ADVANCE_MS = 650;
const COPIED_MS = 1600;
const SCALE_STEP = 0.15;
const RING = 2 * Math.PI * 41;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The shorter the dua, the larger it is written. */
function arabicSize(arabic: string): string {
  const n = arabic.length;
  if (n < 60) return "clamp(38px, 6.4vw, 62px)";
  if (n < 160) return "clamp(32px, 4.7vw, 48px)";
  if (n < 420) return "clamp(28px, 3.7vw, 39px)";
  return "clamp(25px, 3.1vw, 33px)";
}

/** One dua at a time, over the whole screen: large Arabic, a counter, and the recitation of the Quran's duas. */
export default function DuaReader(props: DuaReaderProps) {
  const { name, duas, first, settings, onSettings, reciter, onTurn, onClose } = props;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(() => Math.max(0, duas.findIndex((d) => d.id === first)));
  const [counts, setCounts] = useState<readonly number[]>(() => duas.map(() => 0));
  const [optionsOpen, setOptionsOpen] = useState(false);
  const { now, failed, start, stop } = useRecitation(reciter, props.onPlay);

  const many = duas.length > 1;
  /** With several duas, a closing page follows the last. */
  const lastPage = many ? duas.length : 0;
  const dua = duas[page] ?? null;
  const count = counts[page] ?? 0;

  useEffect(() => {
    const d = dialogRef.current;
    const track = trackRef.current;
    if (!d || !track) return;
    if (!d.open) d.showModal();
    track.scrollLeft = page * track.clientWidth;
    track.focus({ preventScroll: true });
    // Only on opening: after that the track is where the pages are turned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Turning the phone changes the width of a page; the same one stays in view.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let width = track.clientWidth;
    const observer = new ResizeObserver(() => {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      track.scrollTo({ left: page * width, behavior: "instant" });
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [page]);

  const arrive = (to: number) => {
    if (to === page) return;
    stop();
    setPage(to);
    const next = duas[to];
    if (next) onTurn(next.id);
  };
  /** Where a turn by button is heading, so that the pages it passes are not taken for a swipe. */
  const heading = useRef<number | null>(null);
  const turnTo = (to: number) => {
    const track = trackRef.current;
    const target = Math.max(0, Math.min(to, lastPage));
    if (!track || target === page) return;
    heading.current = target;
    arrive(target);
    track.scrollTo({ left: target * track.clientWidth, behavior: reducedMotion() ? "instant" : "smooth" });
  };
  /** A finger or the wheel takes over from a turn by button. */
  const release = () => {
    heading.current = null;
  };
  const onScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const at = track.scrollLeft / track.clientWidth;
    const nearest = Math.round(at);
    if (heading.current !== null) {
      if (Math.abs(at - heading.current) < 0.02) heading.current = null;
      return;
    }
    if (Math.abs(at - nearest) < 0.3) arrive(nearest);
  };

  const finished = dua !== null && count >= dua.times;
  const latestTurn = useRef(turnTo);
  useEffect(() => {
    latestTurn.current = turnTo;
  });
  /** The page whose count was just completed. */
  const [completed, setCompleted] = useState<number | null>(null);
  useEffect(() => {
    if (completed === null || completed !== page) return;
    const t = setTimeout(() => {
      setCompleted(null);
      latestTurn.current(page + 1);
    }, ADVANCE_MS);
    return () => clearTimeout(t);
  }, [completed, page]);
  const tick = () => {
    if (!dua) return;
    if (finished) {
      if (many) turnTo(page + 1);
      else setCounts([0]);
      return;
    }
    setCounts(counts.map((c, i) => (i === page ? c + 1 : c)));
    if (count + 1 >= dua.times && many) setCompleted(page);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      turnTo(page + (e.key === "ArrowRight" ? 1 : -1));
    } else if ((e.key === " " || e.key === "Enter") && e.target === trackRef.current) {
      e.preventDefault();
      tick();
    }
  };

  const toggleSaved = (id: string) =>
    onSettings({ saved: settings.saved.includes(id) ? settings.saved.filter((x) => x !== id) : [id, ...settings.saved] });

  return (
    <dialog
      ref={dialogRef}
      className="reader"
      aria-labelledby="dua-reader-name"
      onCancel={(e) => {
        e.preventDefault();
        if (optionsOpen) setOptionsOpen(false);
        else onClose();
      }}
      onKeyDown={onKeyDown}
      onClick={(e) => {
        if (optionsOpen && !(e.target as Element).closest(".options, .options-button")) setOptionsOpen(false);
      }}
      style={{ "--scale": settings.scale } as CSSProperties}
    >
      <div className="reader-top">
        <button type="button" className="round" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
        <div className="reader-name">
          <b id="dua-reader-name">{name}</b>
          {many && <span aria-live="polite">{dua ? `${page + 1} of ${duas.length}` : "Complete"}</span>}
        </div>
        <button
          type="button"
          className="round options-button"
          aria-label="Text options"
          aria-expanded={optionsOpen}
          onClick={() => setOptionsOpen(!optionsOpen)}
        >
          <TextIcon />
        </button>
      </div>
      <div className="progress" aria-hidden="true">
        <i style={{ transform: `scaleX(${many ? Math.min(page + 1, duas.length) / duas.length : 0})` }} />
      </div>
      {optionsOpen && <Options settings={settings} onSettings={onSettings} />}

      <div className="track" ref={trackRef} tabIndex={0} role="group" aria-label="Dua" onScroll={onScroll} onScrollEnd={() => (release(), onScroll())} onPointerDown={release} onWheel={release}>
        {duas.map((d, i) => (
          <div className="page" key={d.id} inert={i !== page}>
            {Math.abs(i - page) <= 1 && (
              <DuaPage
                dua={d}
                settings={settings}
                saved={settings.saved.includes(d.id)}
                canListen={d.quran !== undefined && Boolean(reciter?.audio(d.quran.surah))}
                playing={now?.id === d.id}
                word={now?.id === d.id ? now.word : null}
                failed={failed === d.id}
                onListen={() => (now?.id === d.id ? stop() : void start(d))}
                onSave={() => toggleSaved(d.id)}
              />
            )}
          </div>
        ))}
        {many && (
          <div className="page" inert={page !== lastPage}>
            <div className="dua closing">
              <p className="arabic quran" lang="ar" style={{ "--size": "clamp(34px, 5vw, 50px)" } as CSSProperties}>
                {props.closing}
              </p>
              <h3>Our Lord, accept this from us</h3>
              <p className="when">You have reached the end of {name}.</p>
              <button type="button" className="go" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {(many || duas[0]!.times > 1) && (
        <div className="reader-bottom">
          <button
            type="button"
            className="round turn"
            aria-label="Previous dua"
            disabled={page === 0}
            onClick={() => turnTo(page - 1)}
          >
            <BackIcon />
          </button>
          {dua ? (
            <Bead count={count} times={dua.times} onTick={tick} />
          ) : (
            <span className="bead" style={{ visibility: "hidden" }} />
          )}
          <button
            type="button"
            className="round turn"
            aria-label="Next dua"
            disabled={page === lastPage}
            onClick={() => turnTo(page + 1)}
          >
            <NextIcon />
          </button>
        </div>
      )}
    </dialog>
  );
}

function Bead({ count, times, onTick }: { count: number; times: number; onTick: () => void }) {
  const done = count >= times;
  const once = times === 1;
  return (
    <button
      type="button"
      className="bead"
      data-done={done || undefined}
      data-once={once || undefined}
      aria-label={once ? (done ? "Said" : "Mark as said") : `Count: ${count} of ${times}`}
      onClick={onTick}
    >
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <circle cx="44" cy="44" r="41" />
        <circle
          className="ring"
          cx="44"
          cy="44"
          r="41"
          strokeDasharray={RING}
          strokeDashoffset={RING * (1 - Math.min(1, count / times))}
          strokeOpacity={count > 0 ? 1 : 0}
        />
      </svg>
      <span>
        {once ? (
          done ? "Said" : "Say it"
        ) : (
          <>
            {count}
            <small>of {times}</small>
          </>
        )}
      </span>
    </button>
  );
}

function Options({ settings, onSettings }: Pick<DuaReaderProps, "settings" | "onSettings">) {
  const resize = (by: number) =>
    onSettings({
      scale: Math.round(Math.max(DUA_SCALE_MIN, Math.min(DUA_SCALE_MAX, settings.scale + by)) * 100) / 100,
    });
  return (
    <div className="options" role="group" aria-label="Text options">
      <div>
        <span>Text size</span>
        <span className="sizes">
          <button type="button" aria-label="Smaller text" onClick={() => resize(-SCALE_STEP)}>
            A
          </button>
          <button type="button" aria-label="Larger text" onClick={() => resize(SCALE_STEP)}>
            A
          </button>
        </span>
      </div>
      {(["transliteration", "meaning"] as const).map((key) => (
        <div key={key}>
          <span>{key === "meaning" ? "Meaning" : "Transliteration"}</span>
          <button
            type="button"
            className="switch"
            role="switch"
            aria-label={key === "meaning" ? "Meaning" : "Transliteration"}
            aria-checked={settings[key]}
            onClick={() => onSettings({ [key]: !settings[key] })}
          />
        </div>
      ))}
    </div>
  );
}

interface DuaPageProps {
  dua: Dua;
  settings: DuaSettings;
  saved: boolean;
  canListen: boolean;
  playing: boolean;
  word: string | null;
  failed: boolean;
  onListen: () => void;
  onSave: () => void;
}

function DuaPage({ dua, settings, saved, canListen, playing, word, failed, onListen, onSave }: DuaPageProps) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(t);
  }, [copied]);
  const source = `${dua.quran ? "Quran, " : ""}${dua.reference}`;
  const copy = () => {
    const parts = [
      dua.arabic.replace(/ ۝ /g, " "),
      settings.transliteration ? dua.transliteration : "",
      settings.meaning ? dua.meaning : "",
      source,
    ];
    navigator.clipboard?.writeText(parts.filter(Boolean).join("\n\n")).then(
      () => setCopied(true),
      () => undefined,
    );
  };
  const style = { "--size": arabicSize(dua.arabic) } as CSSProperties;
  return (
    <div className="dua">
      <h3>{dua.title}</h3>
      {dua.when && <p className="when">{dua.when}</p>}
      {canListen && (
        <div className="actions">
          <button type="button" aria-pressed={playing} onClick={onListen}>
            {playing ? <StopIcon /> : <PlayIcon />}
            <span role={failed ? "alert" : undefined}>{playing ? "Stop" : failed ? "Did not play. Try again" : "Listen"}</span>
          </button>
        </div>
      )}
      {dua.quran ? (
        <QuranText dua={dua} playing={playing} word={word} style={style} />
      ) : (
        <p className="arabic" lang="ar" dir="rtl" style={style}>
          {dua.arabic}
        </p>
      )}
      {settings.transliteration && (
        <p className="transliteration" lang="ar-Latn">
          {dua.transliteration}
        </p>
      )}
      {settings.meaning && <p className="meaning">{dua.meaning}</p>}
      <p className="source">
        <b>{source}</b>
        {dua.quran ? dua.quran.by && <span>{dua.quran.by}</span> : <span>{dua.grade}</span>}
      </p>
      <div className="actions">
        <button type="button" aria-pressed={saved} onClick={onSave}>
          <SavedIcon />
          <span>{saved ? "Saved" : "Save"}</span>
        </button>
        <button type="button" onClick={copy}>
          <CopyIcon />
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
}

interface QuranTextProps {
  dua: Dua;
  playing: boolean;
  word: string | null;
  style: CSSProperties;
}

/** The text of the Quran, with the word being recited lit and kept in view. */
const QuranText = memo(function QuranText({ dua, playing, word, style }: QuranTextProps) {
  const litRef = useRef<HTMLSpanElement>(null);
  const tokens = useMemo(() => tokensOf(dua.arabic, dua.quran!), [dua]);
  const at = word === null ? -1 : tokens.findIndex((t) => t.kind === "word" && t.key === word);

  useEffect(() => {
    const lit = litRef.current;
    const page = lit?.closest(".page");
    if (!lit || !page || at < 0) return;
    const w = lit.getBoundingClientRect();
    const p = page.getBoundingClientRect();
    if (w.bottom <= p.bottom - 40 && w.top >= p.top + 10) return;
    page.scrollBy({ top: w.top - p.top - p.height * 0.3, behavior: reducedMotion() ? "instant" : "smooth" });
  }, [at]);

  return (
    <p className="arabic quran" lang="ar" dir="rtl" data-playing={playing || undefined} style={style}>
      {tokens.map((t, i) => {
        if (t.kind === "sign") return `${t.text} `;
        if (t.kind === "end") return <span key={i} className="ayah">{`۝${arabicNumber(t.ayah)} `}</span>;
        const state = i === at ? "lit" : i < at ? "said" : undefined;
        return (
          <span key={i}>
            <span ref={i === at ? litRef : undefined} className="word" data-state={state}>
              {t.text}
            </span>{" "}
          </span>
        );
      })}
    </p>
  );
});
