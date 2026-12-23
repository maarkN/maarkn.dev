import { readdirSync, readFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { ANTON_ADVANCES, ANTON_UNITS, antonWidth } from "@/lib/n1/figures";
import { readN1Dark } from "@/lib/n1/tokens";
import nextConfig from "../../next.config";

/* next/font is a compiler transform: here it only records what each face asks for. */
const requested = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock("next/font/local", () => ({
  default: (options: Record<string, unknown>) => {
    requested.push(options);
    return { variable: `face-${requested.length}`, className: "", style: {} };
  },
}));

await import("./n1-fonts");

/* ── the files ──────────────────────────────────────────────────────────── */

/** The table tags a WOFF2 directory names by index (WOFF2 spec, 5.1). */
const KNOWN_TAGS =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill"
    .split(" ")
    .map((tag) => tag.replace("_", " "));

/** The tables of a WOFF2 file, by tag; `head` and `hhea` are never transformed. */
function woff2Tables(path: string): Map<string, Buffer> {
  const file = readFileSync(path);
  expect(file.toString("latin1", 0, 4)).toBe("wOF2");
  const count = file.readUInt16BE(12);
  const compressed = file.readUInt32BE(20);
  let at = 48;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = file[at++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error(`${path}: bad UIntBase128`);
  };
  const entries: { tag: string; length: number }[] = [];
  for (let i = 0; i < count; i++) {
    const flags = file[at++];
    let tag = KNOWN_TAGS[flags & 0x3f];
    if ((flags & 0x3f) === 63) {
      tag = file.toString("latin1", at, at + 4);
      at += 4;
    }
    const length = base128();
    const transformed = tag === "glyf" || tag === "loca" ? flags >> 6 === 0 : flags >> 6 !== 0;
    entries.push({ tag, length: transformed ? base128() : length });
  }
  const data = brotliDecompressSync(file.subarray(at, at + compressed));
  const tables = new Map<string, Buffer>();
  let offset = 0;
  for (const { tag, length } of entries) {
    tables.set(tag, data.subarray(offset, offset + length));
    offset += length;
  }
  return tables;
}

/** The line box a face asks for, in em: what the browser reads from `hhea`. */
function lineBox(path: string) {
  const tables = woff2Tables(path);
  const head = tables.get("head")!;
  expect(head.readUInt32BE(12), `${path}: head's magic number`).toBe(0x5f0f3cf5);
  const em = head.readUInt16BE(18);
  const hhea = tables.get("hhea")!;
  return { ascent: hhea.readInt16BE(4) / em, descent: -hhea.readInt16BE(6) / em, gap: hhea.readInt16BE(8) / em };
}

/**
 * The advance width of each character of a face, in its units: `cmap` (the
 * format 4 subtable, for the BMP) gives the glyph, `hmtx` its advance.
 */
function advances(path: string, chars: string) {
  const tables = woff2Tables(path);
  const cmap = tables.get("cmap")!;
  let table = -1;
  for (let i = 0, count = cmap.readUInt16BE(2); i < count; i++) {
    const offset = cmap.readUInt32BE(4 + i * 8 + 4);
    if (cmap.readUInt16BE(offset) === 4) table = offset;
  }
  expect(table, `${path}: a format 4 cmap`).toBeGreaterThan(-1);
  const segments = cmap.readUInt16BE(table + 6) / 2;
  const ends = table + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const ranges = deltas + segments * 2;
  const glyph = (code: number) => {
    for (let i = 0; i < segments; i++) {
      if (code > cmap.readUInt16BE(ends + i * 2)) continue;
      const start = cmap.readUInt16BE(starts + i * 2);
      if (code < start) return 0;
      const delta = cmap.readInt16BE(deltas + i * 2);
      const range = cmap.readUInt16BE(ranges + i * 2);
      if (range === 0) return (code + delta) & 0xffff;
      const id = cmap.readUInt16BE(ranges + i * 2 + range + (code - start) * 2);
      return id === 0 ? 0 : (id + delta) & 0xffff;
    }
    return 0;
  };
  const metrics = tables.get("hhea")!.readUInt16BE(34);
  const hmtx = tables.get("hmtx")!;
  const units = tables.get("head")!.readUInt16BE(18);
  return {
    units,
    widths: Object.fromEntries(
      [...chars].map((char) => {
        const id = glyph(char.codePointAt(0)!);
        expect(id, `${path}: a glyph for ${char}`).toBeGreaterThan(0);
        return [char, hmtx.readUInt16BE(Math.min(id, metrics - 1) * 4)];
      }),
    ),
  };
}

const ANTON = lineBox("src/app/fonts/Anton-latin.woff2");
const SPACE = lineBox("src/app/fonts/SpaceGrotesk-latin.woff2");

/* ── n1.css ─────────────────────────────────────────────────────────────── */

type Face = Record<string, string>;

const FACES: Face[] = [
  ...readFileSync("src/app/n1.css", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/@font-face\s*\{([^}]*)\}/g),
].map(([, body]) =>
  Object.fromEntries(
    body
      .split(";")
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => {
        const colon = declaration.indexOf(":");
        return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim().replace(/\s+/g, " ")];
      }),
  ),
);

