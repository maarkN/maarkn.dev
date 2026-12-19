"use client";

import { useSyncExternalStore } from "react";

/*
 * Whether the Rádio is open, and the question it was opened with: from the
 * search, which sends the phrase it did not find, or none, from the button.
 * One for the document, so anything on the page opens it without owning it.
 * This is all the Rádio that the page carries before it is opened: the
 * window comes with `import()` (chrome/radio-trigger.tsx).
 */

type RadioState = { open: boolean; question: string | null };

const CLOSED: RadioState = { open: false, question: null };

let state = CLOSED;
const listeners = new Set<() => void>();

function set(next: RadioState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRadio(): RadioState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => CLOSED,
  );
}

/** Opens the Rádio; with a question, the Rádio asks it at once. */
export function openRadio(question?: string) {
  set({ open: true, question: question?.trim() || state.question });
}

export function closeRadio() {
  set({ ...state, open: false });
}

/** The question it was opened with, once. */
export function takeQuestion(): string | null {
  const { question } = state;
  if (question) state = { ...state, question: null };
  return question;
}
