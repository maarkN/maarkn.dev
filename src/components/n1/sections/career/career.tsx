import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./career.module.css";

/** The career, on paper (group 8). The shell. */
export function Career({ t }: { t: N1Words }) {
  return <Section id="career" className={styles.career} kicker={t.career.kicker} title={t.career.title} />;
}
