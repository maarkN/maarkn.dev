/**
 * When the projection stays a still image (docs/design/projecao.md): with
 * reduced motion, with data saving, or without WebGL. The first two are known
 * before anything is downloaded; WebGL only when the engine tries a context.
 */
export type StillReason = "reduced-motion" | "save-data" | "no-webgl";

export type Conditions = { reducedMotion: boolean; saveData: boolean; webgl?: boolean };

/** Why the projection is still, or `null` when it may move. Motion first: it also stops the tags' flight. */
export function stillReason({ reducedMotion, saveData, webgl = true }: Conditions): StillReason | null {
  if (reducedMotion) return "reduced-motion";
  if (saveData) return "save-data";
  if (!webgl) return "no-webgl";
  return null;
}

type Browser = {
  matchMedia?: (query: string) => { matches: boolean };
  /** `navigator.connection` is Chromium's, and not in the DOM's types. */
  navigator?: unknown;
};

/** What the browser says, before the engine is downloaded. */
export function conditions(browser: Browser): Conditions {
  const media = (query: string) => {
    try {
      return browser.matchMedia?.(query).matches ?? false;
    } catch {
      return false;
    }
  };
  return {
    reducedMotion: media("(prefers-reduced-motion: reduce)"),
    saveData:
      (browser.navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData === true ||
      media("(prefers-reduced-data: reduce)"),
  };
}
