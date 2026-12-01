/*
 * A window that has an address of its own, over the page it opened from: an
 * experience over the career. Opening it, moving to another one in it and
 * closing it change the address, but the visitor stays on the same page:
 * page-passage.tsx must neither take it to the top nor move the focus to the
 * title, which the window and its opener look after.
 *
 * Told by the addresses, not by the order things happen in: the router may show
 * page-passage.tsx an address the window has already left, or the opening after
 * the window closed, and the browser's back reaches the router and the window in
 * an order neither of them chooses. So every address the window showed counts.
 */

type RouteWindow = {
  /** The page under it. */
  under: string;
  /** Every address it showed since it opened. */
  shown: Set<string>;
};

let current: RouteWindow | null = null;
let open = false;

export function showRouteWindow(under: string, address: string): void {
  if (!open || current?.under !== under) current = { under, shown: new Set() };
  current.shown.add(address);
  open = true;
}

export function closeRouteWindow(): void {
  open = false;
}

/** From `from` to `to` the window opened, moved or closed: it is not a passage to another page. */
export function throughRouteWindow(from: string | null, to: string): boolean {
  if (!current) return false;
  if (current.shown.has(to)) return true;
  return from !== null && current.shown.has(from) && to === current.under;
}

/**
 * The passage from `from` to `to` was seen. A closed window is forgotten once
 * its closing was seen, or once the visitor is somewhere else.
 */
export function settleRouteWindow(from: string | null, to: string): void {
  if (!current || open) return;
  const closing = from !== null && current.shown.has(from) && to === current.under;
  if (closing || (to !== current.under && !current.shown.has(to))) current = null;
}
