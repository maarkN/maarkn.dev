"use client";

import { useSyncExternalStore } from "react";
import { WIND } from "@/lib/n1/scenes/race";

/**
 * What the controls of the race share with its scene: the wind of the tunnel
 * and the operation of the benchmark, and the replay of the launch. The
 * controls are small islands inside the server's sections; the stage
 * (race-stage.tsx) listens and paints. Back to the start when the home is
 * left, so it opens again on 180 km/h and the first operation.
 */

type State = { wind: number; measure: number };

const INITIAL: State = { wind: WIND.initial, measure: 0 };
let state: State = INITIAL;
const listeners = new Set<() => void>();
let replay: (() => void) | null = null;

const emit = () => listeners.forEach((listener) => listener());

export function subscribeRace(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const raceState = () => state;

export function setWind(wind: number) {
  if (wind === state.wind) return;
  state = { ...state, wind };
  emit();
}

export function setMeasure(measure: number) {
  if (measure === state.measure) return;
  state = { ...state, measure };
  emit();
}

export function resetRace() {
  state = INITIAL;
  emit();
}

/** The stage says how to launch again; "Repetir largada" asks it. */
export function onReplay(launch: () => void) {
  replay = launch;
  return () => {
    if (replay === launch) replay = null;
  };
}

export const replayLaunch = () => replay?.();

export function useRace<T>(pick: (state: State) => T): T {
  return useSyncExternalStore(
    subscribeRace,
    () => pick(state),
    () => pick(INITIAL),
  );
}
