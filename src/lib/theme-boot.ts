import { anchoredBootScript } from "./n1/anchored";
import { n1BootScript } from "./n1/motion-preference";
import { smoothBootScript } from "./n1/smooth-scroll";

/** Storage keys of the CLI version's palette and font. */
export const THEME_KEY = "maarkn-theme";
export const FONT_KEY = "maarkn-font";

/* The CLI version: applies palette + font before first paint and migrates
   legacy values (dark|dev → soft, light → classic). */
const cliBootScript = `
(function(){var d=document.documentElement;try{
  var t=localStorage.getItem('${THEME_KEY}');
  if(t!=='soft'&&t!=='classic'){t=(t==='light')?'classic':'soft';localStorage.setItem('${THEME_KEY}',t);}
  var f=localStorage.getItem('${FONT_KEY}');
  if(f!=='caskaydia'&&f!=='daddytime'){f='caskaydia';}
  d.setAttribute('data-theme',t);d.setAttribute('data-font',f);
}catch(e){d.setAttribute('data-theme','soft');d.setAttribute('data-font','caskaydia');}})();
`;

/**
 * The single inline script of the site: the CLI version's palette and font,
 * then N1's reduced motion and the browser's bar, then the mark of a load at
 * a section of the home (src/lib/n1/anchored.ts) and the smooth scroll that
 * starts once the page has loaded (src/lib/n1/smooth-scroll.ts), each in its
 * own scope.
 * `[lang]/layout.tsx` renders it as a plain <script> at the top of <body>,
 * which the parser runs before anything is painted. The site has one look, so
 * a theme saved by the old site is left in storage, unread here: it is the
 * backoffice's, whose layout runs `siteThemeBootScript` (src/lib/site-theme.ts).
 */
export const themeBootScript = cliBootScript + n1BootScript + anchoredBootScript + smoothBootScript;
