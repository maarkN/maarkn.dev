"use client";

import { ArrowRight, User } from "lucide-react";
import { useCallback, useId, useRef, useState, type KeyboardEvent } from "react";
import { HoloButton } from "@/components/holo/button";
import { useAutoAdvance } from "./use-auto-advance";
import styles from "./home.module.css";

export type ProcessStep = { name: string; happens: string; part: string; get: string };
export type ProcessLoop = { key: string; label: string; from: number; to: number; between: string };

/**
 * The five steps of the process as tabs drawn in a flow, with the loops of the
 * cycle under them, and what the chosen step is: what happens, the client's
 * part and what they receive. It goes from one step to the next on its own
 * while it is on screen, until the visitor touches it, and never with reduced
 * motion. Every step is in the HTML: without JavaScript they are read one
 * after the other.
 */
export function ProcessSteps({
  steps,
  loops,
  labels,
}: {
  steps: ProcessStep[];
  loops: ProcessLoop[];
  labels: { list: string; step: string; happens: string; part: string; get: string };
}) {
  const base = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);

  const advance = useCallback(() => setSelected((index) => (index + 1) % steps.length), [steps.length]);
  useAutoAdvance(root, advance);

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = { ArrowRight: selected + 1, ArrowDown: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected - 1, Home: 0, End: steps.length - 1 }[
      event.key
    ];
    if (target === undefined) return;
    event.preventDefault();
    const next = (target + steps.length) % steps.length;
    setSelected(next);
    list.current?.querySelector<HTMLElement>(`[data-step="${next}"]`)?.focus();
  };

  return (
    <div ref={root} className={styles.process}>
      <div className={styles.flow}>
        {/* Across: a fifth of the width per step. Down: pixels, the steps
            being 64 tall, the second row 80 below the first. The lines run in
            the gaps and under the rows, never under a step. */}
        <svg className={styles.flowLines} viewBox="0 0 100 232" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M20 32V112M40 32V112M60 32V112M80 32V112" />
          <path d="M50 64V176H30V144" className={styles.loop} />
          <path d="M90 64V204H10V64" className={styles.loop} />
        </svg>
        <div ref={list} role="tablist" aria-label={labels.list} aria-orientation="horizontal" className={styles.steps} onKeyDown={move}>
          {steps.map((step, index) => (
            <HoloButton
              key={step.name}
              role="tab"
              id={`${base}-tab-${index}`}
              data-step={index}
              aria-selected={index === selected}
              aria-controls={`${base}-panel-${index}`}
              tabIndex={index === selected ? 0 : -1}
              className={styles.step}
              onClick={() => setSelected(index)}
            >
              <span className={styles.stepNumber} aria-hidden="true">
                {index + 1}
              </span>
              {step.name}
            </HoloButton>
          ))}
        </div>
        <ul className={styles.loops}>
          {loops.map((loop) => (
            <li key={loop.key} data-loop={loop.key}>
              {loop.label}
              <span className={styles.visuallyHidden}>
                {" "}
                ({loop.between.replace("{from}", String(loop.from)).replace("{to}", String(loop.to))})
              </span>
            </li>
          ))}
        </ul>
      </div>
      {steps.map((step, index) => (
        <div
          key={step.name}
          role="tabpanel"
          id={`${base}-panel-${index}`}
          aria-labelledby={`${base}-tab-${index}`}
          data-selected={index === selected ? "" : undefined}
          tabIndex={index === selected ? 0 : undefined}
          className={styles.stepPanel}
        >
          <h3 className={styles.stepTitle}>
            {labels.step.replace("{n}", String(index + 1))} · {step.name}
          </h3>
          <p className={styles.happens}>
            <span className={styles.visuallyHidden}>{labels.happens}: </span>
            {step.happens}
          </p>
          <div className={styles.part}>
            <h4>
              <User aria-hidden="true" />
              {labels.part}
            </h4>
            <p>{step.part}</p>
          </div>
          <div className={styles.part}>
            <h4>
              <ArrowRight aria-hidden="true" />
              {labels.get}
            </h4>
            <p>{step.get}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
