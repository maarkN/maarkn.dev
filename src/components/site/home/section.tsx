import type { ReactNode } from "react";
import { clsx } from "clsx";
import { HoloTag } from "@/components/holo/tag";
import { sectionHref, type LegacySectionKey as SectionKey } from "@/lib/site/pages";
import { shape, SHAPE_BOX, type ShapeKey } from "@/lib/site/shapes";
import styles from "./home.module.css";

/**
 * The forms the projection takes where a still image is (`data-form`): its
 * own, and for the chaos of "What I solve" the grid it becomes as the
 * section is read.
 */
const FORMS: Partial<Record<ShapeKey, string>> = { chaos: "chaos grid" };

/** The still image of a form: decoration, dotted lines in the beam. */
export function Shape({ name }: { name: ShapeKey }) {
  return (
    <svg
      className={styles.shape}
      viewBox={`0 0 ${SHAPE_BOX} ${SHAPE_BOX}`}
      aria-hidden="true"
      focusable="false"
      data-form={FORMS[name] ?? name}
    >
      {shape(name).map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

/** Two shards of the HUD at the corners of the form, a little off the page's pace when it scrolls (`data-shard`: how much). */
export function Shards() {
  return (
    <>
      <span className={`${styles.shard} ${styles.bars}`} aria-hidden="true" data-shard="0.08" />
      <span className={`${styles.shard} ${styles.slash}`} aria-hidden="true" data-shard="0.14" />
    </>
  );
}

/**
 * One section of the home: its tag and its form on one side, the text on the
 * other, sides alternating (docs/design/projecao.md). It declares two places,
 * `data-tag-slot` and `data-projection-slot`: the projection (src/components/
 * site/stage) goes where the form is, and the tag shows in its slot while the
 * section is being read and not found yet (`data-tag`, from the tracker).
 * Without the projection the form is a still image, in the same room;
 * without JavaScript every tag shows. The text is a reading zone
 * (`data-reading`): the projection fades behind it.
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
        <div className={styles.tagSlot} data-tag-slot={id} data-reading="">
          <HoloTag id={`${id}-tag`} href={sectionHref(locale, id)} place="section" tabIndex={-1}>
            {name}
          </HoloTag>
        </div>
        <div className={styles.projection} data-projection-slot={id}>
          {visual}
          <Shards />
        </div>
      </div>
      <div className={styles.text} data-reading="">
        {children}
      </div>
    </section>
  );
}
