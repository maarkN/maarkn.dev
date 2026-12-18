import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./career.module.css";

/** Contact, the hangar, with the foot lying over its end (group 8). The shell. */
export function Contact({ t }: { t: N1Words }) {
  return (
    <Section id="contact" className={styles.hangar} frameClassName={styles.hangarFrame} kicker={t.contact.kicker} title={t.contact.title} />
  );
}
