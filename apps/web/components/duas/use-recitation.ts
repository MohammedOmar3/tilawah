"use client";

import type { Dua } from "@tilawah/contracts/duas";
import { useCallback, useEffect, useRef, useState } from "react";
import { SILENT_WAV } from "@/lib/audio-unlock";
import { type Clip, clipOf, heardAt } from "@/lib/duas/passage";
import { loadWordTimings } from "@/lib/mushaf/data";

export interface DuaReciter {
  id: string;
  name: string;
  /** The recording of a surah, or null when there is none. */
  audio(surah: number): string | null;
}

export interface Recitation {
  /** The dua being recited. */
  id: string;
  /** The word being heard, as "ayah:word"; null until the first. */
  word: string | null;
}

/** A word's sound runs on a little after the time it ends. */
const TAIL_MS = 100;

/** Resolves once the element knows its length, so that it can be moved. */
function ready(audio: HTMLAudioElement): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = new AbortController();
    const { signal } = stop;
    audio.addEventListener("loadedmetadata", () => (stop.abort(), resolve()), { signal });
    audio.addEventListener("error", () => (stop.abort(), reject(new Error(`cannot play ${audio.src}`))), { signal });
  });
}

/** Recites a Quran dua from the recording of its surah, and says which word is heard. */
export function useRecitation(reciter: DuaReciter | null, onPlay: () => void) {
  const [now, setNow] = useState<Recitation | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** Changes with every start and stop, so that a slow start can tell it was overtaken. */
  const turn = useRef(0);
  const cleanUp = useRef<() => void>(() => {});

  const stop = useCallback(() => {
    turn.current++;
    cleanUp.current();
    cleanUp.current = () => {};
    audioRef.current?.pause();
    setNow(null);
  }, []);

  useEffect(
    () => () => {
      stop();
      const audio = audioRef.current;
      audio?.removeAttribute("src");
      audio?.load();
    },
    [stop],
  );

  const follow = (audio: HTMLAudioElement, id: string, clip: Clip) => {
    let frame = 0;
    let shown = -1;
    const look = () => {
      const ms = audio.currentTime * 1000;
      if (ms >= clip.endMs + TAIL_MS || audio.ended) return stop();
      const i = heardAt(clip, ms);
      if (i !== shown) {
        shown = i;
        setNow({ id, word: clip.words[i]?.key ?? null });
      }
    };
    const step = () => {
      frame = requestAnimationFrame(step);
      look();
    };
    // Frames stop in a hidden tab; the recording must still end where the dua does.
    audio.addEventListener("timeupdate", look);
    cleanUp.current = () => {
      cancelAnimationFrame(frame);
      audio.removeEventListener("timeupdate", look);
    };
    frame = requestAnimationFrame(step);
  };

  const start = async (dua: Dua) => {
    const source = dua.quran && reciter?.audio(dua.quran.surah);
    if (!dua.quran || !reciter || !source) return;
    stop();
    setFailed(null);
    onPlay();
    const mine = turn.current;
    // iOS only plays sound on an element that a tap started, so it plays silence while the recording is fetched.
    const audio = (audioRef.current ??= new Audio());
    audio.src = SILENT_WAV;
    audio.play().catch(() => undefined);
    setNow({ id: dua.id, word: null });
    try {
      const { ayahs } = await loadWordTimings(reciter.id, dua.quran.surah);
      if (mine !== turn.current) return;
      const clip = clipOf(dua.quran, ayahs);
      const known = ready(audio);
      audio.src = source;
      await known;
      if (mine !== turn.current) return;
      audio.currentTime = clip.startMs / 1000;
      await audio.play();
      if (mine === turn.current) follow(audio, dua.id, clip);
    } catch (err) {
      if (mine !== turn.current) return;
      console.error(err);
      stop();
      setFailed(dua.id);
    }
  };

  return { now, failed, start, stop };
}
