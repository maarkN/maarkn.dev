import localFont from "next/font/local";

/*
 * The faces of N1, the public site's look (docs/design/fundamentos.md, "N1").
 * Apart from fonts.ts and site-fonts.ts on purpose: next/font preloads every
 * face of the module a layout imports, and neither the CLI version nor the
 * backoffice may download these. The mono of N1 is Cascadia Code, which the
 * [lang] layout names without preloading it (`--font-caskaydia`,
 * document-fonts.ts): it only draws small labels (D28).
 *
 * `display: "optional"`, as the faces of the site before N1: one that misses
 * the first paint waits for the next page load, so nothing moves when it
 * arrives. Both are on the first screen (the name, the support line), so both
 * are preloaded.
 *
 * A page drawn without them (a slow connection, a face that arrives after the
 * first paint, a blocked file) uses the metric-matched fallbacks of n1.css
 * ("Anton Fallback" and its kin, "Space Grotesk Fallback"), so it wraps as it
 * will with them. `adjustFontFallback: false` because next/font can only scale
 * Arial, measured on lowercase: for Anton, always in capitals, its Arial came
 * out 28% wider than the face and cut the name of the opening.
 *
 * Latin subsets of the prototype's files; how they were made and the OFL 1.1
 * are in ./fonts/Anton-LICENSE.md and ./fonts/SpaceGrotesk-LICENSE.md.
 */

/** Titles, always in capitals. One weight. */
const anton = localFont({
  src: "./fonts/Anton-latin.woff2",
  variable: "--font-anton",
  weight: "400",
  display: "optional",
  adjustFontFallback: false,
});

/** Text, buttons and forms: the weight axis, 300 to 700. */
const space = localFont({
  src: "./fonts/SpaceGrotesk-latin.woff2",
  variable: "--font-space",
  weight: "300 700",
  display: "optional",
  adjustFontFallback: false,
});

/** Goes on the same element as `n1-root`. */
export const n1FontVars = `${anton.variable} ${space.variable}`;
