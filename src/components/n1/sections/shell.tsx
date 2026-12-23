import clsx from "clsx";
import type { ReactNode } from "react";
import { Kicker } from "@/components/n1/kit/kicker";
import { OLD_ANCHORS, PAPER_SECTIONS, type SectionKey } from "@/lib/site/pages";
import styles from "./shell.module.css";

/** The old anchors of the home that land on each section (T12). */
const aliasesOf = (id: SectionKey) =>
  Object.entries(OLD_ANCHORS)
    .filter(([, section]) => section === id)
    .map(([alias]) => alias);

/**
 * A section of the home, as the server renders it (T12): its anchor, its
 * surface (paper for the projects and the career), the empty targets of the
 * old anchors that land on it, and its kicker and title from the dictionary.
 * The title is where an arrival by link puts the focus (`data-arrival`,
 * src/components/site/arrival.ts). Each group fills its own section around
 * these; the wrapper's class is the prototype's.
 */
export function Section({
  id,
  className,
  frameClassName,
  kicker,
  title,
  children,
  scene = false,
}: {
  id: SectionKey;
  className?: string;
  frameClassName?: string;
  kicker?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  /** Registered with the motion engine: `data-near` pauses its CSS loops away from the screen. */
  scene?: boolean;
}) {
  const paper = PAPER_SECTIONS.includes(id);
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={clsx(styles.section, className)}
      data-surface={paper ? "paper" : undefined}
      data-scene={scene ? "" : undefined}
    >
      {aliasesOf(id).map((alias) => (
        <span key={alias} id={alias} data-anchor-for={id} className={styles.alias} />
      ))}
      <div className={clsx("frame", frameClassName)}>
        {kicker && <Kicker>{kicker}</Kicker>}
        <SectionTitle id={id}>{title}</SectionTitle>
        {children}
      </div>
    </section>
  );
}

/** The title of a section: an `h2` that takes the focus when a link arrives at it. */
export function SectionTitle({ id, children, className }: { id: SectionKey; children: ReactNode; className?: string }) {
  return (
    <h2 id={`${id}-title`} tabIndex={-1} data-arrival="" data-enter="" className={clsx(styles.title, className)}>
      {children}
    </h2>
  );
}
