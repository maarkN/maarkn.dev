"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/n1/kit/button";
import { Dialog } from "@/components/n1/kit/dialog";
import { neighbours } from "@/lib/site/career";
import { ExperienceDetail } from "./detail";
import type { DetailLabels, ExperienceItem } from "./items";
import styles from "./career.module.css";

export type CareerWindowLabels = DetailLabels & {
  close: string;
  newer: string;
  older: string;
  newest: string;
  oldest: string;
};

export type CareerWindowProps = {
  item: ExperienceItem | null;
  items: readonly ExperienceItem[];
  labels: CareerWindowLabels;
  onClose: () => void;
  onMove: (item: ExperienceItem) => void;
};

/** Typing somewhere, where the arrows move the caret and not the window. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * An experience in a window (the kit's, full screen on a phone), the same as
 * its page says it, with the newer and the older one on either side: the
 * buttons and the ← → keys go to them, and past the ends the button stays,
 * switched off, so the focus does not leave it. `Esc`, the close button and a
 * click outside close it. Downloaded the first time an experience is opened.
 */
export function CareerWindow({ item, items, labels, onClose, onMove }: CareerWindowProps) {
  const { newer, older } = item ? neighbours(items, item.slug) : { newer: null, older: null };
  const go = useRef({ newer, older, onMove });
  useEffect(() => {
    go.current = { newer, older, onMove };
  });

  // Another experience is read from its start: before it is painted.
  const start = useRef<HTMLDivElement>(null);
  const slug = item?.slug;
  useLayoutEffect(() => {
    for (let box = start.current?.parentElement; box && box.tagName !== "DIALOG"; box = box.parentElement) {
      if (box.scrollTop) box.scrollTop = 0;
    }
  }, [slug]);

  // The window arrives already asked to open: it opens once it is on the page,
  // so the kit's window starts closed, as everywhere else it is used.
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPlaced(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!item) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || typing(event.target)) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const to = event.key === "ArrowLeft" ? go.current.newer : go.current.older;
      event.preventDefault();
      if (to) go.current.onMove(to);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [item]);

  return (
    <Dialog
      open={placed && item !== null}
      onClose={onClose}
      kicker={item ? `${item.period} · ${item.role}` : undefined}
      title={item?.company ?? ""}
      closeLabel={labels.close}
      width={940}
      className={styles.window}
    >
      {item && (
        <>
          <div ref={start}>
            {item.detail && <p className={styles.tagline}>{item.detail.tagline}</p>}
            <ExperienceDetail item={item} labels={labels} level={3} />
          </div>
          <div className={styles.steps}>
            <Button
              compact
              icon="left"
              iconBefore
              aria-disabled={newer ? undefined : "true"}
              aria-keyshortcuts="ArrowLeft"
              onClick={newer ? () => onMove(newer) : undefined}
            >
              {newer ? (
                <span>
                  <span className="sr-only">{labels.newer}: </span>
                  {newer.company}
                </span>
              ) : (
                labels.newest
              )}
            </Button>
            <Button
              compact
              icon="right"
              aria-disabled={older ? undefined : "true"}
              aria-keyshortcuts="ArrowRight"
              onClick={older ? () => onMove(older) : undefined}
            >
              {older ? (
                <span>
                  <span className="sr-only">{labels.older}: </span>
                  {older.company}
                </span>
              ) : (
                labels.oldest
              )}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
