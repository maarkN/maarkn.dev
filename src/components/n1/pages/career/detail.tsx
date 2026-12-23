import { TechList } from "@/components/tech/tech-name";
import pageStyles from "../page.module.css";
import type { DetailLabels, ExperienceItem } from "./items";
import styles from "./career.module.css";

/**
 * The case of an experience, the same on its page and in its window: the
 * figure, what Marco owned and the highlights side by side, the context, the
 * outcome and the stack. `level` is the level of its headings: 2 on the page,
 * 3 in the window, under the window's title.
 */
export function ExperienceDetail({
  item,
  labels,
  level = 2,
}: {
  item: ExperienceItem;
  labels: DetailLabels;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  const { detail } = item;
  return (
    <div className={styles.case}>
      {item.figure && (
        <p className={styles.figure}>
          <span className={styles.figureValue}>{item.figure.value}</span>
          <span className={styles.figureLabel}>{item.figure.label}</span>
        </p>
      )}
      {detail ? (
        <>
          <div className={styles.columns}>
            <section>
              <Heading className={pageStyles.subheading}>{labels.responsibilities}</Heading>
              <ul className={styles.points}>
                {detail.responsibilities.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
            <section>
              <Heading className={pageStyles.subheading}>{labels.achievements}</Heading>
              <ul className={styles.points} data-highlights="">
                {detail.achievements.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          </div>
          <section className={styles.block}>
            <Heading className={pageStyles.subheading}>{labels.context}</Heading>
            <p className={styles.text}>{detail.context}</p>
          </section>
          <section className={styles.block}>
            <Heading className={pageStyles.subheading}>{labels.outcome}</Heading>
            <p className={styles.text}>{detail.outcome}</p>
          </section>
        </>
      ) : (
        <p className={styles.text}>{item.summary}</p>
      )}
      <section className={styles.block}>
        <Heading className={pageStyles.subheading}>{labels.stack}</Heading>
        <TechList names={item.tech} className={styles.stack} />
      </section>
    </div>
  );
}
