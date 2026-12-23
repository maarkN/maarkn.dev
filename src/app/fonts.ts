import localFont from "next/font/local";

// Cascadia Code (variable, 200–700), preloaded: the default face of the CLI
// version and of the backoffice, whose layouts are the only importers of this
// module (a font is preloaded on the routes of the layout that imports it).
// The rest of the site draws its small labels with the same file, not
// preloaded (document-fonts.ts), so it leaves the first screen's bandwidth to
// the launch car and the faces of the text. Latin only: every letter printed
// here (en, pt-BR accents included) lives there. The arrows/bullet (→ ● ↗)
// are in no slice and fall back; the block glyph (█, U+2588) sits in the
// box-drawing slice declared in globals.css, fetched once on the first
// `skills` / `neofetch` — nothing extra on the LCP path.
// OFL 1.1 — see ./fonts/CascadiaCode-LICENSE.md.
export const caskaydia = localFont({
  src: "./fonts/CascadiaCode-latin.woff2",
  variable: "--font-caskaydia",
  weight: "200 700",
  display: "swap",
  // next/font can only size-adjust Arial/Times, which are proportional: text
  // set in them wraps differently and shifts on swap. globals.css declares a
  // metric-matched monospace fallback ("Cascadia Code Fallback") instead.
  adjustFontFallback: false,
});
