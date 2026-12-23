import Link from "next/link";
import { Icon } from "@/components/n1/kit/icon";
import { TechList } from "@/components/tech/tech-name";
import type { ExperienceItem } from "./items";
import styles from "./career.module.css";

/**
 * Every experience, newest first, on the Trajectory's line (chapters.css,
 * `#timeline`): a dot per role, the period, the company (a link to the case,
 * on its page or in its window), the role, what Marco did and the stack.
 * Each one is anchored by its slug.
 */
export function CareerList({
  items,
  label,
  labels,
}: {
  items: readonly ExperienceItem[];
  label: string;
  labels: { current: string };
}) {
  return (
    <ol className={styles.list} aria-label={label}>
      {items.map((item) => (
        <li key={item.slug} id={item.slug} className={styles.role} data-experience={item.slug} data-current={item.current || undefined} data-enter="">
          <p className={`mono ${styles.period}`}>
            {item.period}
            {item.current && <span className={styles.now}>{labels.current}</span>}
          </p>
          <h3 className={styles.company}>
            <Link href={item.href} className={styles.companyLink}>
              {item.company}
              <Icon name="right" className={styles.companyArrow} />
            </Link>
          </h3>
          <p className={styles.roleName}>{item.role}</p>
          <p className={styles.summary}>{item.summary}</p>
          <TechList names={item.tech} className={styles.stack} />
        </li>
      ))}
    </ol>
  );
}
