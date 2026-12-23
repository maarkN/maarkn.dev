"use client";

import { useEffect } from "react";
import { notify } from "@/components/n1/kit/notice";

/**
 * A part of the page downloaded when it is opened (the search, the sound, and
 * later the demos and the Rádio) that does not arrive: the network dropped,
 * or the chunk belongs to a build that is gone (T18, spec `site-delivery`).
 * Every such `import()` goes through `loadPart`: on failure it shows a notice
 * in the page's language with "Recarregar", resolves to `null`, and keeps
 * nothing, so the control that asked can try again. It never reloads by
 * itself.
 */

export type PartLabels = { text: string; reload: string };

let labels: PartLabels | null = null;

/** The words of the notice, from the dictionary; the chrome sets them once. */
export function usePartLabels(words: PartLabels) {
  useEffect(() => {
    labels = words;
  }, [words]);
}

/** For tests and for a caller without the chrome. */
export function setPartLabels(words: PartLabels | null) {
  labels = words;
}

export async function loadPart<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch {
    if (labels) notify(labels.text, { action: { label: labels.reload, run: () => window.location.reload() } });
    return null;
  }
}
