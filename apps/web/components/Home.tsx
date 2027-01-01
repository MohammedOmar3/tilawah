"use client";

import {
  compileProgramme,
  type CompiledProgramme,
  type Programme,
  type Stations,
  type Surah,
  type SurahText,
  type SurahTranslation,
} from "@tilawah/contracts";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type GlobeFrame, LazyGlobe } from "@/globe";
import { getConfig, getTranslationId } from "@/lib/config";
import { loadProgramme, loadStations, loadSurahs, loadSurahText, loadTranslation } from "@/lib/data/loaders";
import { createPresencePoller, usePresenceStore } from "@/lib/data/presence";
import { riwayahName } from "@/lib/format";
import { joinFrame, listeningFrame } from "@/lib/layout";
import { type DuaSettings, type MushafSettings, browserStorage, useSettingsStore } from "@/lib/settings";
import { useListeningStore } from "@/lib/sync";
import { linkedStation, neighbour, pickStation, stationSearch } from "@/lib/stations";
import { FADE_OUT_MS, useListening } from "@/lib/use-listening";
import { useStationsNow } from "@/lib/use-stations-now";
import { swipeStep, useSwipe } from "@/lib/use-swipe";
import { combinedRecited } from "@/lib/totals";
import { useNowPlaying } from "@/lib/use-now-playing";
import { useTheme } from "@/lib/use-theme";
import { duasHash, mushafHash, setHash, useHash } from "@/lib/use-hash";
import AyahAnnouncer from "./AyahAnnouncer";
import CountsBar from "./CountsBar";
import Dock from "./Dock";
import JoinView from "./JoinView";
import type { NowInfo } from "./NowCard";
import ReadingBlock from "./ReadingBlock";
import { type Section, SectionLinks, SectionTabs } from "./SectionNav";
import StationCards, { type StationInfo } from "./StationCards";
import { StationPeek, StationToast, SwipeHint } from "./StationSwitch";
import { TogetherLine, type TogetherInfo } from "./Together";
import TopBar from "./TopBar";
import { exposeForTests } from "./test-hooks";

/** The mushaf loads when it is first opened. */
const MushafView = dynamic(() => import("./mushaf/MushafView"), { ssr: false });
/** So do the duas. */
const DuasView = dynamic(() => import("./duas/DuasView"), { ssr: false });
// Closed until a button opens them, so they load after the page itself.
const AboutSheet = dynamic(() => import("./AboutSheet"), { ssr: false });
const MoreSheet = dynamic(() => import("./MoreSheet"), { ssr: false });
const SettingsSheet = dynamic(() => import("./SettingsSheet"), { ssr: false });
const StationsSheet = dynamic(() => import("./StationsSheet"), { ssr: false });

/** How often the all-time figures are recomputed. */
const TOTALS_TICK_MS = 60_000;

/** Prefetch the next surah's text this long before the boundary. */
const PREFETCH_TEXT_MS = 30_000;

/** How long the new reciter's name stays up after a switch. */
const TOAST_MS = 2200;
/** How long the swipe hint shows, the first time. */
const HINT_MS = 5000;

const sameFrame = (a: GlobeFrame | null, b: GlobeFrame) =>
  a !== null && Math.abs(a.cx - b.cx) < 0.5 && Math.abs(a.cy - b.cy) < 0.5 && Math.abs(a.r - b.r) < 0.5;

