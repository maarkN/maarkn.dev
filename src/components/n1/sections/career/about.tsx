import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./career.module.css";

/** About me, the pilot (group 8). The shell. */
export function About({ t }: { t: N1Words }) {
  return (
    <Section id="about" className={styles.pilot} frameClassName={styles.pilotFrame} kicker={t.about.kicker} title={t.about.title} />
  );
}
