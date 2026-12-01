/**
 * The site's theme (docs/design/fundamentos.md): which themes exist, where the
 * choice is kept and how it is resolved. Independent from the CLI version's
 * palette and font on purpose, in attribute and in storage key.
 *
 * Plain module: the server layout needs the boot script as a string, and the
 * client (src/components/site-theme.tsx) needs the rest.
 */

import { TERMINAL_SEGMENT } from "./terminal/address";

export const SITE_THEMES = ["dusk", "light", "dracula"] as const;
export type SiteTheme = (typeof SITE_THEMES)[number];

export const SITE_THEME_KEY = "maarkn-site-theme";
export const SITE_THEME_ATTR = "data-site-theme";
export const PREFERS_LIGHT = "(prefers-color-scheme: light)";

export function isSiteTheme(value: unknown): value is SiteTheme {
  return (SITE_THEMES as readonly unknown[]).includes(value);
}

/**
 * The two colours a theme is shown by, in a control that offers it: its beam
 * and its page. Copies of `--beam` and `--bg` (site-theme.test.ts compares
 * them): the tokens only exist for the theme that is on.
 */
export const SITE_THEME_SWATCH: Record<SiteTheme, readonly [beam: string, page: string]> = {
  dusk: ["#8ed6f0", "#27303b"],
  light: ["#6238d6", "#dfe4ee"],
  dracula: ["#bd93f9", "#282a36"],
};

/** An unknown or missing choice follows the system; it is never an error. */
export function resolveSiteTheme(saved: unknown, prefersLight: boolean): SiteTheme {
  if (isSiteTheme(saved)) return saved;
  return prefersLight ? "light" : "dusk";
}

/**
 * The colour the browser paints its bar with (`<meta name="theme-color">`): the
 * page of the theme that is on, or the CLI version's page, which both of its
 * palettes share (`--bg` in globals.css; site-theme.test.ts compares them).
 */
export const CLI_PAGE = "#282a36";

export function themeColor(theme: SiteTheme, cli: boolean): string {
  return cli ? CLI_PAGE : SITE_THEME_SWATCH[theme][1];
}

/** Without JavaScript the site follows the system, and so does the bar. */
export const THEME_COLOR_FALLBACK = [
  { media: "(prefers-color-scheme: dark)", color: SITE_THEME_SWATCH.dusk[1] },
  { media: PREFERS_LIGHT, color: SITE_THEME_SWATCH.light[1] },
];

/**
 * The `<meta name="theme-color">` the scripts own, apart from the ones the
 * server renders (the fallback above), which React may render again on a client
 * navigation. It goes first in `<head>`: the browser takes the first one whose
 * media matches, and this one has none.
 */
export const THEME_COLOR_ATTR = "data-theme-color";

/** The CLI version's address, as the boot script tells it before the page exists. */
const CLI_PATH = `^/[^/]+/${TERMINAL_SEGMENT}/?$`;

/**
 * `resolveSiteTheme` as it runs before the first paint. Only reads storage: a
 * visit without a choice keeps following the system, and an unknown value is
 * left alone. Storage and media are guarded apart, so blocking one does not
 * cost the other. Then the browser's bar takes the colour of the page.
 */
export const siteThemeBootScript = `(function(){var t=null,l=false;
try{t=localStorage.getItem(${JSON.stringify(SITE_THEME_KEY)})}catch(e){}
try{l=matchMedia(${JSON.stringify(PREFERS_LIGHT)}).matches}catch(e){}
if(${JSON.stringify(SITE_THEMES)}.indexOf(t)<0){t=l?'light':'dusk'}
document.documentElement.setAttribute(${JSON.stringify(SITE_THEME_ATTR)},t);
try{var h=document.head,m=h.querySelector('meta[${THEME_COLOR_ATTR}]');
if(!m){m=document.createElement('meta');m.name='theme-color';m.setAttribute(${JSON.stringify(THEME_COLOR_ATTR)},'');h.insertBefore(m,h.firstChild)}
m.content=new RegExp(${JSON.stringify(CLI_PATH)}).test(location.pathname)?${JSON.stringify(CLI_PAGE)}:${JSON.stringify(
  Object.fromEntries(SITE_THEMES.map((theme) => [theme, SITE_THEME_SWATCH[theme][1]])),
)}[t]}catch(e){}})();
`;
