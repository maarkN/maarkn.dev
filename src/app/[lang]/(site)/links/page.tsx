import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Icon } from "@/components/n1/kit/icon";
import { Kicker } from "@/components/n1/kit/kicker";
import styles from "@/components/n1/pages/links/links.module.css";
import pageStyles from "@/components/n1/pages/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import type { IconName } from "@/lib/n1/icons";
import { pageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/links">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const { site: words } = await getDictionary(lang);
  return pageMetadata(lang, "/links", { title: words.pages.links, description: words.meta.links });
}

const strip = (url: string) => url.replace(/^https?:\/\//i, "");

type Channel = { key: string; icon: IconName; label: string; value: string; href: string; away?: boolean; file?: boolean };

/**
 * Every way to reach Marco, for a profile or a bio, in N1: his name, role,
 * three lines about him and whether he is available, then email, LinkedIn,
 * GitHub, WhatsApp, the CV and Instagram, each a row the width of a phone. No
 * photograph.
 */
export default async function LinksPage({ params }: PageProps<"/[lang]/links">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const words = (await getDictionary(lang)).site.n1.pages;
  const t = words.links;
  const c = t.channels;
  const channels: Channel[] = [
    { key: "email", icon: "mail", label: c.email, value: site.email, href: `mailto:${site.email}` },
    { key: "linkedin", icon: "case", label: c.linkedin, value: strip(site.social.linkedin), href: site.social.linkedin, away: true },
    { key: "github", icon: "braces", label: c.github, value: strip(site.social.github), href: site.social.github, away: true },
    { key: "whatsapp", icon: "chat", label: c.whatsapp, value: site.phone, href: site.social.whatsapp, away: true },
    { key: "cv", icon: "download", label: c.cv, value: `${site.cvPath.split("/").pop()} · ${t.cvHint}`, href: site.cvPath, file: true },
    { key: "instagram", icon: "heart", label: c.instagram, value: strip(site.social.instagram), href: site.social.instagram, away: true },
  ];
  const [first, ...rest] = t.role.split(" / ");

  return (
    <main id="content" tabIndex={-1} className="n1-root">
      <div className={`${pageStyles.cover} ${styles.page}`}>
        <div className={`frame ${styles.layout}`}>
          <div>
            <Kicker>{t.kicker}</Kicker>
            <h1 tabIndex={-1} className={styles.name}>
              {site.name}
              <em>.</em>
            </h1>
            <p className={styles.role} lang={t.roleLang === lang ? undefined : t.roleLang}>
              {first}
              {rest.map((part) => (
                <span key={part}>
                  <em> / </em>
                  {part}
                </span>
              ))}
            </p>
            <p className={`lead ${pageStyles.lead}`}>{t.bio}</p>
            {site.available && <p className={styles.available}>{t.available}</p>}
          </div>
          <ul className={styles.channels} aria-label={t.label}>
            {channels.map(({ key, icon, label, value, href, away, file }) => (
              <li key={key}>
                <a
                  href={href}
                  className={styles.channel}
                  {...(away && { target: "_blank", rel: "noopener noreferrer" })}
                  {...(file && { download: "" })}
                >
                  <span className={styles.glyph}>
                    <Icon name={icon} />
                  </span>
                  <span className={styles.channelBody}>
                    <span className={styles.channelLabel}>{label}</span>
                    <span className={styles.channelValue}>{value}</span>
                  </span>
                  <Icon name={away ? "ne" : file ? "download" : "right"} className={styles.arrow} />
                  {away && <span className="sr-only"> ({words.newTab})</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
