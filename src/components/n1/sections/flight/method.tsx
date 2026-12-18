import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./flight.module.css";

/** How I work, the flight (group 7). The shell. */
export function Method({ t }: { t: N1Words }) {
  return (
    <Section
      id="method"
      className={styles.flight}
      frameClassName={styles.flightFrame}
      kicker={t.method.kicker}
      title={t.method.title}
    />
  );
}
