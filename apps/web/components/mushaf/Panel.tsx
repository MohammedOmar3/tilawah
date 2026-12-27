"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Surah } from "@tilawah/contracts";
import {
  ALONG,
  LISTEN,
  MEMORY,
  type Passage,
  REPEATS,
  type Stage,
  inPassage,
  passageAfter,
} from "@/lib/mushaf/session";
import type { MushafSettings } from "@/lib/settings";
import { DownIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon, TickIcon } from "./icons";
import type { MushafReader, ReaderState, Reciter } from "./reader";

export interface PanelProps {
  reader: MushafReader;
  state: ReaderState;
  settings: MushafSettings;
  surahs: readonly Surah[];
  reciters: readonly Reciter[];
  reciter: Reciter;
  onReciter: (reciter: Reciter) => void;
  /** The panel stands beside the book; otherwise it is a bar under it. */
  beside: boolean;
}

type Menu = "reciter" | "page";

/** The controls of the mushaf: reciting, choosing a passage, and memorizing it. */
export default function Panel(props: PanelProps) {
  const { reader, state, settings, surahs, reciters, reciter, onReciter, beside } = props;
  const { mode, hold, step, passage } = state;
  const [menu, setMenu] = useState<Menu | null>(null);
  const reciterRef = useRef<HTMLButtonElement>(null);
  const pageRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const toggle = (m: Menu) => setMenu((open) => (open === m ? null : m));
  const surah = (n: number) => surahs[n - 1];
  const nameOf = (n: number) => surah(n)?.nameTransliterated ?? "";
  const countOf = (n: number) => surah(n)?.ayahCount ?? 0;
  const passageName = passage ? describe(passage, nameOf) : "";

  const button = (label: ReactNode, onClick: () => void, kind = "") => (
    <button
      type="button"
      className={`tb ${kind}`}
      onClick={() => {
        setMenu(null);
        onClick();
      }}
    >
      {label}
    </button>
  );
  const iconButton = (label: string, icon: ReactNode, onClick: () => void) => (
    <button type="button" className="ib" aria-label={label} title={label} onClick={onClick}>
      {icon}
    </button>
  );
  const play = (
    <button
      type="button"
      className="play"
      aria-label={state.active && state.playing ? "Pause" : "Play"}
      onClick={() => reader.togglePlay()}
    >
      {state.active && state.playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  );
  const reciterButton = (
    <button
      ref={reciterRef}
      type="button"
      className="sel"
      aria-haspopup="menu"
      aria-expanded={menu === "reciter"}
      aria-label={`Reciter: ${reciter.name}. Change reciter`}
      onClick={() => toggle("reciter")}
    >
      <span>
        {beside ? (
          <>
            <small>Reciter</small>
            {reciter.name}
          </>
        ) : (
          reciter.short
        )}
      </span>
      <DownIcon />
    </button>
  );
  const options = <PageOptions reader={reader} state={state} settings={settings} onDone={() => setMenu(null)} />;
  const repeats = (
    <div className="times" role="group" aria-label="Times to repeat">
      {REPEATS.map((n) => (
        <button key={n} type="button" aria-pressed={settings.times === n} onClick={() => reader.setTimes(n)}>
          {n}×
        </button>
      ))}
    </div>
  );
  const row = (left: ReactNode, middle: ReactNode, right: ReactNode) => (
    <div className="ctl">
      <div>{left}</div>
      {middle ?? <span />}
      <div>{right}</div>
    </div>
  );

  let content: ReactNode = null;
  if (mode === "read") {
    const at = state.current;
    content = beside ? (
      <>
        {at && <Title name={nameOf(at.s)} note={`Ayah ${at.a} of ${countOf(at.s)}`} />}
        <div className="trans">
          {iconButton("Previous ayah", <PreviousIcon />, () => reader.stepAyah(-1))}
          {play}
          {iconButton("Next ayah", <NextIcon />, () => reader.stepAyah(1))}
        </div>
        {reciterButton}
        {button("Memorize", () => reader.pick(), "key")}
        {options}
      </>
    ) : (
      row(
        reciterButton,
        play,
        <>
          <button
            ref={pageRef}
            type="button"
            className="ib"
            aria-haspopup="menu"
            aria-expanded={menu === "page"}
            aria-label="Page options"
            onClick={() => toggle("page")}
          >
            <span className="aa" aria-hidden="true">
              A<small>a</small>
            </span>
          </button>
          {button("Memorize", () => reader.pick(), "key")}
        </>,
      )
    );
  } else if (mode === "pick") {
    content = beside ? (
      <>
        <Title name={passageName} note="Drag on the page to change" />
        <div className="fld">
          <small>Repeat each step</small>
          {repeats}
        </div>
        <div className="opts">
          <SwitchRow
            label="One ayah at a time"
            on={settings.oneByOne}
            onToggle={() => reader.setOneByOne(!settings.oneByOne)}
          />
        </div>
        {button("Begin", () => reader.begin(), "key")}
        {button("Cancel", () => reader.endSession(), "line")}
      </>
    ) : (
      <>
        <div className="info">
          <Title name={passageName} note="Drag to change" />
          {repeats}
        </div>
        {row(
          button("Cancel", () => reader.endSession()),
          null,
          <>
            <button
              type="button"
              className="tb line"
              aria-pressed={settings.oneByOne}
              onClick={() => reader.setOneByOne(!settings.oneByOne)}
            >
              One by one
            </button>
            {button("Begin", () => reader.begin(), "key")}
          </>,
        )}
      </>
    );
  } else if (mode === "session" && step) {
    const { unit } = step;
    const joined = settings.oneByOne && unit.length > 1;
    const name = unit.length > 1 ? `Ayah ${unit[0]!.a} to ${unit.at(-1)!.a}` : `Ayah ${unit[0]?.a ?? step.a}`;
    const tip =
      hold === "recite"
        ? "Recite aloud. Tap a line if you need a word."
        : hold === "judge"
          ? "How was that?"
          : step.stage === MEMORY
            ? "Listen and check yourself"
            : step.stage === ALONG
              ? step.rep > 1
                ? "Fewer words each time. Recite along."
                : "Recite along"
              : "Listen and look at the page";
    const done = (stage: Stage) => (stage < step.stage ? Infinity : stage > step.stage ? 0 : step.rep - 1);
    const stage = (n: Stage, label: string, of: number) => (
      <li
        key={n}
        className={n === step.stage ? "on" : n < step.stage ? "ok" : ""}
        aria-current={n === step.stage ? "step" : undefined}
      >
        <span>{label}</span>
        <u aria-hidden="true">
          {Array.from({ length: of }, (_, i) => (
            <i key={i} className={i < done(n) ? "d" : ""} />
          ))}
        </u>
      </li>
    );
    // Joining ayat has a single stage, from memory.
    const stages = joined ? null : (
      <ol className="stg">
        {stage(LISTEN, "Listen", settings.times)}
        {stage(ALONG, "Recite along", settings.times)}
        {stage(MEMORY, "From memory", 1)}
      </ol>
    );
    const well = button("I had it", () => reader.judge(true), "key");
    const again = button("Once more", () => reader.judge(false), "line");
    const answer =
      hold === "recite" ? (
        button("Check me", () => reader.check(), "key")
      ) : hold === "judge" ? (
        beside ? (
          <>
            {well}
            {again}
          </>
        ) : (
          <>
            {again}
            {well}
          </>
        )
      ) : null;
    content = beside ? (
      <>
        <Title name={joined ? `${name}, joined` : name} note={tip} live />
        {stages}
        {answer ?? (
          <div className="trans">
            {iconButton("Go back a step", <PreviousIcon />, () => reader.skip(-1))}
            {play}
            {iconButton("Skip this step", <NextIcon />, () => reader.skip(1))}
          </div>
        )}
        {!hold && reciterButton}
        {button("End session", () => reader.endSession(), "line")}
      </>
    ) : (
      <>
        <div className="info col">
          {stages ?? <Title name={`${name}, joined`} />}
          <span className="tip" aria-live="polite">
            {stages && <b>{name}. </b>}
            {tip}
          </span>
        </div>
        {answer
          ? row(
              button("End", () => reader.endSession()),
              null,
              answer,
            )
          : row(
              <>
                {button("End", () => reader.endSession())}
                {reciterButton}
              </>,
              play,
              <>
                {button("Again", () => reader.skip(-1))}
                {button("Skip", () => reader.skip(1), "line")}
              </>,
            )}
      </>
    );
  } else if (mode === "done" && passage) {
    const next = passageAfter(passage, countOf);
    const watched = settings.watch.filter((k) => {
      const [s, a] = k.split(":").map(Number) as [number, number];
      return inPassage(passage, { s, a });
    }).length;
    const note = `Marked on your page${watched ? `. ${watched} ${watched === 1 ? "word" : "words"} to watch, underlined` : ""}`;
    const nextButton =
      next &&
      button(
        `Next: ${next.from.a === next.to.a ? next.from.a : `${next.from.a} to ${next.to.a}`}`,
        () => reader.beginNext(),
        "key",
      );
    const again = button("Again", () => reader.begin(), "line");
    content = beside ? (
      <>
        <Title name={passageName} note={note} live />
        {nextButton}
        {again}
        {button("Done", () => reader.endSession(), "line")}
      </>
    ) : (
      <>
        <div className="info col">
          <Title name={passageName} note={note} live />
        </div>
        {row(
          button("Done", () => reader.endSession()),
          null,
          <>
            {again}
            {nextButton}
          </>,
        )}
      </>
    );
  }

  return (
    <>
      <div ref={boxRef} className="panel" role="group" aria-label="Recitation and page controls">
        {content}
      </div>
      {menu === "reciter" && (
        <Popover anchor={reciterRef} panel={boxRef} beside={beside} onClose={() => setMenu(null)}>
          <div role="menu" aria-label="Reciter">
            {reciters.map((r) => (
              <button
                key={r.id}
                type="button"
                className="mi"
                role="menuitemradio"
                aria-checked={r.id === reciter.id}
                onClick={() => {
                  setMenu(null);
                  reciterRef.current?.focus();
                  onReciter(r);
                }}
              >
                <span>
                  {r.name}
                  <small lang="ar">{r.nameArabic}</small>
                </span>
                <TickIcon />
              </button>
            ))}
          </div>
        </Popover>
      )}
      {menu === "page" && !beside && (
        <Popover anchor={pageRef} panel={boxRef} beside={beside} onClose={() => setMenu(null)}>
          {options}
        </Popover>
      )}
    </>
  );
}

function describe(p: Passage, nameOf: (surah: number) => string): string {
  const from = `${nameOf(p.from.s)} ${p.from.a}`;
  if (p.from.s !== p.to.s) return `${from} to ${nameOf(p.to.s)} ${p.to.a}`;
  return p.from.a === p.to.a ? from : `${from} to ${p.to.a}`;
}

function Title({ name, note, live = false }: { name: string; note?: string; live?: boolean }) {
  return (
    <div className="ttlb" aria-live={live ? "polite" : undefined}>
      <b>{name}</b>
      {note && <span>{note}</span>}
    </div>
  );
}

function SwitchRow({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="swr" role="switch" aria-checked={on} onClick={onToggle}>
      <span>{label}</span>
      <i />
    </button>
  );
}

function PageOptions({
  reader,
  state,
  settings,
  onDone,
}: {
  reader: MushafReader;
  state: ReaderState;
  settings: MushafSettings;
  onDone: () => void;
}) {
  const roomy = window.innerWidth >= 700 && window.innerHeight >= 520;
  return (
    <div className="opts">
      <SwitchRow label="Tajwid colours" on={settings.tajwid} onToggle={() => reader.setTajwid(!settings.tajwid)} />
      <SwitchRow
        label="Cover the words"
        on={state.cover}
        onToggle={() => {
          onDone();
          reader.setCover(!state.cover);
        }}
      />
      {roomy && <SwitchRow label="Larger page" on={settings.large} onToggle={() => reader.setLarge(!settings.large)} />}
    </div>
  );
}

/** A small menu that opens from its own button. */
function Popover({
  anchor,
  panel,
  beside,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  panel: RefObject<HTMLDivElement | null>;
  beside: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = anchor.current?.getBoundingClientRect();
    if (!el || !from) return;
    const width = beside ? from.width + 12 : Math.min(270, window.innerWidth - 24);
    const left = beside ? from.left - 6 : from.left + from.width / 2 - width / 2;
    el.style.width = `${width}px`;
    el.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, left))}px`;
    const height = el.offsetHeight;
    const above = from.bottom + height + 16 > window.innerHeight;
    el.style.top = `${above ? from.top - height - 8 : from.bottom + 8}px`;
    (el.querySelector<HTMLElement>('[aria-checked="true"]') ?? el.querySelector("button"))?.focus({
      preventScroll: true,
    });
  }, [anchor, beside]);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!ref.current?.contains(at) && !panel.current?.contains(at)) onClose();
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose, panel]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      anchor.current?.focus();
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      const items = [...ref.current!.querySelectorAll("button")];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
    }
  };
  return (
    <div ref={ref} className="pop" onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}
