import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/n1/kit/button";
import { Kicker } from "@/components/n1/kit/kicker";
import { ExperienceDetail } from "@/components/n1/pages/career/detail";
import { experienceItem } from "@/components/n1/pages/career/items";
import styles from "@/components/n1/pages/career/career.module.css";
import { Trail } from "@/components/n1/pages/cover";
import { lostMetadata } from "@/components/n1/pages/lost";
import pageStyles from "@/components/n1/pages/page.module.css";
import { getDictionary, hasLocale, locales } from "@/i18n/config";
import { companyName } from "@/lib/n1/career";
import { neighbours } from "@/lib/site/career";
import { pageHref } from "@/lib/site/pages";
import { pageMetadata } from "@/lib/seo";
import { timeline, timelineBySlug } from "@/lib/timeline";

export function generateStaticParams() {
  return locales.flatMap((lang) => timeline.map((t) => ({ lang, slug: t.slug })));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/career/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const entry = timelineBySlug(slug);
  if (!hasLocale(lang)) return {};
  if (!entry) return lostMetadata(lang);
  const dict = await getDictionary(lang);
  return pageMetadata(lang, `/career/${slug}`, {
    title: dict.site.meta.experience.replace("{company}", companyName(entry.company)),
    description: dict.career.details[entry.slug as keyof typeof dict.career.details]?.tagline,
  });
}

/**
 * An experience on its own page: what its window says, under the path back to
 * the career, with the newer and the older one at the end. Where the window's
 * address leads when it is opened directly, shared or loaded again.
 */
export default async function ExperiencePage({ params }: PageProps<"/[lang]/career/[slug]">) {
  const { lang, slug } = await params;
  const entry = timelineBySlug(slug);
  if (!hasLocale(lang) || !entry) notFound();

  const dict = await getDictionary(lang);
  const words = dict.site.n1.pages;
  const t = words.career;
  const item = experienceItem(lang, dict, entry);
  const items = timeline.map((other) => experienceItem(lang, dict, other));
  const { newer, older } = neighbours(items, slug);

  return (
    <article aria-labelledby="experience-title">
      <header className={pageStyles.cover}>
        <div className="frame">
          <Trail
            label={words.trail}
            steps={[{ label: dict.site.pages.career, href: pageHref(lang, "career") }, { label: item.company }]}
          />
          <Kicker>{item.current ? `${item.period} · ${t.current}` : item.period}</Kicker>
          <h1 id="experience-title" tabIndex={-1} className={pageStyles.title}>
            {item.company}
          </h1>
          <p className={styles.roleLine}>{item.role}</p>
          {item.detail && <p className={`lead ${pageStyles.lead}`}>{item.detail.tagline}</p>}
        </div>
      </header>

      <div className={`${pageStyles.paper} ${pageStyles.band}`} data-surface="paper">
        <div className={`frame ${styles.pageCase}`}>
          <ExperienceDetail item={item} labels={t.detail} />
          <nav aria-label={t.pager} className={styles.pager}>
            {newer ? (
              <ButtonLink href={newer.href} icon="left" iconBefore>
                <span className="sr-only">{t.window.newer}: </span>
                {newer.company}
              </ButtonLink>
            ) : (
              <span />
            )}
            {older && (
              <ButtonLink href={older.href} icon="right">
                <span className="sr-only">{t.window.older}: </span>
                {older.company}
              </ButtonLink>
            )}
          </nav>
        </div>
      </div>
    </article>
  );
}
