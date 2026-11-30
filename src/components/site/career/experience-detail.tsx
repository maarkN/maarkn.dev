import type { ExperienceItem } from "@/components/site/home/experience-types";
import pageStyles from "@/components/site/page.module.css";
import styles from "./career.module.css";

export type DetailLabels = {
  context: string;
  responsibilities: string;
  achievements: string;
  outcome: string;
  stack: string;
};

/**
 * What an experience says, the same in its window and on its own page: when,
 * the role, the line that sums it up and its number, the highlights beside
 * what was led, the context, the outcome and the stack. The company is the
 * title of whoever shows it: the window's, or the page's `h1`. Only markup,
 * so the server and the window render the same thing.
 */
export function ExperienceDetail({
  item,
  labels,
  level,
}: {
  item: ExperienceItem;
  labels: DetailLabels;
  /** Of the headings inside: under the page's `h1`, 2; under the window's `h2`, 3. */
  level: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  const { detail } = item;
  return (
    <div className={styles.detail}>
      <p className={styles.when}>
        {item.current && <span className={pageStyles.now} aria-hidden="true" />}
        {item.period}
      </p>
      <p className={styles.role}>{item.role}</p>
      {detail && <p className={styles.tagline}>{detail.tagline}</p>}
      {item.figure && (
        <p className={styles.figure}>
          <strong>{item.figure.value}</strong>
          <span>{item.figure.label}</span>
        </p>
      )}
      {detail && (
        <>
          <div className={styles.columns}>
            <section>
              <Heading>{labels.achievements}</Heading>
              <ul className={styles.points}>
                {detail.achievements.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
            <section>
              <Heading>{labels.responsibilities}</Heading>
              <ul className={styles.points}>
                {detail.responsibilities.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          </div>
          <section>
            <Heading>{labels.context}</Heading>
            <p>{detail.context}</p>
          </section>
          <section>
            <Heading>{labels.outcome}</Heading>
            <p>{detail.outcome}</p>
          </section>
        </>
      )}
      {item.tech.length > 0 && (
        <section>
          <Heading>{labels.stack}</Heading>
          <ul className={styles.stack}>
            {item.tech.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