export default function Home() {
  const [stations, setStations] = useState<Stations | null>(null);
  const [programmes, setProgrammes] = useState<ReadonlyMap<string, Programme>>(new Map());
  /** The station picked on this visit; until then, the one from the link, this device or the default. */
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [surahs, setSurahs] = useState<Surah[] | null>(null);
  const [text, setText] = useState<SurahText | null>(null);
  const [translationDoc, setTranslationDoc] = useState<SurahTranslation | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"settings" | "about" | "stations" | "more" | null>(null);

  const presence = usePresenceStore((s) => s.presence);
  const stale = usePresenceStore((s) => s.stale);
  const status = useListeningStore((s) => s.status);
  const error = useListeningStore((s) => s.error);
  const storedAnon = useListeningStore((s) => s.anon);
  // Decision D4: visible on the globe by default, anonymous is one tap away.
  const [anon, setAnon] = useState(storedAnon);

  // The address says which section is open, so the back button and shared links work.
  const hash = useHash();
  const mushafPlace = mushafHash(hash);
  const duasPlace = duasHash(hash);
  const section: Section = mushafPlace ? "quran" : duasPlace ? "duas" : "live";
  const inQuran = section === "quran";
  const onLive = section === "live";
  const [quranFocus, setQuranFocus] = useState(false);
  const goTo = (to: Section) => {
    if (to === "more") setSheet("more");
    else if (to === "duas") setHash("#duas", true); // from a list, back to the front page
    else if (to !== section) setHash(to === "quran" ? "#quran" : "", true);
  };
  const showPage = useCallback((page: number) => setHash(`#page-${page}`), []);

  const { theme, dark } = useTheme();
  const textScale = useSettingsStore((s) => s.textScale);
  const announce = useSettingsStore((s) => s.announce);
  const translationOn = useSettingsStore((s) => s.translation);
  const settingsLoaded = useSettingsStore((s) => s.loaded);
  const savedStation = useSettingsStore((s) => s.station);
  const mushaf = useSettingsStore((s) => s.mushaf);
  const duas = useSettingsStore((s) => s.duas);
  const swipeHintSeen = useSettingsStore((s) => s.swipeHintSeen);
  const updateSettings = useSettingsStore((s) => s.update);
  const save = useCallback(
    (patch: Parameters<typeof updateSettings>[0]) => updateSettings(patch, browserStorage()),
    [updateSettings],
  );
  const saveMushaf = useCallback(
    (patch: Partial<MushafSettings>) => save({ mushaf: { ...useSettingsStore.getState().mushaf, ...patch } }),
    [save],
  );
  const saveDuas = useCallback(
    (patch: Partial<DuaSettings>) => save({ duas: { ...useSettingsStore.getState().duas, ...patch } }),
    [save],
  );

  // Every station runs on its own clock; the one chosen here is the one heard.
  const compiledById = useMemo(() => {
    const m = new Map<string, CompiledProgramme>();
    for (const [id, p] of programmes) m.set(id, compileProgramme(p));
    return m;
  }, [programmes]);
  const stationId =
    chosenId ??
    (stations && settingsLoaded && typeof window !== "undefined"
      ? pickStation(stations, linkedStation(window.location.search), savedStation || null)
      : null);
  const programme = stationId ? (programmes.get(stationId) ?? null) : null;
  const compiled = stationId ? (compiledById.get(stationId) ?? null) : null;
  const station = stations?.stations.find((s) => s.id === stationId) ?? null;
  const np = useNowPlaying(compiled, surahs);
  const onProgrammeReloaded = useCallback((p: Programme) => {
    setProgrammes((m) => {
      const id = [...m].find(([, q]) => q.reciter.id === p.reciter.id)?.[0];
      return id ? new Map(m).set(id, p) : m;
    });
  }, []);
  const listening = useListening({ surahs, onProgrammeReloaded });

  // All-time figures: recited ones from the clock, listening ones from presence.json.
  // Shown to the minute, so the wall clock is enough; the synced clock stays with the player.
  const [totalsNow, setTotalsNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setTotalsNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, TOTALS_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  // Mohammed's call (2026-12-12): every total is for all stations together.
  const combined =
    compiledById.size > 0 && totalsNow !== null ? combinedRecited([...compiledById.values()], totalsNow) : null;
  const together: TogetherInfo | null = combined
    ? {
        recited: combined.recited,
        recitedSinceMs: combined.sinceMs,
        listening: presence?.totals ?? null,
      }
    : null;

  // Static data and presence polling. Async so a bad config surfaces as a load error.
  useEffect(() => {
    let live = true;
    let stopPoller = () => {};
    const boot = async () => {
      const config = getConfig();
      const poller = createPresencePoller({ apiUrl: config.apiUrl, intervalMs: config.presencePollMs });
      poller.start();
      stopPoller = () => poller.stop();
      if (config.e2e) exposeForTests({ listening });
      const [st, s] = await Promise.all([loadStations(config.stationsUrl), loadSurahs()]);
      // A station whose programme fails to load is left out rather than taking the page down.
      const settled = await Promise.allSettled(
        st.stations.map(async (x) => [x.id, await loadProgramme(x.programme)] as const),
      );
      const loaded = settled.flatMap((r) => (r.status === "fulfilled" ? [r.value] : (console.error(r.reason), [])));
      if (loaded.length === 0) throw new Error("no station programme could be loaded");
      const ok = new Set(loaded.map(([id]) => id));
      const usable = st.stations.filter((x) => ok.has(x.id));
      if (!live) return;
      setStations({
        default: ok.has(st.default) ? st.default : usable[0]!.id,
        stations: usable,
      });
      setProgrammes(new Map(loaded));
      setSurahs(s);
    };
    boot().catch((err: unknown) => {
      console.error(err);
      if (live) setLoadError("The programme could not be loaded. Please reload the page.");
    });
    return () => {
      live = false;
      stopPoller();
    };
  }, [listening]);

  // Remember the choice, and keep the address bar on the station's own link.
  const choose = useCallback(
    (id: string) => {
      setChosenId(id);
      save({ station: id });
      if (stations) {
        const search = stationSearch(window.location.search, id, stations.default);
        if (search !== window.location.search) {
          window.history.replaceState(
            window.history.state,
            "",
            `${window.location.pathname}${search}${window.location.hash}`,
          );
        }
      }
    },
    [save, stations],
  );

  // What every station is reciting now, for the cards, the list and the switch.
  const positions = useStationsNow(compiledById, surahs);
  const stationInfos: StationInfo[] = (stations?.stations ?? []).map((st) => {
    const pos = positions.get(st.id);
    const counted = presence?.stations?.find((x) => x.id === st.id);
    return {
      id: st.id,
      name: st.name,
      short: st.short,
      nameArabic: st.nameArabic,
      surah: pos?.surahInfo ?? null,
      ayah: pos?.ayah ?? null,
      posMs: pos?.posInTrackMs ?? 0,
      durationMs: pos?.durationMs ?? 0,
      next: pos?.next ?? null,
      msToNext: pos?.msToNextTrack ?? 0,
      listeners: counted ? counted.listeners : null,
    };
  });
  const ids = stationInfos.map((x) => x.id);
  const infoOf = (id: string | null) => stationInfos.find((x) => x.id === id) ?? null;

  // Switching while listening: the recitation fades out, the name shows, the new station fades in.
  const [switchTo, setSwitchTo] = useState<{
    id: string;
    leaving: "left" | "right";
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const switchStation = (id: string) => {
    const target = stations?.stations.find((x) => x.id === id);
    const p = programmes.get(id);
    if (!target || !p || !stationId || id === stationId || switchTo) return;
    const leaving = ids.indexOf(id) > ids.indexOf(stationId) ? "left" : "right";
    setSwitchTo({ id, leaving });
    setToast(id);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), FADE_OUT_MS + TOAST_MS);
    listening.switchStation(p, { id, programmeUrl: target.programme }, () => {
      choose(id);
      setSwitchTo(null);
    });
  };
  useEffect(() => () => void (toastTimer.current && clearTimeout(toastTimer.current)), []);

  // Text for the current surah; the next surah's text shortly before the boundary.
  const surahNumber = np?.track.surah ?? null;
  const tracks = compiled?.programme.tracks;
  const nextTrack = tracks && np ? tracks[(np.trackIndex + 1) % tracks.length]! : null;
  const nextSurah = np && nextTrack && np.msToNextTrack < PREFETCH_TEXT_MS ? nextTrack.surah : null;
  useEffect(() => {
    if (surahNumber === null) return;
    let live = true;
    loadSurahText(surahNumber)
      .then((t) => live && setText(t))
      .catch((err: unknown) => console.error(err));
    return () => {
      live = false;
    };
  }, [surahNumber]);
  useEffect(() => {
    if (nextSurah !== null) loadSurahText(nextSurah).catch(() => undefined);
  }, [nextSurah]);

  // The translation follows the text: fetched only while it is switched on.
  const translationId = getTranslationId();
  const wantTranslation = translationId !== "" && translationOn;
  useEffect(() => {
    if (!wantTranslation || surahNumber === null) return;
    let live = true;
    loadTranslation(translationId, surahNumber)
      .then((t) => live && setTranslationDoc(t))
      .catch((err: unknown) => console.error(err));
    return () => {
      live = false;
    };
  }, [wantTranslation, translationId, surahNumber]);
  useEffect(() => {
    if (wantTranslation && nextSurah !== null) loadTranslation(translationId, nextSurah).catch(() => undefined);
  }, [wantTranslation, translationId, nextSurah]);

  const inSession = status !== "idle" && status !== "error";
  const many = ids.length > 1;

  // Sideways swipes on the reading block and the dock move between stations.
  const step = (dir: 1 | -1) => (stationId ? neighbour(ids, stationId, dir) : null);
  const swipe = {
    enabled: inSession && many && !switchTo && onLive,
    onMove: (dx: number) => setDragX(step(dx < 0 ? 1 : -1) ? dx : dx * 0.25), // resist at the ends
    onEnd: (dx: number) => {
      setDragX(0);
      const dir = swipeStep(dx);
      const to = dir ? step(dir) : null;
      if (to) switchStation(to);
    },
    onCancel: () => setDragX(0),
  };
  const readingRef = useRef<HTMLElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  useSwipe(readingRef, swipe);
  useSwipe(dockRef, swipe);

  // ← and → while listening, unless a sheet or a text field has the keys.
  const onArrow = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onArrow.current = (e) => {
      if (!inSession || !many || !onLive || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      if (sheet || (e.target as Element | null)?.closest?.("input, textarea, select, dialog, [role=region]")) return;
      const to = step(e.key === "ArrowRight" ? 1 : -1);
      if (to) switchStation(to);
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onArrow.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The first time someone listens with more than one station, say that swiping switches.
  const hint = inSession && onLive && many && settingsLoaded && !swipeHintSeen;
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => save({ swipeHintSeen: true }), HINT_MS);
    return () => clearTimeout(t);
  }, [hint, save]);
  const ayahs = text && text.surah === surahNumber ? text.ayahs : null;
  // At the opening (ayah 0) the first ayah waits dimmed, and so does its translation.
  const shownAyah = Math.max(1, np?.ayah ?? 0);
  const translationLine =
    wantTranslation && translationDoc && translationDoc.surah === surahNumber
      ? translationDoc.ayahs.find((a) => a.n === shownAyah)
      : undefined;
  const translation =
    translationLine && translationDoc
      ? { text: translationLine.text, source: `${translationDoc.name} translation`, language: translationDoc.language }
      : null;
  const translationToggle =
    translationId !== "" ? { on: translationOn, onChange: (on: boolean) => save({ translation: on }) } : null;
  const now: NowInfo | null = np
    ? {
        surah: np.surah,
        ayah: np.ayah,
        posMs: np.posInTrackMs,
        durationMs: np.track.durationMs,
        reciter: station?.name ?? programme?.reciter.name ?? "",
        riwayah: programme ? riwayahName(programme.reciter.riwayah) : "",
        next: nextTrack ? (surahs?.find((s) => s.number === nextTrack.surah) ?? null) : null,
        msToNext: np.msToNextTrack,
      }
    : null;

  // Where the globe sits: beside or above the join details, or between the
  // reading block and the dock while listening. It glides between the two.
  const joinRef = useRef<HTMLElement>(null);
  const [frame, setFrame] = useState<GlobeFrame | null>(null);
  useEffect(() => {
    if (!onLive) return; // the globe rests where it is
    const compute = () => {
      const v = { width: window.innerWidth, height: window.innerHeight };
      const next = inSession
        ? listeningFrame(
            v,
            readingRef.current?.getBoundingClientRect().bottom ?? 58,
            dockRef.current?.getBoundingClientRect().top ?? v.height,
          )
        : joinFrame(v, joinRef.current?.getBoundingClientRect().top ?? v.height);
      setFrame((f) => (sameFrame(f, next) ? f : next));
    };
    compute();
    const observer = new ResizeObserver(compute);
    for (const el of [readingRef.current, dockRef.current, joinRef.current]) if (el) observer.observe(el);
    window.addEventListener("resize", compute);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", compute);
    };
  }, [inSession, onLive]);

  return (
    <div className="fixed inset-0 overflow-hidden overscroll-none bg-bg text-[15px] leading-normal text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ background: "var(--glow)" }} />
      <div className="absolute inset-0" data-testid="globe-backdrop">
        {presence && <LazyGlobe presence={presence} pulseIntervalMs={getConfig().presencePollMs} frame={frame} resting={!onLive} />}
      </div>

      <TopBar
        presence={
          !onLive ? null : (
            <CountsBar listeners={presence?.listeners ?? null} countries={presence?.countries ?? null} stale={stale} />
          )
        }
        nav={<SectionLinks current={section} onGo={goTo} />}
        onBrand={() => setSheet("more")}
        compact={inQuran}
        dark={dark}
        onToggleTheme={() => save({ theme: dark ? "fajr" : "night" })}
        onOpenSettings={() => setSheet("settings")}
      />

      {mushafPlace ? (
        surahs && stations && settingsLoaded ? (
          <MushafView
            surahs={surahs}
            stations={stations.stations}
            programmes={programmes}
            defaultStation={stations.default}
            settings={mushaf}
            onSettings={saveMushaf}
            dark={dark}
            linkedPage={mushafPlace.page}
            onPage={showPage}
            onFocus={setQuranFocus}
            onPlay={() => {
              if (!inSession) return false;
              listening.leave();
              return true;
            }}
          />
        ) : (
          loadError && (
            <p role="alert" className="absolute inset-0 z-[3] m-0 grid place-content-center text-sm text-danger">
              {loadError}
            </p>
          )
        )
      ) : duasPlace ? (
        settingsLoaded && (
          <DuasView
            place={duasPlace}
            stations={stations?.stations ?? []}
            programmes={programmes}
            reciterId={mushaf.reciter}
            defaultStation={stations?.default ?? ""}
            settings={duas}
            onSettings={saveDuas}
            dark={dark}
            onPlay={() => {
              if (inSession) listening.leave();
            }}
          />
        )
      ) : inSession ? (
        <>
          <ReadingBlock
            ref={readingRef}
            surah={np?.surah ?? null}
            ayah={np?.ayah ?? 0}
            ayahs={ayahs}
            translation={translation}
            textScale={textScale}
            swipeable={many}
            dragX={dragX}
            leaving={switchTo?.leaving ?? null}
          />
          <Dock
            ref={dockRef}
            status={status}
            reciter={now?.reciter ?? ""}
            reciterShort={station?.short}
            stationDots={many && stationId ? { count: ids.length, current: ids.indexOf(stationId) } : null}
            onStations={many ? () => setSheet("stations") : undefined}
            switching={switchTo !== null}
            dragX={dragX}
            ayah={np?.ayah ?? 0}
            ayahCount={np?.surah?.ayahCount ?? 0}
            posMs={np?.posInTrackMs ?? 0}
            durationMs={np?.track.durationMs ?? 0}
            onLeave={listening.leave}
            onAbout={() => setSheet("about")}
            footnote={hint ? <SwipeHint /> : together && <TogetherLine together={together} />}
            translation={translationToggle}
          />
          <AyahAnnouncer enabled={announce} surahName={np?.surah?.nameTransliterated ?? ""} ayah={np?.ayah ?? 0} />
          {many && (
            <>
              <StationPeek
                side="right"
                station={dragX < 0 ? infoOf(step(1)) : null}
                strength={Math.min(1, -dragX / 110)}
              />
              <StationPeek
                side="left"
                station={dragX > 0 ? infoOf(step(-1)) : null}
                strength={Math.min(1, dragX / 110)}
              />
              <StationToast station={infoOf(toast)} show={toast !== null} />
            </>
          )}
        </>
      ) : (
        <JoinView
          ref={joinRef}
          status={status}
          now={now}
          card={
            stationInfos.length > 0 && stationId ? (
              <StationCards stations={stationInfos} selected={stationId} onSelect={choose} />
            ) : undefined
          }
          anon={anon}
          onAnonChange={setAnon}
          disabled={!programme || !station}
          error={loadError ?? (error ? `${error}. Please try again.` : null)}
          together={together}
          onJoin={() => {
            if (!programme || !station) return;
            if (status === "error") listening.leave();
            listening.join(programme, anon, {
              id: station.id,
              programmeUrl: station.programme,
            });
          }}
        />
      )}

      {(inQuran ? !quranFocus : section === "duas" || !inSession) && <SectionTabs current={section} onGo={goTo} />}

      <MoreSheet open={sheet === "more"} onClose={() => setSheet(null)} />
      <SettingsSheet
        open={sheet === "settings"}
        onClose={() => setSheet(null)}
        theme={theme}
        onTheme={(t) => save({ theme: t })}
        textScale={textScale}
        onTextScale={(s) => save({ textScale: s })}
        translation={translationToggle}
        announce={announce}
        onAnnounce={(a) => save({ announce: a })}
        anon={anon}
        onAnon={setAnon}
        listening={inSession}
      />
      <StationsSheet
        open={sheet === "stations"}
        onClose={() => setSheet(null)}
        stations={stationInfos}
        current={stationId ?? ""}
        onPick={(id) => {
          setSheet(null);
          if (inSession) switchStation(id);
          else choose(id);
        }}
      />
      <AboutSheet
        open={sheet === "about"}
        onClose={() => setSheet(null)}
        now={now}
        translationName={translationId !== "" ? (translationDoc?.name ?? null) : null}
        together={together}
      />
    </div>
  );
}
