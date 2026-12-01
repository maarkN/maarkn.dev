import type { CSSProperties } from "react";
import { HoloLink } from "@/components/holo/link";
import type { ExperienceItem } from "@/components/site/home/experience-types";
import pageStyles from "@/components/site/page.module.css";
import { fill } from "@/lib/admin/text";
import type { TimelineAxis } from "@/lib/site/career";
import styles from "./career.module.css";

/**
 * Every experience as a bar on the years it lasted, two at once one above the
 * other (`timelineAxis`). Each bar is a link to the experience, named by its
 * company, role and period: the drawing is also a list a screen reader reads
 * and a keyboard goes through, oldest first, as the eye does. The years are
 * seen, not read. Below 980px the drawing keeps its width and scrolls on its
 * own; the page does not.
 */
export function CareerTimeline({
  axis,
  items,
  label,
}: {
  axis: TimelineAxis;
  items: readonly ExperienceItem[];
  label: string;
}) {
  const years = Array.from({ length: axis.to - axis.from + 1 }, (_, i) => axis.from + i);
  const bySlug = new Map(items.map((item) => [item.slug, item]));
  const name = fill(label, { from: axis.from, to: axis.to });

  return (
    <div className={styles.timeline} data-timeline="">
      <div className={styles.track} style={{ "--years": years.length, "--lanes": axis.lanes } as CSSProperties}>
        <ol className={styles.years} aria-hidden="true">
          {years.map((year) => (
            <li key={year}>{year}</li>
          ))}
        </ol>
        <ol className={styles.bars} aria-label={name}>
          {axis.bars.map((bar) => {
            const item = bySlug.get(bar.slug);
            if (!item) return null;
            return (
              <li
                key={bar.slug}
                data-experience={bar.slug}
                style={{ "--left": `${bar.left}%`, "--width": `${bar.width}%`, "--lane": bar.lane } as CSSProperties}
              >
                <HoloLink href={item.href} size="sm" seed={`bar-${bar.slug}`} className={styles.bar} data-open={bar.open || undefined}>
                  {bar.open && <span className={pageStyles.now} aria-hidden="true" />}
                  <span className={styles.barName}>
                    {item.company}
                    <span className={pageStyles.hidden}>
                      , {item.role}, {item.period}
                    </span>
                  </span>
                </HoloLink>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
