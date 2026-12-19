import Link from "next/link";
import type { CSSProperties } from "react";
import { fill } from "@/lib/admin/text";
import type { TimelineAxis } from "@/lib/site/career";
import type { ExperienceItem } from "./items";
import styles from "./career.module.css";

/**
 * Every experience as a bar on the years it lasted, two at once one above the
 * other (`timelineAxis`). Each bar is a link to the experience, named by its
 * company, role and period: the drawing is also a list a screen reader reads
 * and a keyboard goes through, oldest first, as the eye does. The years are
 * seen, not read. Narrower than the drawing, it scrolls on its own; the page
 * does not.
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
  return (
    <div className={styles.timeline} data-timeline="">
      <div className={styles.track} style={{ "--years": years.length, "--lanes": axis.lanes } as CSSProperties}>
        <ol className={styles.years} aria-hidden="true">
          {years.map((year) => (
            <li key={year}>{year}</li>
          ))}
        </ol>
        <ol className={styles.bars} aria-label={fill(label, { from: axis.from, to: axis.to })}>
          {axis.bars.map((bar) => {
            const item = bySlug.get(bar.slug);
            if (!item) return null;
            return (
              <li
                key={bar.slug}
                data-experience={bar.slug}
                style={{ "--left": `${bar.left}%`, "--width": `${bar.width}%`, "--lane": bar.lane } as CSSProperties}
              >
                <Link href={item.href} className={styles.bar} data-open={bar.open || undefined}>
                  <span className={styles.barName}>
                    {item.company}
                    <span className="sr-only">
                      , {item.role}, {item.period}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
