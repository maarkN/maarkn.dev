import { N1Image, srcSet } from "@/components/n1/image/n1-image";
import { Icon } from "@/components/n1/kit/icon";
import { Kicker } from "@/components/n1/kit/kicker";
import { N1_IMAGES } from "@/lib/n1/images";
import { site } from "@/lib/site";
import { SectionTitle } from "../shell";
import type { N1Words } from "../types";
import { PlaylistButton } from "./playlist-button";
import { Portrait } from "./portrait";
import { SectionRoot } from "./section-root";
import styles from "./about.module.css";

const phones = N1_IMAGES.phones;

/**
 * About me, the pilot (spec site-home, "Sobre mim"): the photo inside the
 * ring of marks, which opens as a helmet rises and goes (portrait.tsx), the
 * two paragraphs, GitHub, LinkedIn and the Playlist. Without JavaScript the
 * photo is whole, there is no helmet and no Playlist.
 */
export function About({ t }: { t: N1Words }) {
  const words = t.about;
  return (
    <SectionRoot id="about" className={styles.pilot}>
      <div className={`frame ${styles.split}`}>
        <Portrait
          photo={<N1Image name="pilot" alt={words.photo} sizes="460px" className={styles.photo} />}
          helmet={
            <N1Image
              name="helmet"
              alt=""
              sizes="(max-width: 760px) 100vw, 55vw"
              className={styles.helmetImage}
            />
          }
        />
        <div className={styles.bio} data-enter="">
          <Kicker>{words.kicker}</Kicker>
          <SectionTitle id="about" className={styles.title}>
            {words.title}
          </SectionTitle>
          <p className="body">{words.body.first}</p>
          <p className="body">{words.body.second}</p>
          <ul className={styles.social} aria-label={words.links}>
            {(
              [
                ["GitHub", site.social.github],
                ["LinkedIn", site.social.linkedin],
              ] as const
            ).map(([name, href]) => (
              <li key={name}>
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {name}
                  <Icon name="ne" />
                  <span className="sr-only"> {words.newTab}</span>
                </a>
              </li>
            ))}
            <li>
              <PlaylistButton
                labels={words.playlist}
                closeLabel={t.chrome.close}
                art={{
                  avif: srcSet("phones", "avif"),
                  webp: srcSet("phones", "webp"),
                  src: phones.variants[0].webp.src,
                  width: phones.width,
                  height: phones.height,
                }}
              />
            </li>
          </ul>
        </div>
      </div>
      <noscript>
        <style>{`.${styles.js}{display:none!important}`}</style>
      </noscript>
    </SectionRoot>
  );
}
