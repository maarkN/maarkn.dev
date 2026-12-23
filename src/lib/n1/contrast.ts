import { blend, contrast } from "../contrast";
import { readN1Dark, readN1Paper, type N1Tokens } from "./tokens";

/**
 * Every pair of the N1 site that has a minimum (docs/design/fundamentos.md,
 * "N1"), measured from the tokens of src/app/n1.css: each text over each
 * surface it is written on, dark and paper, the focus ring, the edge of a
 * control and the solid fills with their text. Run by scripts/check-contrast.ts
 * next to the backoffice's three themes. Pure but for reading the stylesheet.
 */

export type N1Measure = {
  theme: "n1" | "n1 paper";
  pair: string;
  value: number;
  min: number;
};

const TEXT = 4.5;
/** Icons, the focus ring and the edge of a control (WCAG 1.4.11). */
const NON_TEXT = 3;

/** What the dark site is painted on: the pages of the sections, a window and a field. */
export const DARK_SURFACES = ["--deep", "--deep-0", "--deep-1", "--deep-2", "--panel", "--field"];
/** What is written on them: running text, labels, the menu, the orange and the ice of values. */
export const DARK_TEXT = ["--text", "--text-2", "--text-3", "--nav", "--accent", "--ice"];

export const PAPER_SURFACES = ["--paper"];
/** On paper the orange of text is `--accent`; `--accent-2` is for icons only. */
export const PAPER_TEXT = ["--text", "--text-2", "--text-3", "--nav", "--accent"];
export const PAPER_ICONS = ["--accent-2"];

/** Solid fills and what is written on them, on both surfaces. */
export const FILLS: [fill: string, ink: string][] = [
  ["--orange", "--on-orange"],
  ["--orange-hover", "--on-orange"],
  ["--fill", "--on-fill"],
  ["--note", "--on-note"],
  ["--select", "--on-select"],
];

/** The top once scrolled (`--deep-2` at 96%) is also over paper: the text of the top is read there. */
const TOP_ALPHA = 0xf5 / 255;
const TOP_TEXT = ["--text", "--nav", "--accent"];

function hex(tokens: N1Tokens, name: string): string {
  const value = tokens[name];
  if (!value) throw new Error(`n1.css has no ${name}`);
  return value;
}

/** A colour with alpha (`#rrggbbaa`) as it shows over `under`. */
function over(value: string, under: string): string {
  if (/^#[0-9a-f]{8}$/i.test(value)) return blend(value.slice(0, 7), under, Number.parseInt(value.slice(7), 16) / 255);
  return value;
}

export function auditN1(dark: N1Tokens = readN1Dark(), paper: N1Tokens = readN1Paper()): N1Measure[] {
  const measures: N1Measure[] = [];
  const measure = (theme: N1Measure["theme"], tokens: N1Tokens, ink: string, surface: string, min: number, under?: string) => {
    const ground = under ?? hex(tokens, surface);
    measures.push({
      theme,
      pair: `${ink} on ${surface}`,
      value: contrast(over(hex(tokens, ink), ground), ground),
      min,
    });
  };

  for (const surface of DARK_SURFACES) {
    for (const ink of DARK_TEXT) measure("n1", dark, ink, surface, TEXT);
    measure("n1", dark, "--focus", surface, NON_TEXT);
    measure("n1", dark, "--edge", surface, NON_TEXT);
  }
  for (const surface of PAPER_SURFACES) {
    for (const ink of PAPER_TEXT) measure("n1 paper", paper, ink, surface, TEXT);
    for (const icon of PAPER_ICONS) measure("n1 paper", paper, icon, surface, NON_TEXT);
    measure("n1 paper", paper, "--focus", surface, NON_TEXT);
    measure("n1 paper", paper, "--edge", surface, NON_TEXT);
  }
  for (const [theme, tokens] of [["n1", dark], ["n1 paper", paper]] as const) {
    for (const [fill, ink] of FILLS) measure(theme, tokens, ink, fill, TEXT);
  }
  // The top keeps the dark tokens: it is an island over whatever section is under it.
  const top = blend(hex(dark, "--deep-2"), hex(paper, "--paper"), TOP_ALPHA);
  for (const ink of TOP_TEXT) measure("n1 paper", dark, ink, "the scrolled top", TEXT, top);
  measure("n1 paper", dark, "--focus", "the scrolled top", NON_TEXT, top);
  return measures;
}

export const failsN1 = ({ value, min }: N1Measure) => value < min;
