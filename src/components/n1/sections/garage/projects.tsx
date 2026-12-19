import Link from "next/link";
import { N1Image } from "@/components/n1/image/n1-image";
import { Icon } from "@/components/n1/kit/icon";
import type { DemoMedia } from "@/components/n1/phone/demos/types";
import { TechList } from "@/components/tech/tech-name";
import type { Locale } from "@/i18n/config";
import { N1_IMAGES, N1_VECTORS, type N1ImageName } from "@/lib/n1/images";
import { APP_KEYS, PHONE_APPS, siteHost, type AppKey } from "@/lib/n1/phone/apps";
import { getAllProjects } from "@/lib/projects-repo";
import { pageHref } from "@/lib/site/pages";
import { Section } from "../shell";
import type { N1Words } from "../types";
import { Garage, type GarageApp } from "./garage";
import styles from "./garage.module.css";

/*
 * Projects, on paper (spec "Garagem de projetos", T7): the phone with the
 * three apps, the list of them beside it and the case of the one open. The
 * server renders everything readable and still: without JavaScript the list
 * leads to each project's page and says what each one was, and the phone
 * shows its home screen. The demos themselves are not here: the phone
 * downloads them (src/components/n1/phone/).
 */

const ICONS: Record<AppKey, N1ImageName> = {
  "remote-harness": "app-rh",
  dermagenix: "app-dg",
  doctorx: "app-dx",
};

/** The smallest width of an image, AVIF and WebP: what a few pixels of it need. */
function smallest(name: N1ImageName) {
  const variant = N1_IMAGES[name].variants[0];
  return { avif: variant.avif.src, webp: variant.webp.src };
}

export async function Projects({ t, lang }: { t: N1Words; lang: Locale }) {
  const words = t.projects;
  const published = new Set((await getAllProjects(lang)).map((project) => project.slug));
  const projectsPage = pageHref(lang, "projects");

  const apps: GarageApp[] = APP_KEYS.map((key) => {
    const app = PHONE_APPS[key];
    const copy = words.apps[key];
    const href = published.has(app.slug) ? `${projectsPage}/${app.slug}` : null;
    return {
      key,
      name: app.name,
      type: copy.type,
      href,
      icon: <N1Image name={ICONS[key]} alt="" sizes="(max-width: 760px) 76px, 64px" />,
      details: (
        <div className={styles.details}>
          <p>{copy.role}</p>
          <p>{copy.text}</p>
          <TechList names={app.stack} className={styles.stack} />
        </div>
      ),
      panel: (
        <>
          <p className={styles.role}>{copy.role}</p>
          <h3>{app.name}</h3>
          <p className={styles.text}>{copy.text}</p>
          <TechList names={app.stack} className={styles.stack} />
          <p className={styles.hint}>
            <Icon name="bolt" />
            <span>{copy.how}</span>
          </p>
          <p className={styles.links}>
            <a href={app.url} target="_blank" rel="noopener noreferrer">
              {siteHost(app.url)}
              <Icon name="ne" />
              <span className="sr-only"> ({words.newTab})</span>
            </a>
            {href && (
              <Link href={href}>
                {words.project}
                <Icon name="right" />
              </Link>
            )}
          </p>
        </>
      ),
    };
  });

  const media: DemoMedia = {
    rh: smallest("app-rh"),
    agent: smallest("agent"),
    doctorx: N1_VECTORS.doctorx.src.src,
  };

  return (
    <Section id="projects" className={styles.garage} frameClassName={styles.showcase} kicker={words.kicker} title={words.title} scene>
      <Garage
        lang={lang}
        apps={apps}
        media={media}
        words={{
          list: words.list,
          phone: words.phone,
          homeScreen: words.homeScreen,
          expand: words.expand,
          demo: words.demo,
          notification: words.notification,
          talk: words.talk,
          close: t.chrome.close,
          copied: t.chrome.copied,
        }}
        body={<p className="body">{words.body}</p>}
        start={
          <>
            <div className={styles.stripes} aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <p className={styles.kicker}>{words.start.kicker}</p>
            <h3>{words.start.title}</h3>
            <p className={styles.text}>{words.start.text}</p>
            <div className={styles.gesture}>
              <i aria-hidden="true" />
              {words.start.gesture}
            </div>
          </>
        }
        wallpaper={<N1Image name="helmet" alt="" sizes="(max-width: 760px) 460px, 680px" />}
      />
    </Section>
  );
}
