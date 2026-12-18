"use client";

import { useSyncExternalStore } from "react";
import { loadPart } from "@/components/n1/chrome/load-part";
import type { Radio, Track } from "./engine";

/**
 * The sound of the site (T14): off on every load, the choice not kept. The
 * top's button, the Playlist (group 8) and "Repetir largada" (group 4) read
 * `useSound` and call `toggleSound` and `launchSound`. The engine
 * (./engine.ts) is downloaded on the first click that turns it on; the
 * AudioContext is made in that click, before the download, so browsers that
 * only let a gesture start audio do. It keeps playing between pages (the
 * chrome does not remount) and stops when the tab is hidden; a change of
 * language loads another document, which starts silent.
 */

export type { Track } from "./engine";
export const TRACKS: readonly Track[] = [0, 1];

export type SoundState = {
  status: "off" | "loading" | "on" | "unavailable";
  track: Track;
};

const OFF: SoundState = { status: "off", track: 0 };
let state: SoundState = OFF;
let audio: AudioContext | null = null;
let radio: Radio | null = null;
const listeners = new Set<() => void>();

function set(next: SoundState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSound(): SoundState {
  return useSyncExternalStore(subscribe, () => state, () => OFF);
}

export const soundState = () => state;

function onVisibility() {
  if (document.hidden && state.status === "on") stopSound();
}

/** Silence; the button shows it off. */
export function stopSound() {
  radio?.stop();
  if (state.status !== "off") set({ ...state, status: "off" });
}

/**
 * The button and the Playlist: the track that plays stops; any other starts
 * (one track at a time). Call it from the click itself.
 */
export async function toggleSound(track: Track = state.track) {
  if (state.status === "loading") return;
  if (state.status === "on" && state.track === track) {
    stopSound();
    return;
  }
  try {
    const Context =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) throw new Error("no Web Audio");
    audio ??= new Context();
    // In the click, before anything is awaited.
    const resumed = audio.resume();
    if (!radio) {
      set({ status: "loading", track });
      const engine = await loadPart(() => import("./engine"));
      if (!engine) {
        set({ ...state, status: "off" });
        return;
      }
      radio = engine.createRadio(audio);
      document.addEventListener("visibilitychange", onVisibility);
    }
    await resumed;
    radio.play(track);
    set({ status: "on", track });
  } catch {
    radio?.stop();
    set({ status: "unavailable", track });
  }
}

/** The launch of the car: a rising tone, only when the music is on. */
export function launchSound() {
  if (state.status === "on") radio?.sweep();
}
