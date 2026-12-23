import localFont from "next/font/local";

/*
 * The faces of N1, the public site's look (docs/design/fundamentos.md, "N1").
 * Apart from fonts.ts and site-fonts.ts on purpose: next/font preloads every
 * face of the module a layout imports, and neither the CLI version nor the
 * backoffice may download these. The mono of N1 is Cascadia Code, which the
 * [lang] layout names without preloading it (`--font-caskaydia`,
 * document-fonts.ts): it only draws small labels (D28).
 *
 * `display: "block"` (D29): the text in these faces waits for them, so the
 * first paint, with the CSS inlined in the HTML (`experimental.inlineCss`,
 * next.config.ts), is already drawn in Anton and Space Grotesk. With
 * `optional` the stylesheets arrived before the faces and the whole page was
 * drawn in the fallbacks for the visit. Both are on the first screen (the
 * name, the support line), so both are preloaded.
 *
 * The wait has an end: past the browser's block period (about 3 s in
 * Chrome), and at once when a file fails, the text is drawn in the
 * metric-matched fallbacks of n1.css ("Anton Fallback" and its kin, "Space
 * Grotesk Fallback"), and the face takes their place when it arrives. The
 * page is laid out in them from the first paint, while that text is still
 * invisible. They have the face's width and its line box: nothing is cut,
 * the name of the opening keeps its place (`n1:fontes atrasadas`,
 * `n1:fontes substitutas`), and the lines nearly always break where they
 * will with the face. A paragraph that takes a line more or less in the
 * fallback moves what is below it when the face arrives (`n1:fontes
 * atrasadas nas páginas`).
 *
 * `adjustFontFallback: false` because next/font can only scale Arial,
 * measured on lowercase: for Anton, always in capitals, its Arial came out
 * 28% wider than the face and cut the name of the opening.
 *
 * Latin subsets of the prototype's files; how they were made and the OFL 1.1
 * are in ./fonts/Anton-LICENSE.md and ./fonts/SpaceGrotesk-LICENSE.md.
 */

/** Titles, always in capitals. One weight. */
const anton = localFont({
  src: "./fonts/Anton-latin.woff2",
  variable: "--font-anton",
  weight: "400",
  display: "block",
  adjustFontFallback: false,
});

/** Text, buttons and forms: the weight axis, 300 to 700. */
const space = localFont({
  src: "./fonts/SpaceGrotesk-latin.woff2",
  variable: "--font-space",
  weight: "300 700",
  display: "block",
  adjustFontFallback: false,
});

/** Goes on the same element as `n1-root`. */
export const n1FontVars = `${anton.variable} ${space.variable}`;
