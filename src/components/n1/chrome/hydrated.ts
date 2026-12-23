"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * False in the server's HTML and while hydrating, true after: what only works
 * with JavaScript (sound, search, the Rádio, the footer's motion button)
 * waits for it, so it never shows as if it worked.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
