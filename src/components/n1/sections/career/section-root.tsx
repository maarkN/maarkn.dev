import clsx from "clsx";
import type { ReactNode } from "react";
import { OLD_ANCHORS, PAPER_SECTIONS, type SectionKey } from "@/lib/site/pages";
import shell from "../shell.module.css";

/**
 * The outside of a section of the end of the home, as `Section` (../shell.tsx)
 * makes it: its anchor, its surface and the empty targets of the old anchors
 * that land on it (`#experience` on Trajetória). The inside is each
 * section's own, because their titles are not the first thing in them: the
 * numbers come before Trajetória's, the portrait before the pilot's, and the
 * hangar's art before the contact's.
 */
export function SectionRoot({ id, className, children }: { id: SectionKey; className?: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={clsx(shell.section, className)}
      data-surface={PAPER_SECTIONS.includes(id) ? "paper" : undefined}
    >
      {Object.entries(OLD_ANCHORS)
        .filter(([, section]) => section === id)
        .map(([alias]) => (
          <span key={alias} id={alias} data-anchor-for={id} className={shell.alias} />
        ))}
      {children}
    </section>
  );
}
