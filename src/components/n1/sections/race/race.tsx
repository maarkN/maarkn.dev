import { Kicker } from "@/components/n1/kit/kicker";
import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./race.module.css";

/**
 * The race (group 4): the opening with the page's title, the engineering lap
 * and the performance lap, over one track that stays behind the three. The
 * shells, until group 4 builds the scene.
 */
export function Race({ t }: { t: N1Words }) {
  return (
    <div className={styles.race}>
      <section id="start" aria-labelledby="start-title" className={`${styles.lap} ${styles.intro}`}>
        <div className={`frame ${styles.frame}`}>
          <div className={styles.copy}>
            <Kicker as="div" className={styles.place}>
              {t.start.place}
            </Kicker>
            <h1 id="start-title" tabIndex={-1} className={styles.name}>
              {t.start.name}
            </h1>
            <p className={styles.role}>{t.start.role}</p>
            <p className="lead">{t.start.lead}</p>
          </div>
        </div>
      </section>
      <Section
        id="engineering"
        className={`${styles.lap} ${styles.engineering}`}
        frameClassName={styles.frame}
        kicker={t.engineering.kicker}
        title={t.engineering.title}
      />
      <Section
        id="performance"
        className={`${styles.lap} ${styles.performance}`}
        frameClassName={styles.frame}
        kicker={t.performance.kicker}
        title={t.performance.title}
      />
    </div>
  );
}
