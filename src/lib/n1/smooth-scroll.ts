/**
 * Smooth scrolling on an N1 page, only for what the visitor asks once the
 * page is there (a link to a section, "Back to top"): the browser's own
 * scrolls of a load (the position a reload puts back, the section of an
 * address) are instant. A document that scrolls smoothly from its first frame
 * glides a reload down from the top.
 *
 * The boot script (src/lib/theme-boot.ts) marks <html> one frame after the
 * `load` event, when the browser has finished putting the page where it was;
 * n1.css makes the marked document smooth, unless motion is reduced
 * (`data-motion`).
 *
 * Going back or forward is the browser putting a page where it was, too: on
 * `popstate` the mark goes, so the position comes back at once and not as a
 * glide past the whole page from its top, and it returns with the visitor's
 * next press (a pointer or a key), before the click it starts.
 */

export const SMOOTH_ATTR = "data-n1-smooth";

/** Part of the single inline script (src/lib/theme-boot.ts), in its own scope. */
export const smoothBootScript = `(function(){try{var d=document.documentElement,a=${JSON.stringify(SMOOTH_ATTR)},w=!1;var set=function(){d.setAttribute(a,'')};var on=function(){requestAnimationFrame(set)};if(document.readyState==='complete')on();else addEventListener('load',on,{once:true});addEventListener('popstate',function(){d.removeAttribute(a);w=!0});var back=function(){if(w){w=!1;set()}};addEventListener('pointerdown',back,true);addEventListener('keydown',back,true)}catch(e){}})();
`;
