import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./flight.module.css";

/** The stack (group 7). The shell. */
export function Stack({ t }: { t: N1Words }) {
  return (
    <Section id="stack" className={styles.stack} frameClassName={styles.stackFrame} kicker={t.stack.kicker} title={t.stack.title} />
  );
}
