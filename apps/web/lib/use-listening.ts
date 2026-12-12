"use client";

import type { Programme, Surah } from "@tilawah/contracts";
import { useEffect, useState } from "react";
import { createAudioPool, type AudioPool } from "./audio-unlock";
import { getConfig } from "./config";
import { loadProgramme, loadTimings } from "./data/loaders";
import { fadeVolume, type Fade } from "./fade";
import {
  createListeningSession,
  probeOutputLatencyMs,
  useListeningStore,
  type ListeningSession,
  type MediaMetadataInit,
} from "./sync";

/** How long the old station fades out, and the new one fades in, when switching. */
export const FADE_OUT_MS = 600;
export const FADE_IN_MS = 900;
/** If the new station has not started playing by then, its volume comes up anyway. */
const FADE_IN_GIVE_UP_MS = 8000;

export interface StationRef {
  id: string;
  programmeUrl: string;
}

export interface Listening {
  /** Call synchronously from the Join click handler (a user gesture). */
  join(programme: Programme, anon: boolean, station: StationRef): void;
  /**
   * While listening: fade out, move to another station (a new socket on its
   * clock), fade back in. Calls `onDone` once the old station is gone.
   */
  switchStation(programme: Programme, station: StationRef, onDone?: () => void): void;
  leave(): void;
  /** The two audio elements the player uses, once joined (diagnostics and e2e). */
  audioElements(): readonly HTMLAudioElement[];
  outputLatencyMs(): number;
}

interface ControllerHooks {
  surahs: () => readonly Surah[] | null;
  onProgrammeReloaded: (programme: Programme) => void;
}

function setMediaMetadata({ title, artist }: MediaMetadataInit): void {
  if (typeof navigator === "undefined" || !navigator.mediaSession || typeof MediaMetadata === "undefined") return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title,
    artist,
    album: "Tilawah",
    artwork: [
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
  });
}

function createListeningController(): Listening & {
  configure(hooks: ControllerHooks): void;
} {
  let hooks: ControllerHooks = {
    surahs: () => null,
    onProgrammeReloaded: () => undefined,
  };
  let pool: AudioPool<HTMLAudioElement> | null = null;
  let session: ListeningSession | null = null;
  let current: {
    programme: Programme;
    anon: boolean;
    station: StationRef;
  } | null = null;
  let latencyMs = 0;
  const triedVersions = new Set<string>();
  let fade: Fade | null = null;
  let fadeInWatch: (() => void) | null = null;
  let pendingSwitch: {
    programme: Programme;
    station: StationRef;
    onDone?: () => void;
  } | null = null;

  const elements = () => pool?.elements ?? [];
  const stopFades = () => {
    fade?.cancel();
    fade = null;
    fadeInWatch?.();
    fadeInWatch = null;
  };
  const fadeTo = (to: number, ms: number) => {
    fade?.cancel();
    fade = fadeVolume(elements(), to, ms, window);
    return fade.done;
  };

  /** Bring the volume up once the new station is actually playing. */
  const fadeInWhenPlaying = () => {
    const timer = setTimeout(() => done(), FADE_IN_GIVE_UP_MS);
    const unsub = useListeningStore.subscribe((st) => {
      if (st.status === "playing") done();
    });
    const done = () => {
      clearTimeout(timer);
      unsub();
      fadeInWatch = null;
      void fadeTo(1, FADE_IN_MS);
    };
    fadeInWatch = () => {
      clearTimeout(timer);
      unsub();
    };
  };

  const start = (programme: Programme, anon: boolean, station: StationRef) => {
    const config = getConfig();
    current = { programme, anon, station };
    const s = createListeningSession({
      programme,
      wsUrl: config.wsUrl,
      anon,
      station: station.id,
      loadTimings,
      rateMax: config.rateNudgeMax,
      outputLatencyMs: latencyMs,
      setMediaMetadata,
      surahName: (n) => {
        const name = hooks.surahs()?.find((x) => x.number === n)?.nameTransliterated;
        return name ? `Surah ${name}` : `Surah ${n}`;
      },
      onProgrammeChanged: (version) => void reload(s, version, station.programmeUrl),
      deps: { createAudio: () => pool!.createAudio() },
    });
    session = s;
    s.join();
  };

  /**
   * The server runs a different programme: fetch it fresh and restart on it.
   * The page already has user activation and the elements are unlocked.
   */
  const reload = async (s: ListeningSession, version: string, programmeUrl: string) => {
    if (triedVersions.has(version)) return;
    triedVersions.add(version);
    try {
      const next = await loadProgramme(`${programmeUrl}?v=${encodeURIComponent(version)}`);
      if (!current || session !== s || next.version === current.programme.version) return;
      s.leave();
      hooks.onProgrammeReloaded(next);
      start(next, current.anon, current.station);
    } catch {
      /* keep playing the programme we have */
    }
  };

  return {
    configure(h) {
      hooks = h;
    },
    join(programme, anon, station) {
      if (session) return;
      // Everything up to the socket connect runs synchronously inside the click.
      pool ??= createAudioPool(2, () => new Audio());
      pool.unlock();
      for (const el of pool.elements) el.volume = 1;
      latencyMs = probeOutputLatencyMs();
      start(programme, anon, station);
    },
    switchStation(programme, station, onDone) {
      if (!session || !current) return;
      // A second swipe during the fade replaces the first: the latest choice wins.
      const fadingOut = pendingSwitch !== null;
      pendingSwitch = { programme, station, onDone };
      if (fadingOut) return;
      stopFades();
      void fadeTo(0, FADE_OUT_MS).then(() => {
        const next = pendingSwitch;
        pendingSwitch = null;
        if (!next || !session || !current) return;
        // The elements stay unlocked by the first Join, so no new gesture is needed.
        const anon = current.anon;
        session.leave();
        session = null;
        start(next.programme, anon, next.station);
        fadeInWhenPlaying();
        next.onDone?.();
      });
    },
    leave() {
      pendingSwitch = null;
      stopFades();
      for (const el of elements()) el.volume = 1;
      session?.leave();
      session = null;
      current = null;
    },
    audioElements: () => pool?.elements ?? [],
    outputLatencyMs: () => latencyMs,
  };
}

/** Owns the listening session behind the Join / Leave buttons. */
export function useListening(options: {
  surahs: readonly Surah[] | null;
  onProgrammeReloaded?: (programme: Programme) => void;
}): Listening {
  const [controller] = useState(createListeningController);
  const { surahs, onProgrammeReloaded } = options;
  useEffect(() => {
    controller.configure({ surahs: () => surahs, onProgrammeReloaded: (p) => onProgrammeReloaded?.(p) });
  }, [controller, surahs, onProgrammeReloaded]);
  useEffect(() => () => controller.leave(), [controller]);
  return controller;
}
