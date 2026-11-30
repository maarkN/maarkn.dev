import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HoloAnchor } from "@/components/holo/link";
import styles from "@/components/site/channels/channels.module.css";
import pageStyles from "@/components/site/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { routeAlternates } from "@/lib/seo";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/links">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: "Links",
    description: "All the ways to find and reach Marco Filho on the internet.",
    alternates: routeAlternates(lang, "/links"),
  };
}

const strip = (url: string) => url.replace(/^https?:\/\//i, "");

/**
 * Every way to reach Marco, for a profile or a bio: email, LinkedIn, GitHub,
 * WhatsApp, the CV and Instagram, each a button that fills the width of a
 * phone, and whether he is available. No photograph.
 */
export default async function LinksPage({ params }: PageProps<"/[lang]/links">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = await getDictionary(lang);
  const t = dict.links;
  const l = t.links;
  const away = { target: "_blank", rel: "noopener noreferrer" } as const;
  const channels = [
    { key: "email", label: l.email.label, value: site.email, href: `mailto:${site.email}` },
    { key: "linkedin", label: l.linkedin.label, value: strip(site.social.linkedin), href: site.social.linkedin, ...away },
    { key: "github", label: l.github.label, value: strip(site.social.github), href: site.social.github, ...away },
    { key: "whatsapp", label: l.whatsapp.label, value: site.phone, href: site.social.whatsapp, ...away },
    {
      key: "cv",
      label: l.cv.label,
      value: `${site.cvPath.split("/").pop()} · ${l.cv.hint}`,
      href: site.cvPath,
      ...away,
    },
    { key: "instagram", label: l.instagram.label, value: strip(site.social.instagram), href: site.social.instagram, ...away },
  ];

  return (
    <main id="content" tabIndex={-1} className={`site-root ${pageStyles.page} ${styles.links}`}>
      <header className={styles.head}>
        <h1 tabIndex={-1}>
          {t.name} <span className={styles.nick}>· {site.nick}</span>
        </h1>
        <p className={styles.role}>{t.role}</p>
        <p className={pageStyles.lead}>{t.bio}</p>
        {site.available && (
          <p className={styles.available}>
            <span className={pageStyles.now} aria-hidden="true" />
            {t.available}
          </p>
        )}
      </header>
      <ul className={styles.channels} aria-label={dict.site.channels.label}>
        {channels.map(({ key, label, value, ...link }) => (
          <li key={key}>
            <HoloAnchor {...link} size="lg" seed={`link-${key}`} className={styles.channel}>
              <span className={styles.channelLabel}>{label}</span>
              <span className={styles.channelValue}>{value}</span>
              {"target" in link && <span className={pageStyles.hidden}>{dict.site.channels.newTab}</span>}
            </HoloAnchor>
          </li>
        ))}
      </ul>
    </main>
  );
}
