import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The tokens of src/app/n1.css, for what measures or compares them (the token
 * test, the contrast audit of scripts/check-contrast.ts). Not for the app:
 * there they are CSS variables.
 */

const N1_CSS = join(process.cwd(), "src", "app", "n1.css");

export type N1Tokens = Record<string, string>;

/** One rule: the at-rules around it, outermost first, its selector and declarations. */
export type N1Block = { at: string[]; selector: string; declarations: N1Tokens };

/** A small reader for the CSS of n1.css: rules inside any depth of at-rules. */
export function readN1Blocks(css = readFileSync(N1_CSS, "utf8")): N1Block[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks: N1Block[] = [];
  const at: string[] = [];
  let prelude = "";
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "{") {
      const selector = prelude.trim().replace(/\s+/g, " ");
      prelude = "";
      if (selector.startsWith("@")) {
        at.push(selector);
        continue;
      }
      const end = source.indexOf("}", i);
      const declarations: N1Tokens = {};
      for (const declaration of source.slice(i + 1, end).split(";")) {
        const colon = declaration.indexOf(":");
        if (colon > 0) declarations[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim().replace(/\s+/g, " ");
      }
      blocks.push({ at: [...at], selector, declarations });
      i = end;
    } else if (char === "}") {
      at.pop();
    } else if (char === ";") {
      prelude = ""; // `@import …;`
    } else {
      prelude += char;
    }
  }
  return blocks;
}

const customProperties = (declarations: N1Tokens): N1Tokens =>
  Object.fromEntries(Object.entries(declarations).filter(([name]) => name.startsWith("--")));

const find = (blocks: N1Block[], selector: string) => {
  const block = blocks.find((b) => b.at.length === 0 && b.selector === selector);
  if (!block) throw new Error(`n1.css has no "${selector}" block`);
  return customProperties(block.declarations);
};

export const PAPER_SELECTOR = '.n1-root [data-surface="paper"]';
export const LAYOUT_SELECTOR = ":is(:root:has(.n1-root:not(.n1-island)), .n1-root)";

/** The tokens of the dark surface, the site's default, without media queries. */
export function readN1Dark(blocks = readN1Blocks()): N1Tokens {
  return find(blocks, ".n1-root");
}

/** Only what the paper surface declares again. */
export function readN1PaperOverrides(blocks = readN1Blocks()): N1Tokens {
  return find(blocks, PAPER_SELECTOR);
}

/** The tokens as they are read inside a paper section. */
export function readN1Paper(blocks = readN1Blocks()): N1Tokens {
  return { ...readN1Dark(blocks), ...readN1PaperOverrides(blocks) };
}

/** The layout tokens (`--gutter`, `--head`, `--max`) at the widest screen. */
export function readN1Layout(blocks = readN1Blocks()): N1Tokens {
  return find(blocks, LAYOUT_SELECTOR);
}
