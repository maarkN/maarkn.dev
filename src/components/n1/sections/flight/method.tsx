import { N1Image } from "@/components/n1/image/n1-image";
import { Kicker } from "@/components/n1/kit/kicker";
import { Section } from "../shell";
import type { N1Words } from "../types";
import { Flight } from "./flight";
import styles from "./flight.module.css";

/** On a phone a scene is 80% of the screen's height, wider than the screen; elsewhere it covers it. */
const COVER = "(max-width: 760px) 310vw, 112vw";

/**
 * How I work, the flight (spec `site-home`, "Como trabalho"): four scenes,
 * from the F1 cockpit to the airliner's flight deck, the cabin intercom and
 * the passengers, each with its title and text. The section's heading is its
 * name, styled as the kicker; each scene's title is an `h3`. Everything comes
 * from the server: without JavaScript the four scenes read one after another,
 * with the languages; the film through the four scenes, the indicator on
 * the steps and the choice of a scene are flight.tsx.
 */
export function Method({ t }: { t: N1Words }) {
  const m = t.method;
  return (
    <Section
      id="method"
      className={styles.flight}
      frameClassName={styles.flightFrame}
      title={<Kicker as="span">{m.kicker}</Kicker>}
      scene
    >
      <Flight
        scenes={m.scenes}
        labels={{
          scenes: m.scenesLabel,
          previous: m.previous,
          next: m.next,
          languages: m.languages,
          failover: m.failover,
        }}
        pictures={[
          <N1Image key="cockpit" name="cockpit" alt="" sizes={COVER} className={styles.cover} />,
          <N1Image key="deck" name="flightdeck" alt="" sizes={COVER} className={styles.cover} />,
          <N1Image
            key="intercom"
            name="intercom"
            alt=""
            sizes="(max-width: 760px) 140vw, 55vw"
            className={styles.intercom}
          />,
          <N1Image key="cabin" name="cabin" alt="" sizes={COVER} className={styles.cover} />,
        ]}
      />
    </Section>
  );
}
