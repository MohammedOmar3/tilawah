"use client";

import type { Programme, Station } from "@tilawah/contracts";
import type { Dua, DuaFeeling } from "@tilawah/contracts/duas";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORY_GROUPS,
  type Collection,
  type DuaSet,
  FEELING_NAMES,
  PATHS,
  POPULAR,
  PROPHETS,
  arrange,
  categoryId,
  countOf,
  feelingId,
  prophetId,
} from "@/lib/duas/collection";
import { loadDuas } from "@/lib/duas/data";
import { createSearch } from "@/lib/duas/search";
import type { DuaSettings } from "@/lib/settings";
import { setHash } from "@/lib/use-hash";
import DayScene from "./DayScene";
import DuaReader from "./DuaReader";
import { fontClasses } from "./fonts";
import { BackIcon, CloseIcon, SavedIcon, SearchIcon } from "./icons";
import type { DuaReciter } from "./use-recitation";
import "./duas.css";

export interface DuasViewProps {
  /** The list and the dua in the address. */
  place: { set: string | null; dua: string | null };
  stations: readonly Station[];
  programmes: ReadonlyMap<string, Programme>;
  /** The reciter chosen in the mushaf; empty = the default station's. */
  reciterId: string;
  defaultStation: string;
  settings: DuaSettings;
  onSettings: (patch: Partial<DuaSettings>) => void;
  dark: boolean;
  /** A recitation is starting, so the live one must end. */
  onPlay: () => void;
}

const SAVED = "saved";
/** The dua whose opening words close a reading: "Our Lord, accept this from us". */
const CLOSING = { dua: "accept-from-us", words: 3 };

const goToSet = (id: string) => setHash(`#duas/${id}`, true);
const plain = (arabic: string) => arabic.replace(/ ۝ /g, " ");

/** What is being read: a list that was opened here, or a single dua from a link. */
interface Reading {
  name: string;
  duas: readonly Dua[];
}

/** The duas: found by search, by the time of day, by feeling, by prophet or by subject, and read one by one. */
export default function DuasView(props: DuasViewProps) {
  const { place, settings, onSettings, dark } = props;
  const [collection, setCollection] = useState<Collection | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  /** The list under the reader, which stays where it was while a dua is open. */
  const [setId, setSetId] = useState(place.set);
  if (place.dua === null && place.set !== setId) {
    setSetId(place.set);
    if (place.set !== null) setQuery("");
  }

  useEffect(() => {
    let live = true;
    loadDuas().then(
      (duas) => live && setCollection(arrange(duas)),
      (err: unknown) => {
        console.error(err);
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  const { stations, programmes, reciterId, defaultStation } = props;
  const reciter = useMemo<DuaReciter | null>(() => {
    const byReciter = [...programmes.values()].find((p) => p.reciter.id === reciterId);
    const programme = byReciter ?? programmes.get(defaultStation);
    if (!programme) return null;
    const audio = new Map(programme.tracks.map((t) => [t.surah, t.audio]));
    const station = stations.find((s) => programmes.get(s.id) === programme);
    return {
      id: programme.reciter.id,
      name: station?.name ?? programme.reciter.name,
      audio: (surah) => audio.get(surah) ?? null,
    };
  }, [stations, programmes, reciterId, defaultStation]);

  // Results follow the typing without holding it up.
  const search = useMemo(() => collection && createSearch(collection.duas), [collection]);
  const asked = useDeferredValue(query.trim());
  const found = useMemo(() => (search && asked ? search(asked) : null), [search, asked]);

  const saved: DuaSet | null = collection && {
    id: SAVED,
    name: "Saved",
    note: "",
    duas: settings.saved.flatMap((id) => collection.byId.get(id) ?? []),
    guided: false,
  };
  const set: DuaSet | null = found
    ? { id: "search", name: found.length ? `“${asked}”` : "Nothing found", note: "", duas: found, guided: false }
    : setId === SAVED
      ? saved
      : (collection?.sets.get(setId ?? "") ?? null);

  // Each list opens at its top; going back to the front page returns to where it was.
  const scrollRef = useRef<HTMLElement>(null);
  const frontScroll = useRef(0);
  const shown = set ? (found ? `search ${asked}` : set.id) : "";
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = shown ? 0 : frontScroll.current;
  }, [shown]);

  /** Whether the address before this dua was ours, so that closing it can simply go back. */
  const openedHere = useRef(false);
  const read = (name: string, duas: readonly Dua[], first = duas[0]) => {
    if (!first) return;
    setReading({ name, duas });
    openedHere.current = true;
    setHash(`#dua/${first.id}`, true);
  };
  const close = () => {
    if (openedHere.current) window.history.back();
    else setHash("#duas");
    openedHere.current = false;
  };
  const single = place.dua === null ? null : (collection?.byId.get(place.dua) ?? null);
  const open: Reading | null =
    single && reading?.duas.some((d) => d.id === single.id) ? reading : single && { name: single.title, duas: [single] };

  return (
    <div className={`duas ${fontClasses}`} data-dark={dark || undefined} data-view={set ? "list" : "front"}>
      <main
        ref={scrollRef}
        className="scroller"
        aria-label="Duas"
        onScroll={(e) => {
          if (!shown) frontScroll.current = e.currentTarget.scrollTop;
        }}
      >
        <section className="ask">
          <h2 className="title">What would you like to ask for?</h2>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              (document.activeElement as HTMLElement | null)?.blur(); // the phone's keyboard makes room for the results
            }}
          >
            <SearchIcon />
            <input
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              aria-label="Search the duas"
              placeholder="Anxiety, exams, parents, رزق"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" aria-label="Clear the search" onClick={() => setQuery("")}>
                <CloseIcon />
              </button>
            )}
          </form>
          <div className="popular" role="group" aria-label="Often searched">
            {POPULAR.map((p) => (
              <button key={p} type="button" onClick={() => setQuery(p)}>
                {p}
              </button>
            ))}
          </div>
        </section>
        <p className="sr-only" role="status">
          {found ? countOf(found.length) : ""}
        </p>

        {!collection && (
          <p className="wait" role={failed ? "alert" : undefined}>
            {failed ? "The duas did not load. " : "Opening the duas…"}
            {failed && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  setFailed(false);
                  setAttempt(attempt + 1);
                }}
              >
                Try again
              </button>
            )}
          </p>
        )}
        {collection &&
          (set ? (
            <DuaList
              key={shown}
              set={set}
              query={found ? asked : null}
              savedCount={saved!.duas.length}
              onBack={() => {
                setQuery("");
                setHash("#duas", true);
              }}
              onRead={(duas, first) => read(set.name, duas, first)}
            />
          ) : (
            <Front collection={collection} dark={dark} savedCount={saved!.duas.length} onRead={(s) => read(s.name, s.duas)} />
          ))}
      </main>

      {collection && open && (
        <DuaReader
          key={open.duas === reading?.duas ? "list" : open.name}
          name={open.name}
          duas={open.duas}
          first={place.dua!}
          closing={collection.byId.get(CLOSING.dua)!.arabic.split(" ").slice(0, CLOSING.words).join(" ")}
          settings={settings}
          onSettings={onSettings}
          reciter={reciter}
          onTurn={(id) => setHash(`#dua/${id}`)}
          onClose={close}
          onPlay={props.onPlay}
        />
      )}
    </div>
  );
}

