/**
 * Contrast of the site and of the backoffice.
 *
 * The site (N1, one look): every text over every surface it is written on, dark
 * and paper, the focus ring, the edge of a control and the solid fills, read
 * from src/app/n1.css (src/lib/n1/contrast.ts).
 *
 * The three themes of src/app/site.css, which the backoffice wears: every text
 * over every surface it appears on, the edges of the holograms, and the pair of
 * chart series (contrast, lightness, and distance for colour-blind readers);
 * and every pair of the backoffice's own vocabulary (src/app/admin/admin.css).
 *
 *   pnpm exec tsx scripts/check-contrast.ts            (also inside `pnpm lint`)
 *   pnpm exec tsx scripts/check-contrast.ts --verbose  (every pair)
 *
 * The colours are read from the stylesheets, not typed here. Exits 1 and lists
 * each pair below its minimum.
 */
import { auditAdmin, readAdminTokens } from "../src/lib/admin/contrast-audit";
import { auditN1 } from "../src/lib/n1/contrast";
import { SITE_THEMES } from "../src/lib/site-theme";
import { readFills, readPalettes } from "../src/lib/site-tokens";
import { auditTheme, fails } from "../src/lib/theme-audit";

type Row = { theme: string; pair: string; value: number; min: number; max?: number };

const verbose = process.argv.includes("--verbose");
const palettes = readPalettes();
const fills = readFills();
const admin = readAdminTokens();
const measures: Row[] = [
  ...auditN1(),
  ...SITE_THEMES.flatMap((theme) => [
    ...auditTheme(theme, palettes[theme], fills),
    ...auditAdmin(theme, palettes[theme], admin),
  ]),
];
const failed = measures.filter((row) => fails(row as Parameters<typeof fails>[0]));

const line = ({ theme, pair, value, min, max }: Row) =>
  `${theme.padEnd(8)} ${pair.padEnd(62)} ${value.toFixed(2).padStart(6)}  (${
    max === undefined ? `min ${min}` : `${min} to ${max}`
  })`;

if (verbose) console.log(measures.map(line).join("\n"));

if (failed.length > 0) {
  console.error(`check-contrast: ${failed.length} of ${measures.length} pairs out of range\n${failed.map(line).join("\n")}`);
  process.exit(1);
}

const closest = measures
  .filter(({ max }) => max === undefined)
  .reduce((a, b) => (b.value / b.min < a.value / a.min ? b : a));
const n1 = measures.filter(({ theme }) => theme.startsWith("n1")).length;
console.log(
  `check-contrast: ${measures.length} pairs (${n1} of N1, the rest in ${SITE_THEMES.length} themes), all in range; closest: ${line(closest).replace(/\s+/g, " ")}`,
);
