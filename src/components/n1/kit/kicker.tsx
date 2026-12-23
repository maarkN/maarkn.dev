import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./kit.module.css";

/** The short label above the title of a section or a window, with the orange stripes. Never clickable. */
export function Kicker({
  as: Tag = "p",
  id,
  className,
  children,
}: {
  as?: "p" | "span" | "div";
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag id={id} className={clsx(styles.kicker, className)}>
      {children}
    </Tag>
  );
}
