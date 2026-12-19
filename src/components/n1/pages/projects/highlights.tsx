"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { Button, ButtonLink } from "@/components/n1/kit/button";
import { Icon } from "@/components/n1/kit/icon";
import { Kicker } from "@/components/n1/kit/kicker";
import { useReducedMotion } from "@/components/n1/kit/motion-preference";
import { fill } from "@/lib/admin/text";
import styles from "./projects.module.css";

/** How long a highlight stays before the next one comes. */
export const HIGHLIGHT_MS = 7000;

export type Highlight = {
  slug: string;
  name: string;
  href: string;
  tagline: string | null;
  taglineLang?: string;
  /** What it is, in a few words: its category. */
  kind: string;
  /** Its icon, small, for the list. */
  icon: ReactNode;
  /** Its icon, big, on the stand. */
  stand: ReactNode;
};

export type HighlightLabels = {
  kicker: string;
  label: string;
  roledescription: string;
  slide: string;
  position: string;
  /** What is read when the visitor chooses one: `{name}`, `{current}`, `{total}`. */
  chosen: string;
  choose: string;
  pause: string;
  play: string;
  view: string;
};

function subscribeVisibility(change: () => void) {
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

/**
 * The highlights that open the list, as the garage of the home: the list of
 * apps on one side, the chosen one on its stand on the other. They pass on
 * their own, one every `HIGHLIGHT_MS`, shown by the orange line under them:
 * the next one comes when the line is full, so holding the line holds them.
 * It holds while the pointer or the focus is on them (but for the focus on
 * the pause itself), while they are off the screen and while the tab is
 * hidden; the visitor pauses them until resuming. With reduced motion the
 * line does not run (n1.css), and nothing passes on its own.
 *
 * Only the visitor's choice is read, in a live region there from the start.
 * Without JavaScript the first one is shown, and the list is the links to
 * every highlight; with it, the list chooses.
 */
export function ProjectHighlights({ items, labels }: { items: readonly Highlight[]; labels: HighlightLabels }) {
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => true);
  const [index, setIndex] = useState(0);
  const [moved, setMoved] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const id = useId();

  useEffect(() => {
    const element = root.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  if (items.length === 0) return null;
  const current = Math.min(index, items.length - 1);
  const rotating = hydrated && !paused && !reduced && items.length > 1;
  const held = pointed || focused || hidden || !onScreen;

  const go = (next: number, byVisitor: boolean) => {
    setIndex(next);
    setMoved(true);
    setChosen(byVisitor ? next : null);
  };

  return (
    <section
      ref={root}
      className={clsx(styles.garage, styles.highlights)}
      data-surface="paper"
      data-ready={hydrated || undefined}
      data-moved={moved || undefined}
      aria-roledescription={labels.roledescription}
      aria-label={labels.label}
      onPointerEnter={() => setPointed(true)}
      onPointerLeave={() => setPointed(false)}
      onFocus={(event) => setFocused(!(event.target as HTMLElement).closest("[data-rotation]"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {chosen !== null &&
          chosen < items.length &&
          fill(labels.chosen, { name: items[chosen].name, current: chosen + 1, total: items.length })}
      </p>
      <div className={clsx("frame", styles.showcase)}>
        <div>
          <div className={styles.pickerHead}>
            <Kicker>{labels.kicker}</Kicker>
            {items.length > 1 && (
              <Button
                variant="text"
                compact
                icon={paused ? "play" : "pause"}
                iconBefore
                data-js=""
                data-rotation=""
                onClick={() => setPaused((was) => !was)}
              >
                {paused ? labels.play : labels.pause}
              </Button>
            )}
          </div>
          {items.length > 1 && (
            <ul className={styles.picker} aria-label={labels.choose}>
              {items.map((item, i) => {
                const body = (
                  <>
                    {item.icon}
                    <span className={styles.pickBody}>
                      <span className={styles.pickName}>{item.name}</span>
                      <span className={styles.pickKind}>{item.kind}</span>
                    </span>
                    <Icon name="chev" className={styles.pickChev} />
                  </>
                );
                return (
                  <li key={item.slug}>
                    {hydrated ? (
                      <button
                        type="button"
                        className={styles.pick}
                        aria-pressed={i === current}
                        aria-controls={`${id}-stage`}
                        onClick={() => go(i, true)}
                      >
                        {body}
                      </button>
                    ) : (
                      <Link href={item.href} className={styles.pick}>
                        {body}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className={styles.stage} id={`${id}-stage`}>
          {items.map((item, i) => (
            <div
              key={item.slug}
              role="group"
              aria-roledescription={labels.slide}
              aria-label={fill(labels.position, { current: i + 1, total: items.length })}
              hidden={i !== current}
              className={styles.slide}
            >
              <div className={styles.stand}>{item.stand}</div>
              <div>
                <p className={`mono ${styles.slideKind}`}>{item.kind}</p>
                <h2 className={styles.slideName}>{item.name}</h2>
                {item.tagline && (
                  <p className={styles.slideTagline} lang={item.taglineLang}>
                    {item.tagline}
                  </p>
                )}
                <ButtonLink href={item.href} variant="primary" icon="right">
                  {labels.view}
                </ButtonLink>
              </div>
            </div>
          ))}
          {items.length > 1 && (
            <div
              className={styles.progress}
              data-running={rotating || undefined}
              data-held={held || undefined}
              style={{ "--rotation": `${HIGHLIGHT_MS}ms` } as CSSProperties}
              aria-hidden="true"
            >
              <span key={`${current}-${paused}`} onAnimationEnd={() => go((current + 1) % items.length, false)} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
