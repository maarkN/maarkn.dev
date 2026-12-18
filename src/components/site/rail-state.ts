"use client";

import { useSyncExternalStore } from "react";
import { all, load, NONE, reach, reveal, store, type Found } from "@/lib/site/discovery";
import type { LegacySectionKey as SectionKey } from "@/lib/site/pages";

/**
 * What the rail and the menu at the base show: the sections found, and the one
 * being read. One state for the document, kept in the tab's storage
 * (lib/site/discovery.ts), so the inner pages see what the home found. The
 * server and the first render know nothing: the storage is read after the
 * page is React's, and the rail fills in then.
 */
export type RailState = { found: Found; current: SectionKey | null };

const EMPTY: RailState = { found: NONE, current: null };

let state: RailState = EMPTY;
let loaded = false;
const listeners = new Set<(next: RailState, before: RailState) => void>();

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function snapshot(): RailState {
  if (!loaded) {
    loaded = true;
    state = { ...state, found: load(storage()) };
  }
  return state;
}

function set(next: RailState) {
  if (next.found === state.found && next.current === state.current) return;
  if (next.found !== state.found) store(storage(), next.found);
  const before = state;
  state = next;
  for (const listener of listeners) listener(next, before);
}

/**
 * Every change, with what it was before, as it happens: before React renders
 * it, so the projection can lift a tag from its section while it is still
 * there (src/components/site/stage).
 */
export function onRail(listener: (next: RailState, before: RailState) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const subscribe = (listener: () => void) => onRail(listener);

/** What the rail shows now. */
export const railNow = (): RailState => snapshot();

export function useRail(): RailState {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

const same = (a: Found, b: Found) => a.length === b.length;

/**
 * The visitor is reading `section` (null: the opening, or another page). At
 * the end of the page there is no next section to leave it for: all are found.
 */
export function readSection(section: SectionKey | null, atEnd = false) {
  const current = snapshot();
  const found = atEnd ? all() : section ? reach(current.found, section) : current.found;
  set({ found: same(found, current.found) ? current.found : found, current: section });
}

/** The focus landed on a section of the rail that was not found yet. */
export function revealSection(section: SectionKey) {
  const current = snapshot();
  const found = reveal(current.found, section);
  if (!same(found, current.found)) set({ ...current, found });
}

export function revealAll() {
  set({ ...snapshot(), found: all() });
}

/** For tests: back to a fresh document. */
export function resetRail() {
  state = EMPTY;
  loaded = false;
}
