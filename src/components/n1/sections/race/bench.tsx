"use client";

import clsx from "clsx";
import { useEffect, useRef } from "react";
import { ChipGroup } from "@/components/n1/kit/chip";
import { Icon } from "@/components/n1/kit/icon";
import { motionReduced } from "@/components/n1/kit/motion-preference";
import { setMeasure, useRace } from "./race-state";
import styles from "./race.module.css";

/** Short enough for a style: 0.00006, never 5.8548e-05. */
const scale = (ratio: number) => `scaleX(${Number(ratio.toFixed(5))})`;

export type BenchRow = {
  key: string;
  name: string;
  /** Formatted in the page's language: "2.419 ms". */
  before: string;
  after: string;
  /** What is left of the bar after the rewrite, 0–1. */
  ratio: number;
};

/**
 * The benchmark of the performance lap: three operations of the inbox, the
 * first chosen. Choosing one says the new result (a polite live region),
 * shrinks the bar of the "after" from the whole "before" and, from 761 px,
 * moves the inspection camera to another part of the car (race-stage.tsx).
 * The chips are the same buttons all along, so the focus stays on the one
 * pressed. Without JavaScript the server's list shows the three instead.
 */
export function Bench({
  label,
  rows,
  beforeWord,
  afterWord,
  className,
}: {
  label: string;
  rows: readonly BenchRow[];
  beforeWord: string;
  afterWord: string;
  className?: string;
}) {
  const measure = useRace((state) => state.measure);
  const fill = useRef<HTMLElement>(null);
  const shown = useRef(measure);
  const row = rows[measure] ?? rows[0]!;

  useEffect(() => {
    if (shown.current === measure) return;
    shown.current = measure;
    const bar = fill.current;
    if (!bar || motionReduced() || typeof bar.animate !== "function") return;
    const easing = getComputedStyle(bar).getPropertyValue("--ease-bench").trim() || "ease-out";
    bar.animate([{ transform: "scaleX(1)" }, { transform: scale(row.ratio) }], { duration: 620, easing });
  }, [measure, row.ratio]);

  return (
    <div className={clsx(styles.bench, className)} data-js="" data-enter="">
      <ChipGroup
        label={label}
        className={styles.options}
        value={row.key}
        options={rows.map(({ key, name }) => ({ value: key, label: name }))}
        onChange={(key) => setMeasure(Math.max(0, rows.findIndex((option) => option.key === key)))}
      />
      <p className={styles.result} aria-live="polite" aria-atomic="true">
        <span className="sr-only">
          {row.name}, {beforeWord}{" "}
        </span>
        <span>{row.before}</span>
        <Icon name="right" />
        <span className="sr-only"> {afterWord} </span>
        <strong>{row.after}</strong>
      </p>
      <span className={styles.bars} aria-hidden="true">
        <span className={styles.barBefore} />
        <span className={styles.barAfter}>
          <i ref={fill} style={{ transform: scale(row.ratio) }} />
        </span>
      </span>
    </div>
  );
}
