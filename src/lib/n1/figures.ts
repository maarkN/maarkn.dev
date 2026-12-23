/**
 * The width of a figure set in Anton, the face of the big numbers (`Numbers`,
 * src/components/n1/pages/cover.tsx), in em and without letter-spacing.
 *
 * The figure's box takes this width whichever face draws it. With
 * `display: block` (n1-fonts.ts, D29) the page is laid out in the fallback
 * until Anton arrives, and the fallback's figures are not Anton's: its "+" is
 * 1,032 units in Impact against 728 in Anton. A box that followed the face
 * grew or shrank when Anton arrived, and the label beside it moved and broke
 * into another number of lines.
 *
 * The advances are Anton's own, from src/app/fonts/Anton-latin.woff2 (2,048
 * units per em, no kerning between these glyphs); src/app/n1-fonts.test.ts
 * reads them from the file. `null` when a character is not in the table: the
 * box then follows the face, as before.
 */
export const ANTON_UNITS = 2048;

export const ANTON_ADVANCES: Readonly<Record<string, number>> = {
  "0": 1012,
  "1": 677,
  "2": 1012,
  "3": 1012,
  "4": 1012,
  "5": 1012,
  "6": 1012,
  "7": 1012,
  "8": 1012,
  "9": 1012,
  "+": 728,
};

export function antonWidth(text: string): number | null {
  let units = 0;
  for (const char of text) {
    const advance = ANTON_ADVANCES[char];
    if (advance === undefined) return null;
    units += advance;
  }
  return text ? units / ANTON_UNITS : null;
}
