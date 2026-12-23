import { MOTION_ATTR } from "@/lib/n1/motion-preference";

/**
 * The element an anchor points at; one nobody can read points at nothing. An
 * old anchor of the home (`#experience`, an empty target with
 * `data-anchor-for`) points at the section it now lands on.
 */
function pointedAt(hash: string): HTMLElement | null {
  let element: HTMLElement | null;
  try {
    element = document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
  const section = element?.dataset.anchorFor;
  return (section && document.getElementById(section)) || element;
}

/** What takes the focus for an anchor: the section's title, when it marks itself (`data-arrival`), or the element. */
function focusTarget(element: HTMLElement): HTMLElement {
  return element.querySelector<HTMLElement>("[data-arrival]") ?? element;
}

/** The element the address points at; an anchor nobody can read points at nothing. */
export function anchored(): HTMLElement | null {
  return pointedAt(window.location.hash);
}

/** Where a page is read from: the section in the address, or its title. The scroll is its caller's. */
export function focusArrival(): void {
  const section = anchored();
  const target = section ? focusTarget(section) : document.querySelector<HTMLElement>("#content h1");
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
    const section = pointedAt(to.hash);
    if (section) focusTarget(section).focus({ preventScroll: true });
    return false;
  }
  const there = to.search === search;
  if (there && to.hash !== hash) window.history.replaceState(null, "", href);

  // The boot script's switch, which follows the system unless the visitor chose in the footer.
  const still = document.documentElement.getAttribute(MOTION_ATTR) === "reduce";
  const behavior = there && !still ? "smooth" : "instant";
  const section = to.hash && anchored();
  if (section) section.scrollIntoView({ behavior });
  else window.scrollTo({ top: 0, behavior });
  focusArrival();
  return there;
}
