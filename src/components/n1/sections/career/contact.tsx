import { N1Image } from "@/components/n1/image/n1-image";
import { Kicker } from "@/components/n1/kit/kicker";
import { site } from "@/lib/site";
import { SectionTitle } from "../shell";
import type { N1Words } from "../types";
import { CopyEmail, WriteMessage } from "./contact-actions";
import { HangarArt } from "./hangar-art";
import { SectionRoot } from "./section-root";
import styles from "./contact.module.css";

/**
 * Contact, the hangar (spec site-home, "Contato"): the invitation, the email
 * as a link with a button that copies it, and "Escrever mensagem", which
 * opens the contact form in a window. The hangar comes closer as the section
 * rises (hangar-art.tsx). Without JavaScript the email and its link are all
 * there is; the foot lies over the end of the section.
 */
export function Contact({ t }: { t: N1Words }) {
  const words = t.contact;
  return (
    <SectionRoot id="contact" className={styles.hangar}>
      <HangarArt className={styles.art}>
        <N1Image name="hangar" alt="" sizes="100vw" className={styles.artImage} />
      </HangarArt>
      <div className={`frame ${styles.frame}`}>
        <div className={styles.words} data-enter="">
          <Kicker>{words.kicker}</Kicker>
          <SectionTitle id="contact" className={styles.title}>
            {words.title}
          </SectionTitle>
          <p className={`body ${styles.body}`}>{words.body}</p>
          <p className={styles.email}>
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <CopyEmail email={site.email} label={words.copy} copied={t.chrome.copied} className={styles.js} />
          </p>
          <WriteMessage
            email={site.email}
            labels={words}
            closeLabel={t.chrome.close}
            className={`${styles.js} ${styles.write}`}
          />
        </div>
      </div>
      <noscript>
        <style>{`.${styles.js}{display:none!important}`}</style>
      </noscript>
    </SectionRoot>
  );
}
