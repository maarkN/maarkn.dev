import clsx from "clsx";
import type { ReactNode } from "react";
import { Icon } from "./icon";
import styles from "./kit.module.css";

/**
 * A row that opens: the native <details>, which works before (and without)
 * JavaScript, is found by the browser's search when closed (`hidden=until-found`
 * is what it does inside), and announces itself as expanded or collapsed.
 * Rows that share a `name` close one another, as the browser does.
 */
export function Accordion({
  summary,
  open,
  name,
  onToggle,
  openIcon = "close",
  className,
  summaryClassName,
  children,
}: {
  summary: ReactNode;
  /** Open at first. The element keeps its own state after that. */
  open?: boolean;
  /** Rows of one group, of which only one stays open. */
  name?: string;
  onToggle?: (open: boolean) => void;
  /** What the plus becomes when the row is open: a cross (it turns) or a minus (the prototype's stack). */
  openIcon?: "close" | "minus";
  className?: string;
  summaryClassName?: string;
  children: ReactNode;
}) {
  return (
    <details
      className={clsx(styles.accordion, openIcon === "minus" && styles.minus, className)}
      open={open}
      name={name}
      onToggle={onToggle && ((event) => onToggle(event.currentTarget.open))}
    >
      <summary className={clsx(styles.summary, summaryClassName)}>
        <span className={styles.summaryText}>{summary}</span>
        <Icon name="plus" />
      </summary>
      <div className={styles.panel}>{children}</div>
    </details>
  );
}
