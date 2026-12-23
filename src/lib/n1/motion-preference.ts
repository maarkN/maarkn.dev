import { TERMINAL_SEGMENT } from "@/lib/terminal/address";
import { CLI_PAGE, THEME_COLOR_ATTR } from "@/lib/site-theme";
import { N1_COLORS } from "./colors";

/**
 * Reduced motion on the N1 site: one attribute on <html>, `data-motion`, that
 * every N1 stylesheet and the motion engine read (docs/design/fundamentos.md,
 * "N1"). The boot script writes it before the first paint; the footer's button
 * changes it (`setMotionPreference`, src/components/n1/kit/motion-preference.ts).
 */

export const MOTION_KEY = "maarkn-motion";
export const MOTION_ATTR = "data-motion";
/** Set by a choice made in this visit, so the system no longer moves it even when storage is blocked. */
export const MOTION_CHOICE_ATTR = "data-motion-choice";
export const PREFERS_REDUCED = "(prefers-reduced-motion: reduce)";

export const MOTION_CHOICES = ["reduce", "full"] as const;
export type MotionChoice = (typeof MOTION_CHOICES)[number];

export function isMotionChoice(value: unknown): value is MotionChoice {
  return MOTION_CHOICES.includes(value as MotionChoice);
}

/** A saved choice wins over the system both ways; without one (or with one it does not know), the system. */
export function resolveMotion(saved: unknown, systemReduces: boolean): MotionChoice {
  if (isMotionChoice(saved)) return saved;
  return systemReduces ? "reduce" : "full";
}

/** The colour of the browser's bar: the top of N1, or the CLI version's page on its address. */
export const N1_BAR = N1_COLORS.bar;

/** The CLI version's address, as the boot script tells it before the page exists. */
const CLI_PATH = `^/[^/]+/${TERMINAL_SEGMENT}/?$`;

/**
 * `resolveMotion` as it runs before the first paint, then the browser's bar.
 * Storage and media are guarded apart, so blocking one does not cost the
 * other. `full` is the absence of the attribute: what CSS reads is only
 * `[data-motion="reduce"]`, so a page without JavaScript moves as its system
 * lets it (n1.css has no other switch, and a page without the script has no
 * motion engine either). While nothing was chosen, a change of the system's
 * preference is followed.
 */
export const n1BootScript = `(function(){var d=document.documentElement,k=${JSON.stringify(MOTION_KEY)},q=null;
function saved(){try{return localStorage.getItem(k)}catch(e){return null}}
function put(reduce){if(reduce){d.setAttribute(${JSON.stringify(MOTION_ATTR)},'reduce')}else{d.removeAttribute(${JSON.stringify(MOTION_ATTR)})}}
function apply(){var s=saved();put(s==='reduce'||(s!=='full'&&!!(q&&q.matches)))}
try{q=matchMedia(${JSON.stringify(PREFERS_REDUCED)})}catch(e){}
apply();
try{q&&q.addEventListener('change',function(){if(!d.hasAttribute(${JSON.stringify(MOTION_CHOICE_ATTR)})&&${JSON.stringify(MOTION_CHOICES)}.indexOf(saved())<0)apply()})}catch(e){}
try{var h=document.head,m=h.querySelector('meta[${THEME_COLOR_ATTR}]');
if(!m){m=document.createElement('meta');m.name='theme-color';m.setAttribute(${JSON.stringify(THEME_COLOR_ATTR)},'');h.insertBefore(m,h.firstChild)}
m.content=new RegExp(${JSON.stringify(CLI_PATH)}).test(location.pathname)?${JSON.stringify(CLI_PAGE)}:${JSON.stringify(N1_BAR)}}catch(e){}})();
`;
