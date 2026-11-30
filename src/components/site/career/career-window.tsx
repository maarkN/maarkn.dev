"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { HoloButton } from "@/components/holo/button";
import { HoloDialog } from "@/components/holo/dialog";
import type { ExperienceItem } from "@/components/site/home/experience-types";
import { neighbours } from "@/lib/site/career";
import { ExperienceDetail, type DetailLabels } from "./experience-detail";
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
 * Where an arrow goes: "Older role: Sevencred". Past the end it says there is
 * none, and the button stays, switched off, so the focus does not leave it.
 */
function Step({ word, company, none }: { word: string; company?: string; none: string }) {
  if (!company) return <span className={styles.stepName}>{none}</span>;
  return (
    <span className={styles.stepName}>
      <span className={styles.stepWord}>{word}: </span>
      {company}
    </span>
  );
}

/**
 * An experience in a window, the same as its page says it, with the newer and
 * the older one on either side: the buttons and the ← → keys go to them, and
 * past the ends the button stays, switched off. `Esc`, the close button and a
 * click outside close it.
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

  useEffect(() => {
    if (!item) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || typing(event.target)) return;
      const to = event.key === "ArrowLeft" ? go.current.newer : event.key === "ArrowRight" ? go.current.older : null;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      if (to) go.current.onMove(to);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [item]);

  return (
    <HoloDialog open={item !== null} onClose={onClose} title={item?.company ?? ""} closeLabel={labels.close} width={880}>
      {item && (
        <>
          <div ref={start}>
            <ExperienceDetail item={item} labels={labels} level={3} />
          </div>
          <div className={styles.steps}>
            <HoloButton
              size="sm"
              seed="career-newer"
              aria-disabled={newer ? undefined : "true"}
              aria-keyshortcuts="ArrowLeft"
              onClick={newer ? () => onMove(newer) : undefined}
            >
              <ArrowLeft aria-hidden="true" />
              <Step word={labels.newer} company={newer?.company} none={labels.newest} />
            </HoloButton>
            <HoloButton
              size="sm"
              seed="career-older"
              aria-disabled={older ? undefined : "true"}
              aria-keyshortcuts="ArrowRight"
              onClick={older ? () => onMove(older) : undefined}
            >
              <Step word={labels.older} company={older?.company} none={labels.oldest} />
              <ArrowRight aria-hidden="true" />
            </HoloButton>
          </div>
        </>
      )}
    </HoloDialog>
  );
}