function SavedLink({ count }: { count: number }) {
  return (
    <button type="button" className="saved-link" onClick={() => goToSet(SAVED)}>
      <SavedIcon />
      <span>Saved{count > 0 && ` ${count}`}</span>
    </button>
  );
}

interface FrontProps {
  collection: Collection;
  dark: boolean;
  savedCount: number;
  onRead: (set: DuaSet) => void;
}

function Front({ collection, dark, savedCount, onRead }: FrontProps) {
  const sizeOf = (id: string) => collection.sets.get(id)!.duas.length;
  const quran = collection.duas.filter((d) => d.quran).length;
  return (
    <>
      <DayScene collection={collection} dark={dark} onRead={onRead} onList={(s) => goToSet(s.id)} />

      <section className="band feelings">
        <h2>What is in your heart?</h2>
        <div>
          {(Object.entries(FEELING_NAMES) as [DuaFeeling, string][]).map(([f, name]) => (
            <button key={f} type="button" onClick={() => goToSet(feelingId(f))}>
              {name.charAt(0).toUpperCase() + name.slice(1)}
            </button>
          ))}
        </div>
      </section>

      <section className="band prophets">
        <h2>What the prophets asked for</h2>
        <ArchFill />
        <div className="arches" role="group" aria-label="Prophets">
          {PROPHETS.map(({ name, arabic }) => (
            <button key={name} type="button" onClick={() => goToSet(prophetId(name))}>
              <Arch />
              <span>
                <b lang="ar" dir="rtl">
                  {arabic}
                </b>
                <strong>{collection.sets.get(prophetId(name))!.name}</strong>
                <small>{countOf(sizeOf(prophetId(name)))}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="band">
        <h2>In order, start to finish</h2>
        <div className="paths">
          {PATHS.map((p) => (
            <button key={p.id} type="button" onClick={() => goToSet(p.id)}>
              <strong>{p.name}</strong>
              <span>{p.note}</span>
              <span className="beads" role="img" aria-label={countOf(sizeOf(p.id))}>
                {Array.from({ length: sizeOf(p.id) }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="band">
        <div className="heading">
          <h2>Every dua</h2>
          <SavedLink count={savedCount} />
        </div>
        <div className="index">
          {CATEGORY_GROUPS.map((g) => (
            <div key={g.name}>
              <h3>{g.name}</h3>
              {g.categories.map(([c, name]) => (
                <button key={c} type="button" onClick={() => goToSet(categoryId(c))}>
                  {name}
                  <i aria-hidden="true" />
                  <span>{sizeOf(categoryId(c))}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </section>

      <footer className="band credits">
        <p>
          {collection.duas.length} duas: {quran} from the Quran and {collection.duas.length - quran} from the hadith and the
          early Muslims. Quran text: Tanzil. Quran meanings: Rowwad Translation Center,{" "}
          <a href="https://quranenc.com">QuranEnc.com</a>, version 1.0.22. Hadith grades: al-Albani unless named. Hadith
          meanings and transliteration: Tilawah.
        </p>
      </footer>
    </>
  );
}

/** The arches' fill, drawn once for all of them. */
function ArchFill() {
  return (
    <svg className="fill" aria-hidden="true">
      <linearGradient id="duas-arch" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="var(--d-arch-top)" />
        <stop offset="1" stopColor="var(--d-arch-foot)" />
      </linearGradient>
    </svg>
  );
}

function Arch() {
  return (
    <svg viewBox="0 0 172 252" preserveAspectRatio="none" aria-hidden="true">
      <path
        className="outer"
        d="M1 251V96C1 58 32 40 60 24 72 17 81 10 86 1 91 10 100 17 112 24 140 40 171 58 171 96V251Z"
      />
      <path
        className="inner"
        d="M11 241V99C11 65 38 49 65 34 75 28 82 22 86 15 90 22 97 28 107 34 134 49 161 65 161 99V241Z"
      />
    </svg>
  );
}

interface DuaListProps {
  set: DuaSet;
  /** What was searched for, when this is a search. */
  query: string | null;
  savedCount: number;
  onBack: () => void;
  onRead: (duas: readonly Dua[], first?: Dua) => void;
}

const SOURCES = ["all", "quran", "hadith"] as const;

function DuaList({ set, query, savedCount, onBack, onRead }: DuaListProps) {
  const [source, setSource] = useState<(typeof SOURCES)[number]>("all");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const searching = query !== null;
  useEffect(() => {
    if (!searching) headingRef.current?.focus({ preventScroll: true });
  }, [searching]);

  const quran = set.duas.filter((d) => d.quran).length;
  const sizes = { all: set.duas.length, quran, hadith: set.duas.length - quran };
  const mixed = !set.guided && quran > 0 && sizes.hadith > 0;
  // Unsaving can empty the source that was picked.
  const picked = mixed ? source : "all";
  const duas = picked === "all" ? set.duas : set.duas.filter((d) => (picked === "quran") === (d.quran !== undefined));

  return (
    <section className="band list">
      <div className="heading">
        <button type="button" className="back" onClick={onBack}>
          <BackIcon />
          All duas
        </button>
        {set.id !== SAVED && <SavedLink count={savedCount} />}
      </div>
      <div className="list-top">
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            {set.name}
          </h2>
          {set.duas.length > 0 && (
            <p>
              {set.note} {countOf(set.duas.length)}.
            </p>
          )}
        </div>
        <div className="list-tools">
          {mixed && (
            <div className="sources" role="group" aria-label="Source">
              {SOURCES.map((s) => (
                <button key={s} type="button" aria-pressed={picked === s} onClick={() => setSource(s)}>
                  {s === "all" ? "All" : `${s === "quran" ? "Quran" : "Hadith"} ${sizes[s]}`}
                </button>
              ))}
            </div>
          )}
          {duas.length > 0 && (
            <button type="button" className="go" onClick={() => onRead(duas)}>
              {set.guided ? "Begin" : "Read one by one"}
            </button>
          )}
        </div>
      </div>
      <ol>
        {duas.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => onRead(duas, d)}>
              <span>
                <strong>{d.title}</strong>
                <span className="meaning">{d.meaning}</span>
                <small>
                  {d.quran && <b>Quran </b>}
                  {[d.reference, d.quran?.by, d.times > 1 && `${d.times} times`].filter(Boolean).join(" · ")}
                </small>
              </span>
              <span className={d.quran ? "arabic quran" : "arabic"} lang="ar" dir="rtl">
                {plain(d.arabic)}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {duas.length === 0 && (
        <p className="none">
          {searching
            ? `No dua matches “${query}”. Try one simple word, such as fear, money or sleep, or the first words of the dua.`
            : "Nothing saved yet. Tap Save under any dua to keep it here, on this device."}
        </p>
      )}
    </section>
  );
}
