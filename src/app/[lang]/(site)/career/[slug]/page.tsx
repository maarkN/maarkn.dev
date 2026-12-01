import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BeamLink } from "@/components/holo/link";
import styles from "@/components/site/career/career.module.css";
import { ExperienceDetail } from "@/components/site/career/experience-detail";
import { experienceItem } from "@/components/site/career/items";
import pageStyles from "@/components/site/page.module.css";
import { getDictionary, hasLocale, locales } from "@/i18n/config";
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
  if (!entry || !hasLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return pageMetadata(lang, `/career/${slug}`, {
    title: dict.site.meta.experience.replace("{company}", entry.company),
    description: dict.career.details[entry.slug as keyof typeof dict.career.details]?.tagline,
  });
}

/**
 * An experience on its own page: what its window says, under the path back to
 * the career, with the newer and the older one at the end. Where a shared
 * address of a window lands.
 */
export default async function ExperiencePage({ params }: PageProps<"/[lang]/career/[slug]">) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();
  const entry = timelineBySlug(slug);
  if (!entry) notFound();

  const dict = await getDictionary(lang);
  const t = dict.site.career;
  const item = experienceItem(lang, dict, entry);
  const { newer, older } = neighbours(timeline, slug);
  const career = pageHref(lang, "career");

  return (
    <article className={styles.page} aria-labelledby="experience-title">
      <nav aria-label={t.trail} className={pageStyles.trail}>
        <ol>
          <li>
            <BeamLink href={career}>{dict.site.pages.career}</BeamLink>
          </li>
          <li aria-current="page">{item.company}</li>
        </ol>
      </nav>
      <h1 id="experience-title" className={styles.pageTitle} tabIndex={-1}>
        {item.company}
      </h1>
      <ExperienceDetail item={item} labels={{ ...dict.career.chrome, stack: t.stack }} level={2} />
      {(newer || older) && (
        <p className={styles.around}>
          {newer ? (
            <BeamLink href={`${career}/${newer.slug}`}>
              ← {t.window.newer}: {newer.company}
            </BeamLink>
          ) : (
            <span />
          )}
          {older && (
            <BeamLink href={`${career}/${older.slug}`}>
              {t.window.older}: {older.company} →
            </BeamLink>
          )}
        </p>
      )}
    </article>
  );
}
