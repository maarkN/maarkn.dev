import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./talk.module.css";

/** Talk+, the API and the call (group 6). The shell. */
export function Talk({ t }: { t: N1Words }) {
  return <Section id="talk" className={styles.api} kicker={t.talk.kicker} title={t.talk.title} />;
}
