import type { ReactNode } from "react";
import { clsx } from "clsx";
import { HoloTag } from "@/components/holo/tag";
import { sectionHref, type SectionKey } from "@/lib/site/pages";
import { shape, SHAPE_BOX, type ShapeKey } from "@/lib/site/shapes";
import styles from "./home.module.css";

/** The still image of a form: decoration, dotted lines in the beam. */
export function Shape({ name }: { name: ShapeKey }) {
  return (
    <svg className={styles.shape} viewBox={`0 0 ${SHAPE_BOX} ${SHAPE_BOX}`} aria-hidden="true" focusable="false">
      {shape(name).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/**
 * One section of the home: its tag and its form on one side, the text on the
 * other, sides alternating (docs/design/projecao.md). The two places it
 * declares, `data-tag-slot` and `data-projection-slot`, are where the
 * projection of `rebrand-04-projection` puts the tag and the form; until then
 * the tag is there and the form is a still image, with the same room.
 *
 * The section is named by its tag, and takes the focus when a link asks for it.
 * The tag is a link to the section it is in: out of the Tab order, which the
 * rail and the menu at the base already give a way to every section.
 */
export function HomeSection({
  locale,
  id,
  name,
  side,
  visual,
  children,
  className,
}: {
  locale: string;
  id: SectionKey;
  /** The name of the section, from the dictionaries: the text of its tag. */
  name: string;
  /** Where the tag and the form go. */
  side: "left" | "right";
  visual: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-tag`}
      className={clsx(styles.section, side === "left" ? styles.left : styles.right, className)}
    >
      <div className={styles.visual}>
        <div className={styles.tagSlot} data-tag-slot={id}>
          <HoloTag id={`${id}-tag`} href={sectionHref(locale, id)} place="section" tabIndex={-1}>
            {name}
          </HoloTag>
        </div>
        <div className={styles.projection} data-projection-slot={id}>
          {visual}
        </div>
      </div>
      <div className={styles.text}>{children}</div>
    </section>
  );
}