const percent = (value: string) => {
  expect(value).toMatch(/^\d+(\.\d+)?%$/);
  return parseFloat(value) / 100;
};

/** The families of a token, in order, without quotes. */
const stack = (token: string) =>
  readN1Dark()
    [token].split(",")
    .map((family) => family.trim().replace(/^"|"$/g, ""));

const facesOf = (family: string) => FACES.filter((face) => face["font-family"] === `"${family}"`);

/** Size-adjust scales the overrides too: what is left is the web face's box. */
function expectBox(face: Face, box: { ascent: number; descent: number }) {
  const scale = percent(face["size-adjust"]);
  const label = `${face["font-family"]} ${face["font-weight"] ?? ""}`;
  expect(percent(face["ascent-override"]) * scale, `${label}: ascent`).toBeCloseTo(box.ascent, 3);
  expect(percent(face["descent-override"]) * scale, `${label}: descent`).toBeCloseTo(box.descent, 3);
  expect(face["line-gap-override"], `${label}: line gap`).toBe("0%");
}

describe("the faces of N1", () => {
  it("ask next/font for no fallback: the metric-matched ones of n1.css come right after them", () => {
    // next/font's would come first in the variable and always win (Arial is everywhere).
    expect(requested).toHaveLength(2);
    for (const options of requested) {
      expect(options.adjustFontFallback).toBe(false);
      expect(options.preload).not.toBe(false);
    }
  });

  it("are waited for, with the CSS in the HTML (D29)", () => {
    // The text waits for the face, and nothing else holds the first paint: no stylesheet to fetch.
    for (const options of requested) expect(options.display).toBe("block");
    expect(nextConfig.experimental?.inlineCss).toBe(true);
    // With the CSS in each segment's prefetch, the career's `[slug]` (about 2.06 kB gzip) sat at
    // the default 2,048 bytes Next folds into a child, and the router asked for files that did
    // not exist. Inlining stays on: without it, a link back to the first page keeps its `#hash`.
    expect(nextConfig.experimental?.prefetchInlining).toEqual({ maxSize: 4096 });
  });

  it("are each followed by fallbacks that download nothing, then a generic family", () => {
    for (const [token, variable] of [
      ["--face-display", "var(--font-anton)"],
      ["--face-text", "var(--font-space)"],
    ]) {
      const families = stack(token);
      expect(families[0], token).toBe(variable);
      expect(families.at(-1), token).toBe("sans-serif");
      const fallbacks = families.slice(1, -1);
      expect(fallbacks.length, token).toBeGreaterThan(0);
      for (const family of fallbacks) {
        expect(facesOf(family), family).not.toHaveLength(0);
        for (const face of facesOf(family)) expect(face.src, family).toMatch(/^local\("[^"]+"\)(, local\("[^"]+"\))*$/);
      }
    }
  });

  it("have Anton's box in every fallback of the display face, at its one weight", () => {
    const families = stack("--face-display").slice(1, -1);
    expect(families).toEqual(["Anton Fallback", "Anton Narrow Fallback", "Anton Arial Fallback"]);
    for (const family of families) {
      const [face, ...more] = facesOf(family);
      expect(more, family).toHaveLength(0);
      // No weight: the one face answers every weight, as Anton's single one does.
      expect(face["font-weight"], family).toBeUndefined();
      expectBox(face, ANTON);
    }
  });

  it("have Space Grotesk's box in every fallback of the text face, one face per range from 300 to 700", () => {
    const families = stack("--face-text").slice(1, -1);
    expect(families).toEqual(["Space Grotesk Fallback", "Space Grotesk Arial Fallback"]);
    for (const family of families) {
      // A real face for each weight the site sets, never a synthesised bold.
      const faces = facesOf(family);
      const ranges = faces.map((face) => face["font-weight"].split(" ").map(Number)).sort(([a], [b]) => a - b);
      expect(ranges[0][0], family).toBe(300);
      expect(ranges.at(-1)![1], family).toBe(700);
      for (let i = 1; i < ranges.length; i++) expect(ranges[i][0], `${family}: no gap, no overlap`).toBe(ranges[i - 1][1] + 1);
      for (const face of faces) expectBox(face, SPACE);
    }
  });

  it("measure text in em, never in `ch`, which follows the fallback's narrower \"0\" and holds the face back", () => {
    const sheets = [
      "src/app/n1.css",
      ...readdirSync("src/components/n1", { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".css"))
        .map((file) => `src/components/n1/${file}`),
    ];
    const tokens = readN1Dark();
    for (const sheet of sheets) {
      const css = readFileSync(sheet, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      // Not even a digit cell: Chrome keeps a face whose `ch` it reads in its block period until
      // the file arrives, past the 3 s after which the fallback should draw (race.module.css, `.speed`).
      const measures = [...css.matchAll(/[\w-]+:[^;{}]*\b\d+(\.\d+)?ch\b[^;{}]*/g)].map(([declaration]) => declaration.trim());
      expect(measures, sheet).toEqual([]);
      for (const [, weight] of css.matchAll(/var\(--ch-(\d+)\)/g)) expect(tokens[`--ch-${weight}`], `${sheet}: --ch-${weight}`).toMatch(/^0\.64\d+em$/);
    }
  });

  it("read the files the site serves", () => {
    // Anton: 2409 / 674 units of 2048; Space Grotesk: 984 / 292 of 1000.
    expect(ANTON).toEqual({ ascent: 2409 / 2048, descent: 674 / 2048, gap: 0 });
    expect(SPACE).toEqual({ ascent: 0.984, descent: 0.292, gap: 0 });
  });

  it("give a big number's box its width in Anton, from the file (figures.ts)", () => {
    // The box of a figure does not follow the face that draws it: Impact's "+" is 1,032 units
    // where Anton's is 728, and the label beside a box that followed it moved when Anton arrived.
    const anton = advances("src/app/fonts/Anton-latin.woff2", Object.keys(ANTON_ADVANCES).join(""));
    expect(anton.units).toBe(ANTON_UNITS);
    expect(anton.widths).toEqual(ANTON_ADVANCES);
    expect(antonWidth("20+")).toBeCloseTo((1012 * 2 + 728) / 2048, 6);
    expect(antonWidth("4")).toBeCloseTo(1012 / 2048, 6);
    // Outside the table, the box follows the face, as before.
    expect(antonWidth("≈60%")).toBeNull();
    expect(antonWidth("")).toBeNull();
  });
});
