"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the assistant's panel is open, and the question it was opened
 * with: from the search, which sends the phrase it did not find, or from
 * the button, with none. One for the document, so anything on the page can
 * open it without owning it.
 */
type AssistantState = { open: boolean; question: string | null };

const CLOSED: AssistantState = { open: false, question: null };

let state = CLOSED;
const listeners = new Set<() => void>();

function set(next: AssistantState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAssistant(): AssistantState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => CLOSED,
  );
}

export function openAssistant(question?: string) {
  set({ open: true, question: question?.trim() || state.question });
}

export function closeAssistant() {
  set({ ...state, open: false });
}

/** The question it was opened with, once. */
export function takeQuestion(): string | null {
  const { question } = state;
  if (question) state = { ...state, question: null };
  return question;
}
