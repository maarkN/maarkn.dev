import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./garage.module.css";

/** The projects, on paper, with the phone of the demos (group 5). The shell. */
export function Projects({ t }: { t: N1Words }) {
  return (
    <Section
      id="projects"
      className={styles.garage}
      frameClassName={styles.showcase}
      kicker={t.projects.kicker}
      title={t.projects.title}
    />
  );
}
