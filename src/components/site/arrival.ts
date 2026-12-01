/** The element an anchor points at; one nobody can read points at nothing. */
function pointedAt(hash: string): HTMLElement | null {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

/** The element the address points at; an anchor nobody can read points at nothing. */
export function anchored(): HTMLElement | null {
  return pointedAt(window.location.hash);
}

/** Where a page is read from: the section in the address, or its title. The scroll is its caller's. */
export function focusArrival(): void {
  const target = anchored() ?? document.querySelector<HTMLElement>("#content h1");
  target?.focus({ preventScroll: true });
}

/**
 * Goes again to where the visitor already is: the top of the page, or its
 * section. The router does nothing with such an address. False when there is
 * still something for it to do: another page, another section, or a filter to
 * take out.
 *
 * Another section of the same page is the router's to scroll to, but not to
 * focus: since Next 16.3 it leaves the focus where it was, and the pathname
 * does not change for page-passage.tsx to see. The focus goes to it here.
 */
export function arriveAgain(href: string): boolean {
  const to = new URL(href, window.location.href);
  const { pathname, search, hash } = window.location;
  if (to.pathname !== pathname) return false;
  if (to.hash && to.hash !== hash) {
    pointedAt(to.hash)?.focus({ preventScroll: true });
    return false;
  }
  const there = to.search === search;
  if (there && to.hash !== hash) window.history.replaceState(null, "", href);

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const behavior = there && !still ? "smooth" : "instant";
  const section = to.hash && anchored();
  if (section) section.scrollIntoView({ behavior });
  else window.scrollTo({ top: 0, behavior });
  focusArrival();
  return there;
}
