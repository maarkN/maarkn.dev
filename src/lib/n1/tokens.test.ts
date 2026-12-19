import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { N1_COLOR_TOKENS, N1_COLORS } from "./colors";
import {
  LAYOUT_SELECTOR,
  PAPER_SELECTOR,
  readN1Blocks,
  readN1Dark,
  readN1Layout,
  readN1PaperOverrides,
  type N1Tokens,
} from "./tokens";

type Table = { header: string[]; rows: Record<string, string[]> };

/** The tables of the "N1" section of docs/design/fundamentos.md, by their first column. */
function designTables(): Table[] {
  const doc = readFileSync("docs/design/fundamentos.md", "utf8");
  const start = doc.indexOf("## N1");
  const section = doc.slice(start, doc.indexOf("\n## ", start + 1));
  const tables: Table[] = [];
  let table: Table | null = null;
  for (const line of section.split("\n")) {
    if (!line.startsWith("|")) {
      table = null;
      continue;
    }
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (!table) {
      table = { header: cells, rows: {} };
      tables.push(table);
    } else if (!/^-+$/.test(cells[0])) {
      const name = cells[0].replace(/`/g, "");
      table.rows[name] = cells.slice(1).map((cell) => cell.replace(/^`|`$/g, ""));
    }
  }
  return tables;
}

const table = (first: string) => designTables().find(({ header }) => header[1] === first)!;

describe("the N1 tokens", () => {
  it("are the colours of the table of fundamentos.md, dark and on paper", () => {
    const colours = table("Escuro");
    const dark = readN1Dark();
    const paper = readN1PaperOverrides();
    const darkColours = Object.fromEntries(Object.entries(dark).filter(([, value]) => value.startsWith("#")));
    expect(Object.fromEntries(Object.entries(colours.rows).map(([name, [value]]) => [name, value]))).toEqual(darkColours);
    const onPaper = Object.entries(colours.rows).filter(([, [, value]]) => value !== "—");
    expect(Object.fromEntries(onPaper.map(([name, [, value]]) => [name, value]))).toEqual(paper);
  });

  it("are the measures, faces, curves and layers of the table, at the widest screen", () => {
    const rest = table("Valor");
    const dark = readN1Dark();
    const others: N1Tokens = {
      ...readN1Layout(),
      ...Object.fromEntries(Object.entries(dark).filter(([, value]) => !value.startsWith("#"))),
    };
    expect(Object.fromEntries(Object.entries(rest.rows).map(([name, [value]]) => [name, value]))).toEqual(others);
  });

  it("only exist where an N1 screen is: every token is declared under .n1-root", () => {
    for (const { selector, declarations } of readN1Blocks()) {
      if (!Object.keys(declarations).some((name) => name.startsWith("--"))) continue;
      const alternatives = selector.startsWith(":is(") ? selector.slice(4, -1).split(", ") : selector.split(", ");
      for (const alternative of alternatives) expect(alternative, selector).toMatch(/\.n1-root/);
      expect(selector).not.toMatch(/data-site-theme|data-theme\b|data-font|\.site-root/);
    }
  });

  it("leave the document alone but for the layout and what paints outside the page", () => {
    for (const { selector, declarations } of readN1Blocks()) {
      if (!selector.includes(":root")) continue;
      for (const name of Object.keys(declarations)) {
        if (name.startsWith("--")) {
          expect(selector, name).toBe(LAYOUT_SELECTOR);
          expect(["--gutter", "--head", "--max"]).toContain(name);
        }
      }
      // An island (the top, the foot, the backoffice's preview) does not paint the document.
      if (selector.includes(":has(.n1-root")) expect(selector).toMatch(/:has\(\.n1-root(:not\(\.n1-island\)|\))/);
    }
    expect(readN1Blocks().some((block) => block.selector === PAPER_SELECTOR)).toBe(true);
  });

  it("follow one switch for reduced motion, the attribute of the boot script", () => {
    const css = readFileSync("src/app/n1.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/prefers-reduced-motion/);
    // The rule that stops every animation and transition reaches the root's
    // own pseudo-elements too: an island can be the control (the Rádio's ping).
    const stop = css.split("}").find((rule) => /animation: none !important/.test(rule) && /\.n1-root \*/.test(rule));
    const selectors = stop!.split("{")[0]!.split(",").map((selector) => selector.trim());
    for (const target of [".n1-root", ".n1-root::before", ".n1-root::after", ".n1-root *", ".n1-root *::before", ".n1-root *::after"]) {
      expect(selectors).toContain(`:root[data-motion="reduce"] ${target}`);
    }
  });

  it("put every block on paper, also one the reveal still holds below the screen", () => {
    const css = readFileSync("src/app/n1.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toMatch(/\.n1-root \[data-enter\] \{\s*opacity: 1 !important;\s*transform: none !important;/);
  });

  it("make a window the dark surface, also one opened from a paper section", () => {
    const blocks = readN1Blocks();
    const onPaper = blocks.find((block) => block.at.length === 0 && block.selector === `${PAPER_SELECTOR} dialog`);
    expect(onPaper, "a window on paper").toBeDefined();
    const dark = readN1Dark(blocks);
    const tokens = Object.fromEntries(Object.entries(onPaper!.declarations).filter(([name]) => name.startsWith("--")));
    // Every token the paper declares again, back to its dark value.
    expect(Object.keys(tokens).sort()).toEqual(Object.keys(readN1PaperOverrides(blocks)).sort());
    for (const [name, value] of Object.entries(tokens)) expect(value, name).toBe(dark[name]);
    expect(onPaper!.declarations["color-scheme"]).toBe("dark");
  });

  it("hold a scene's animations away from the screen only where scripts set `data-near`, never on paper", () => {
    const paused = readN1Blocks().filter((block) => /animation-play-state/.test(Object.keys(block.declarations).join()));
    expect(paused.length).toBeGreaterThan(0);
    for (const block of paused) {
      if (block.selector.includes("[data-scene]")) expect(block.at, block.selector).toEqual(["@media screen and (scripting: enabled)"]);
    }
    const print = readN1Blocks().filter((block) => block.at.includes("@media print"));
    const still = print.find((block) => block.declarations.animation === "none !important");
    expect(still?.selector.split(", ")).toEqual([".n1-root", ".n1-root *", ".n1-root *::before", ".n1-root *::after"]);
  });

  it("change pages with their transitions only on an N1 page, not in the backoffice's preview", () => {
    const transitions = readN1Blocks().filter((block) => block.selector.includes("::view-transition"));
    expect(transitions.length).toBeGreaterThan(10);
    for (const { selector } of transitions) {
      for (const alternative of selector.split(", ")) {
        expect(alternative).toMatch(/^:root(\[data-motion="reduce"\])?:has\(\.n1-root:not\(\.n1-island\)\)::view-transition/);
      }
    }
  });

  it("are what the TypeScript side paints with (the bar, the share cards)", () => {
    const dark = readN1Dark();
    for (const [key, token] of Object.entries(N1_COLOR_TOKENS)) {
      expect(N1_COLORS[key as keyof typeof N1_COLORS], token).toBe(dark[token]);
    }
  });
});
