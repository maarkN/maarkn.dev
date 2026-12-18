/**
 * The N1 colours that something outside CSS has to paint with: the browser's
 * bar (the boot script, the manifest) and the share cards (src/lib/og.tsx).
 * Copies of the tokens of src/app/n1.css, which only exist in a browser;
 * tokens.test.ts compares them, name by name.
 */
export const N1_COLORS = {
  /** `--deep-2`: the top of every page, where the browser's bar meets it. */
  bar: "#0a0b0d",
  /** `--deep`. */
  deep: "#090a0c",
  /** `--white`. */
  white: "#f6f6f2",
  /** `--text-2`. */
  text2: "#ccced3",
  /** `--text-3`. */
  text3: "#b2b6bd",
  /** `--orange`. */
  orange: "#ff5b1b",
  /** `--ice`. */
  ice: "#81efdc",
  /** `--line`. */
  line: "#ffffff29",
} as const;

/** Which token of n1.css each colour copies. */
export const N1_COLOR_TOKENS: Record<keyof typeof N1_COLORS, string> = {
  bar: "--deep-2",
  deep: "--deep",
  white: "--white",
  text2: "--text-2",
  text3: "--text-3",
  orange: "--orange",
  ice: "--ice",
  line: "--line",
};
