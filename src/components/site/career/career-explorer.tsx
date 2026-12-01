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
import type { ExperienceItem } from "@/components/site/home/experience-types";
import { plainClick } from "@/components/site/links";
import { closeRouteWindow, showRouteWindow } from "@/components/site/route-window";
import type { CareerWindowLabels, CareerWindowProps } from "./career-window";
import styles from "./career.module.css";

/** What marks the entries of the history that are a window over the career. */
const WINDOW_STATE = "careerWindow";

const windowEntry = (state: unknown) =>
  typeof state === "object" && state !== null && (state as Record<string, unknown>)[WINDOW_STATE] === true;

/** The career, under the window of one of its experiences. */
const under = (item: ExperienceItem) => item.href.slice(0, item.href.lastIndexOf("/"));

/**
 * The career's timeline and list, and the window of an experience over them.
 *
 * Every experience is a link to its own page, which is where it goes without
 * JavaScript, in a new tab or with a modifier. A plain click opens the window
 * instead, downloaded the first time, and gives it the experience's address
 * (`history.pushState`, which the router follows): whoever opens that address
 * gets the whole page. The arrows move the window and replace the address;
 * closing it, or the browser's back, returns to the list where it was, and
 * forward opens it again. route-window.ts tells page-passage.tsx that none of
 * this is going to another page.
 *
 * Pointing at or focusing an experience, in the timeline or in the list, lights
 * it in the other one.
 */
export function CareerExplorer({
  items,
  labels,
  children,
}: {
  items: ExperienceItem[];
  labels: CareerWindowLabels;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [Window, setWindow] = useState<ComponentType<CareerWindowProps> | null>(null);
  const loading = useRef<Promise<void> | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    loading.current ??= import("./career-window").then(
      (module) => setWindow(() => module.CareerWindow),
      (error) => {
        loading.current = null;
        throw error;
      },
    );
    return loading.current;
  }, []);

  const show = useCallback(
    (item: ExperienceItem, how: "push" | "replace" | "none") => {
      showRouteWindow(under(item), item.href);
      setOpen(item.slug);
      if (how === "push") window.history.pushState({ [WINDOW_STATE]: true }, "", item.href);
      if (how === "replace") window.history.replaceState({ [WINDOW_STATE]: true }, "", item.href);
    },
    [],
  );

  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a[href]");
    const item = items.find((entry) => link?.getAttribute("href") === entry.href);
    if (!item || !plainClick(event)) return;
    event.preventDefault();
    load().then(
      () => show(item, "push"),
      () => window.location.assign(item.href),
    );
  };

  // The browser's back closes the window; forward opens it again. Heard before
  // the router hears it (capture), so the window knows first. The list may come
  // again from the router as a new array: the listener reads the latest one.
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
        showRouteWindow(under(item), item.href);
        void load().then(() => show(item, "none"));
        return;
      }
      closeRouteWindow();
      setOpen(null);
    };
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, [load, show]);

  // Leaving the career leaves no window behind.
  useEffect(() => () => closeRouteWindow(), []);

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
    closeRouteWindow();
    setOpen(null);
    window.history.back();
  };

  const move = (item: ExperienceItem) => show(item, "replace");

  const current = items.find((item) => item.slug === open) ?? null;

  return (
    <div
      ref={root}
      className={styles.explorer}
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
