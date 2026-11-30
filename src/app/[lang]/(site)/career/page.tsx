import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HoloCard } from "@/components/holo/card";
import { CareerExplorer } from "@/components/site/career/career-explorer";
import styles from "@/components/site/career/career.module.css";
import { experienceItem } from "@/components/site/career/items";
import { CareerTimeline } from "@/components/site/career/timeline";
import pageStyles from "@/components/site/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { timelineAxis } from "@/lib/site/career";
import { routeAlternates } from "@/lib/seo";
import { timeline } from "@/lib/timeline";

// The experience that goes on is drawn up to this month: built once a day.
export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/[lang]/career">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: "Career — every role at a glance",
    description:
      "Every role Marco Filho has shipped from, in chronological order — open any position for the full case.",
    alternates: routeAlternates(lang, "/career"),
  };
}

/**
 * The career: every experience on a timeline, two at once one above the other,
 * and in a list, newest first, each one anchored by its slug (`#nectar-crm`).
 * Choosing one opens it in a window over the page, with its own address; that
 * address, opened directly, is its page.
 */
export default async function CareerPage({ params }: PageProps<"/[lang]/career">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = await getDictionary(lang);
  const t = dict.site.career;
  const items = timeline.map((entry) => experienceItem(lang, dict, entry));

  return (
    <>
      <header className={pageStyles.head}>
        <h1 tabIndex={-1}>{t.title}</h1>
        <p className={pageStyles.lead}>{t.lead}</p>
      </header>

      <CareerExplorer
        items={items}
        labels={{ ...dict.career.chrome, stack: t.stack, ...t.window }}
      >
        <CareerTimeline axis={timelineAxis(timeline, new Date())} items={items} label={t.timeline} />

        <h2 className={styles.listTitle}>{t.list}</h2>
        <ol className={styles.list}>
          {items.map((item) => (
            <li key={item.slug} id={item.slug} data-experience={item.slug}>
              <HoloCard title={item.company} href={item.href}>
                <p className={styles.cardRole}>{item.role}</p>
                <p className={styles.cardWhen}>
                  {item.current && <span className={pageStyles.now} aria-hidden="true" />}
                  {item.period}
                </p>
                <p className={styles.cardSummary}>{item.summary}</p>
                <ul className={styles.stack}>
                  {item.tech.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </HoloCard>
            </li>
          ))}
        </ol>
      </CareerExplorer>
    </>
  );
}
