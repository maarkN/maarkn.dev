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
 * seen, not read. A bar too short for its name shows it whole while pointed
 * at, focused or lit from the list, growing towards the middle of the years.
 * Narrower than the drawing, it scrolls on its own (the page does not), with
 * each name kept in view while its bar is, and an edge that fades where more
 * of it is hidden.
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
                data-end={bar.left + bar.width / 2 > 50 || undefined}
                style={
                  {
                    "--left": `${bar.left}%`,
                    "--right": `${Math.max(0, 100 - bar.left - bar.width)}%`,
                    "--width": `${bar.width}%`,
                    "--lane": bar.lane,
                  } as CSSProperties
                }
              >
                <Link
                  href={item.href}
                  className={styles.bar}
                  data-open={bar.open || undefined}
                  aria-label={`${item.company}, ${item.role}, ${item.period}`}
                >
                  <span className={styles.barName}>{item.company}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
