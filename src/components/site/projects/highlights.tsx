"use client";

import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { HoloButton } from "@/components/holo/button";
import { HoloLink } from "@/components/holo/link";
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
  /** The project's icon, small, for the list of highlights. */
  icon: ReactNode;
  /** Its screen, or the projection of its icon. */
  screen: ReactNode;
};

export type HighlightLabels = {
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

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeMotion(change: () => void) {
  const query = window.matchMedia?.(REDUCED);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
}

/** The server cannot know: it renders still, and the browser decides. */
const reducedMotion = () => window.matchMedia?.(REDUCED).matches ?? false;

function subscribeVisibility(change: () => void) {
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

/**
 * The highlights that open the list. They pass on their own, one every
 * `HIGHLIGHT_MS`; the visitor pauses them (until resuming) and chooses one.
 * They hold while the pointer or the focus is on them (but for the focus on
 * the pause itself) and while the tab is hidden, and never pass on their own
 * under reduced motion.
 *
 * Only the visitor's choice is read: it writes to a live region that exists
 * from the start, so it is read whether the highlights are passing or not and
 * whether or not the choice moved the focus or the pointer (a screen reader on
 * a phone moves neither). What passes on its own writes nothing, and clears
 * what was read.
 *
 * Without JavaScript the first one is shown, with its link, and the controls
 * that would not answer are hidden (projects.module.css).
 */
export function ProjectHighlights({ items, labels }: { items: Highlight[]; labels: HighlightLabels }) {
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, () => true);
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => true);
  const id = useId();

  const rotating = !paused && !reduced && items.length > 1;
  const running = rotating && !pointed && !focused && !hidden;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => {
      setIndex((current) => (current + 1) % items.length);
      setChosen(null);
    }, HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [running, index, items.length]);

  if (items.length === 0) return null;
  const current = Math.min(index, items.length - 1);

  return (
    <section
      className={styles.highlights}
      aria-roledescription={labels.roledescription}
      aria-label={labels.label}
      onPointerEnter={() => setPointed(true)}
      onPointerLeave={() => setPointed(false)}
      // The focus holds them, except on the control that resumes them: that is
      // the visitor asking for them to pass.
      onFocus={(event) => setFocused(!(event.target as HTMLElement).closest("[data-rotation]"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <p className={styles.hidden} aria-live="polite" aria-atomic="true">
        {chosen !== null &&
          chosen < items.length &&
          fill(labels.chosen, { name: items[chosen].name, current: chosen + 1, total: items.length })}
      </p>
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
            <div className={styles.slideScreen}>{item.screen}</div>
            <div className={styles.slideText}>
              <div>
                <h2 className={styles.slideName}>{item.name}</h2>
                {item.tagline && (
                  <p className={styles.slideTagline} lang={item.taglineLang}>
                    {item.tagline}
                  </p>
                )}
              </div>
              <HoloLink href={item.href} variant="primary" seed={`${item.slug}-view`}>
                {labels.view}
                <ArrowRight aria-hidden="true" />
              </HoloLink>
            </div>
          </div>
        ))}
      </div>

      {items.length > 1 && (
        <div className={styles.picker}>
          <ul aria-label={labels.choose} className={styles.pickerList}>
            {items.map((item, i) => (
              <li key={item.slug}>
                <HoloButton
                  size="lg"
                  seed={`${item.slug}-pick`}
                  pressed={i === current}
                  aria-controls={`${id}-stage`}
                  className={styles.pick}
                  onClick={() => {
                    setIndex(i);
                    setChosen(i);
                  }}
                >
                  {item.icon}
                  <span className={styles.pickText}>
                    <span>{item.name}</span>
                    <span className={styles.pickKind}>{item.kind}</span>
                  </span>
                </HoloButton>
              </li>
            ))}
          </ul>
          <HoloButton
            size="sm"
            seed="highlights-rotation"
            className={styles.rotation}
            onClick={() => setPaused((was) => !was)}
            data-rotation=""
          >
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            {paused ? labels.play : labels.pause}
          </HoloButton>
        </div>
      )}
    </section>
  );
}
