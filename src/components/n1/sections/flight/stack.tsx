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
 * first comes open. The car, the tunnel and the beam are stack-art.tsx.
 *
 * Not a `scene` of the shell: the stack has no CSS loop to pause, and n1.css
 * pauses every animation of a scene away from the screen, which would hold
 * the open area's reveal on its first frame (almost transparent) without
 * JavaScript and on paper. The car still joins the motion engine's frames
 * only near the screen (stack-art.tsx registers the section).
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
    >
      <StackArt>
        <N1Image name="racer" alt="" sizes="(max-width: 760px) 103vw, 61vw" className={styles.racer} />
      </StackArt>
      <div className={styles.toolkit} data-enter="">
        {s.areas.map((area, i) => (
          <Accordion key={area.name} name="stack-area" open={i === 0} summary={area.name} className={styles.tool}>
            <TechList names={area.tech} className={styles.techs} />
            <p className={styles.toolText}>{area.body}</p>
          </Accordion>
        ))}
      </div>
    </Section>
  );
}
