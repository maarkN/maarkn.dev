/**
 * A load of the home at one of its sections (`/pt-BR#engineering`): the
 * browser's scroll to it is not the visitor's, and the race's art waits
 * hidden until it stops (race-stage.tsx, race.module.css).
 *
 * `:target` alone does not say it early enough: the browser sets it once the
 * whole document is parsed, and the home is long enough that frames are
 * painted before that. So the boot script marks <html> before the first paint
 * (`ANCHORED_ATTR`), and the race drops the mark once it has decided, so a
 * later visit of the home within the same document starts clean.
 */

export const ANCHORED_ATTR = "data-n1-anchored";

/** The same rule the race's scene follows: any fragment but the opening's own. */
export const isAnchoredHash = (hash: string) => hash !== "" && hash !== "#start";

/** Part of the single inline script (src/lib/theme-boot.ts), in its own scope. */
export const anchoredBootScript = `(function(){try{var h=location.hash;if(h&&h!=='#start')document.documentElement.setAttribute(${JSON.stringify(ANCHORED_ATTR)},'')}catch(e){}})();
`;
