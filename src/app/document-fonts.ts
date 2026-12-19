import localFont from "next/font/local";

/**
 * The faces every page under `[lang]` names on <html>: Cascadia Code, not
 * preloaded, and DaddyTimeMono, the CLI version's alternative.
 *
 * Cascadia Code is the file of fonts.ts, declared again without the preload:
 * on the site it only draws small labels, and a preloaded 41 kB font took the
 * first screen's bandwidth from the launch car, the home's LCP (D28). The CLI
 * version, where it is the whole screen, sets its own preloaded declaration
 * over this one ((terminal)/layout.tsx, `[data-terminal-route]` in
 * globals.css). The two declarations are two files for the browser: going from
 * the site to the CLI version downloads it again.
 */
// Its own name: next/font names the family after the constant, and two
// declarations of one family would be one face for the browser.
const caskaydiaLabels = localFont({
  src: "./fonts/CascadiaCode-latin.woff2",
  variable: "--font-caskaydia",
  weight: "200 700",
  display: "swap",
  preload: false,
  // Metric-matched monospace fallback in globals.css ("Cascadia Code Fallback").
  adjustFontFallback: false,
});

// Alternative face, opt-in via data-font="daddytime". Not preloaded so it is
// only fetched once the visitor actually switches to it. Stays on <html>: the
// terminal probes it there (src/lib/terminal/system-commands.tsx).
// OFL 1.1 — see ./fonts/DaddyTimeMono-LICENSE.md.
const daddytime = localFont({
  src: "./fonts/DaddyTimeMono.otf",
  variable: "--font-daddytime",
  weight: "400",
  display: "swap",
  preload: false,
});

/** Class list that exposes both font variables on <html>. */
export const documentFontVars = `${caskaydiaLabels.variable} ${daddytime.variable}`;
