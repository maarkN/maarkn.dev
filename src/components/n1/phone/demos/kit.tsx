"use client";

import clsx from "clsx";
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/n1/kit/icon";
import { motionReduced } from "@/components/n1/kit/motion-preference";
import type { IconName } from "@/lib/n1/icons";
import { SLIDE, slideDirection } from "@/lib/n1/phone/screens";
import type { DemoPicture } from "./types";
import styles from "./kit.module.css";

/*
 * What the three demos share: the screen engine (a reducer, the slide from
 * one screen to the next, the focus kept inside the app), the title bar, the
 * tab bar and a picture. The demos speak their product's language (D10), so
 * every word here comes from the demo that calls it.
 */

/** The element of the phone that holds a demo and takes the focus when its button goes (garage.tsx). */
export const DEMO_ROOT = "[data-demo-root]";

/**
 * A demo's state and its screens. A new screen slides in (from the right, or
 * from the left back to the first one) unless motion is reduced; when the
 * control that had the focus goes with the old screen, the focus goes to the
 * app, so the keyboard never falls back to the top of the page.
 */
export function useDemo<S extends { screen: string }, A>(reduce: (state: S, action: A) => S, start: () => S, first: S["screen"]) {
  const [state, setState] = useState(start);
  const page = useRef<HTMLDivElement>(null);
  const shown = useRef(state.screen);
  const hadFocus = useRef(false);

  const dispatch = useCallback(
    (action: A) => {
      const root = page.current?.closest(DEMO_ROOT);
      hadFocus.current = !!root && root.contains(document.activeElement);
      setState((current) => reduce(current, action));
    },
    [reduce],
  );

  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = state.screen;
    const element = page.current;
    if (!element) return;
    const direction = slideDirection(from, state.screen, first);
    if (direction && !motionReduced() && typeof element.animate === "function") {
      element.animate(
        [
          { opacity: SLIDE.from, transform: `translateX(${direction * SLIDE.distance}%)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: SLIDE.duration, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    }
    if (hadFocus.current) {
      hadFocus.current = false;
      const root = element.closest<HTMLElement>(DEMO_ROOT);
      if (root && !root.contains(document.activeElement)) root.focus({ preventScroll: true });
    }
  }, [state, first]);

  return [state, dispatch, page] as const;
}

/** Scrolls an element to its end (a console, a chat) after it renders. */
export function useScrollToEnd(when: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (when && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [when]);
  return ref;
}

/** A screen's title, with the button back. */
export function TitleBar({ title, back, backLabel, className }: { title: ReactNode; back: () => void; backLabel: string; className?: string }) {
  return (
    <div className={clsx(styles.title, className)}>
      <button type="button" aria-label={backLabel} onClick={back}>
        <Icon name="back" />
      </button>
      <h3>{title}</h3>
    </div>
  );
}

export type Tab<K extends string> = { key: K; icon: IconName; label: string };

/** The app's tab bar; the current tab is marked for a screen reader too. */
export function TabBar<K extends string>({
  tabs,
  current,
  go,
  label,
  className,
}: {
  tabs: readonly Tab<K>[];
  current: string;
  go: (key: K) => void;
  label: string;
  className?: string;
}) {
  return (
    <nav className={clsx(styles.tabbar, className)} aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className={tab.key === current ? styles.tabActive : undefined}
          aria-current={tab.key === current ? "page" : undefined}
          onClick={() => go(tab.key)}
        >
          <Icon name={tab.icon} />
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** A small decorative picture of a demo. */
export function Picture({ picture, className }: { picture: DemoPicture; className?: string }) {
  return (
    <picture className={styles.picture}>
      <source type="image/avif" srcSet={picture.avif} />
      <img src={picture.webp} alt="" className={className} draggable={false} />
    </picture>
  );
}

/** A row that leads somewhere: words, then an icon. */
export function Choice({ children, icon = "chev", onClick, className }: { children: ReactNode; icon?: IconName; onClick: () => void; className?: string }) {
  return (
    <button type="button" className={clsx(styles.choice, className)} onClick={onClick}>
      <span>{children}</span>
      <Icon name={icon} />
    </button>
  );
}

export { styles as demoStyles };
