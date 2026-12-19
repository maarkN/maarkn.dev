import { N1Image } from "@/components/n1/image/n1-image";
import { Accordion } from "@/components/n1/kit/accordion";
import { TechList } from "@/components/tech/tech-name";
import { Section } from "../shell";
import type { N1Words } from "../types";
import styles from "./flight.module.css";
import { StackArt } from "./stack-art";

/**
 * The stack (spec `site-home`, "Stack"): four areas, each with its
 * technologies (with their logos, `TechList`) and where Marco used them,
 * beside a race car in a wind tunnel. The areas are `<details>` of one group,
 * so they open and close without JavaScript and only one stays open; the
 * first comes open, and an open one shows a minus, as in the prototype. The
 * car, the tunnel and the beam are stack-art.tsx.
 *
 * A `scene` of the shell, as every section with motion: away from the screen
 * its CSS animations wait, only on a screen with scripts (n1.css), so the
 * open area is whole without JavaScript and on paper. The car joins the
 * motion engine's frames only near the screen (stack-art.tsx registers the
 * section).
 */
export function Stack({ t }: { t: N1Words }) {
  const s = t.stack;
  return (
    <Section
      id="stack"
      className={styles.stack}
      frameClassName={styles.stackFrame}
      kicker={s.kicker}
      title={s.title}
      scene
    >
      <StackArt>
        <N1Image name="racer" alt="" sizes="(max-width: 760px) 103vw, 61vw" className={styles.racer} />
      </StackArt>
      <div className={styles.toolkit} data-enter="">
        {s.areas.map((area, i) => (
          <Accordion
            key={area.name}
            name="stack-area"
            open={i === 0}
            openIcon="minus"
            summary={area.name}
            className={styles.tool}
          >
            <TechList names={area.tech} className={styles.techs} />
            <p className={styles.toolText}>{area.body}</p>
          </Accordion>
        ))}
      </div>
    </Section>
  );
}
