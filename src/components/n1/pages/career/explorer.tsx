"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { loadPart } from "@/components/n1/chrome/load-part";
import { plainClick } from "@/components/n1/chrome/links";
import { fill } from "@/lib/admin/text";
import type { ExperienceItem } from "./items";
import type { CareerWindowLabels, CareerWindowProps } from "./window";

/** What marks the entries of the history that are a window over the career. */
const WINDOW_STATE = "careerWindow";

const windowEntry = (state: unknown) =>
  typeof state === "object" && state !== null && (state as Record<string, unknown>)[WINDOW_STATE] === true;

/** The career, under the window of one of its experiences. */
const under = (item: ExperienceItem) => item.href.slice(0, item.href.lastIndexOf("/"));

/**
 * The window's address, written by the browser's own history and not by the
 * router's (which Next.js puts on `window.history`): the router would take the
 * new address for a passage to another page, and N1's page transition would
 * fade the page under the window (spec `site-chrome`). The entry keeps the
 * router's state, so the router restores the career under it when the visitor
 * comes back to it from another page.
 */
function writeAddress(how: "push" | "replace", href: string) {
  const state = { ...(window.history.state ?? {}), [WINDOW_STATE]: true };
  if (how === "push") History.prototype.pushState.call(window.history, state, "", href);
  else History.prototype.replaceState.call(window.history, state, "", href);
}

/**
 * The career's timeline and list, and the window of an experience over them.
 *
 * Every experience is a link to its own page, which is where it goes without
 * JavaScript, in a new tab or with a modifier. A plain click opens the window
 * instead, downloaded the first time (`loadPart`: if it does not arrive, the
 * notice offers to reload and the link is followed), and gives it the
 * experience's address (`history.pushState`, past the router: `writeAddress`):
 * whoever opens that address gets the whole page. The arrows move the window
 * and replace the address; closing it, or the browser's back, returns to the
 * list where it was, and forward opens it again. The router hears none of it,
 * so nothing scrolls, moves the focus or passes as a page.
 *
 * While the window is open the tab says which experience it is, as its page
 * would (`titles.experience` where the career's own title was); closing it
 * gives the career its title back.
 *
 * Pointing at or focusing an experience, in the timeline or in the list,
 * lights it in the other one.
 */
export function CareerExplorer({
  items,
  labels,
  titles,
  className,
  children,
}: {
  items: ExperienceItem[];
  labels: CareerWindowLabels;
  /** The career's title, and an experience's (`{company}`), as their pages' metadata say them. */
  titles: { list: string; experience: string };
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [Window, setWindow] = useState<ComponentType<CareerWindowProps> | null>(null);
  const loading = useRef<Promise<boolean> | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The page under the window, when the router is still there (it heard nothing since). */
  const routerUnder = useRef<string | null>(null);

  const load = useCallback(() => {
    loading.current ??= loadPart(() => import("./window")).then((module) => {
      if (!module) {
        loading.current = null;
        return false;
      }
      setWindow(() => module.CareerWindow);
      return true;
    });
    return loading.current;
  }, []);

  const show = useCallback((item: ExperienceItem, how: "push" | "replace" | "none") => {
    setOpen(item.slug);
    if (how !== "none") writeAddress(how, item.href);
  }, []);

  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a[href]");
    const item = items.find((entry) => link?.getAttribute("href") === entry.href);
    if (!item || !plainClick(event)) return;
    event.preventDefault();
    routerUnder.current = under(item);
    void load().then((ready) => (ready ? show(item, "push") : undefined));
  };

  // The browser's back closes the window; forward opens it again. Heard before
  // the router (capture), which never knew of the window: it is kept out of
  // both, or it would pass them off as pages. The list may come again from the
  // router as a new array: the listener reads the latest one.
  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  });
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const item = windowEntry(event.state)
        ? latest.current.find((entry) => entry.href === window.location.pathname)
        : undefined;
      if (item) {
        event.stopImmediatePropagation();
        routerUnder.current = under(item);
        void load().then((ready) => (ready ? show(item, "none") : undefined));
        return;
      }
      if (window.location.pathname === routerUnder.current) event.stopImmediatePropagation();
      setOpen(null);
    };
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, [load, show]);

  // Back to a window's address from another page: the router brings the
  // career back under it, at the window's address, and the window opens again
  // over it. Closing it is then a passage the router makes.
  useEffect(() => {
    if (!windowEntry(window.history.state)) return;
    const item = latest.current.find((entry) => entry.href === window.location.pathname);
    if (item) void load().then((ready) => (ready ? show(item, "none") : undefined));
  }, [load, show]);

  // The most recent years are the ones in view when the timeline scrolls.
  useEffect(() => {
    const timeline = root.current?.querySelector<HTMLElement>("[data-timeline]");
    if (timeline) timeline.scrollLeft = timeline.scrollWidth;
  }, []);

  const light = (event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>, on: boolean) => {
    const slug = (event.target as Element).closest<HTMLElement>("[data-experience]")?.dataset.experience;
    if (!slug || !root.current) return;
    for (const element of root.current.querySelectorAll<HTMLElement>(`[data-experience="${CSS.escape(slug)}"]`)) {
      element.toggleAttribute("data-lit", on);
    }
  };

  const close = () => {
    setOpen(null);
    window.history.back();
  };

  const move = (item: ExperienceItem) => show(item, "replace");
  const current = items.find((item) => item.slug === open) ?? null;

  // The tab's title follows the window. Nothing is given back when the career
  // leaves with the window open: the next page has written its own.
  const company = current?.company ?? null;
  const listTitle = useRef<string | null>(null);
  useEffect(() => {
    if (company === null) {
      if (listTitle.current !== null) document.title = listTitle.current;
      listTitle.current = null;
      return;
    }
    const before = (listTitle.current ??= document.title);
    const own = fill(titles.experience, { company });
    document.title = before.includes(titles.list) ? before.replace(titles.list, own) : own;
  }, [company, titles.list, titles.experience]);

  return (
    <div
      ref={root}
      className={className}
      onClickCapture={onClickCapture}
      onPointerOver={(event) => light(event, true)}
      onPointerOut={(event) => light(event, false)}
      onFocus={(event) => light(event, true)}
      onBlur={(event) => light(event, false)}
    >
      {children}
      {Window && <Window item={current} items={items} labels={labels} onClose={close} onMove={move} />}
    </div>
  );
}
