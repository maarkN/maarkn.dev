import clsx from "clsx";
import type { Ref } from "react";
import styles from "./pass-line.module.css";

/**
 * The line of a pass (D36): one per step of a pass the scroll makes, the
 * garage's three apps and How I work's four scenes, and the same in both. The
 * surface's line, and an orange that fills it from its start: while the
 * scroll drives, the scene writes how full it is (`--pass`, 0–1, from
 * `passLines` in src/lib/n1/motion/pass.ts), with no transition, so it follows
 * the scroll; once the visitor chose (`rest`), only the chosen step's line is
 * full, and it moves there in a short transition. The owner places it (its
 * `top`) and decides where it exists; it is never read out.
 */
export function PassLine({
  ref,
  rest,
  chosen,
  className,
}: {
  ref?: Ref<HTMLElement>;
  /** The visitor took over (or the pass does not run): the chosen step's line is full, the others empty. */
  rest: boolean;
  chosen: boolean;
  className?: string;
}) {
  return (
    <i
      ref={ref}
      className={clsx(styles.line, className)}
      data-pass-line=""
      data-rest={rest ? "" : undefined}
      data-chosen={chosen ? "" : undefined}
      aria-hidden="true"
    />
  );
}
