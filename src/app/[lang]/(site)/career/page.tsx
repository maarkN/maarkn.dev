import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonAnchor, ButtonLink } from "@/components/n1/kit/button";
import { Kicker } from "@/components/n1/kit/kicker";
import { CareerExplorer } from "@/components/n1/pages/career/explorer";
import { experienceItem } from "@/components/n1/pages/career/items";
import { CareerList } from "@/components/n1/pages/career/list";
import { CareerTimeline } from "@/components/n1/pages/career/timeline";
import styles from "@/components/n1/pages/career/career.module.css";
import { Numbers, PageCover } from "@/components/n1/pages/cover";
import pageStyles from "@/components/n1/pages/page.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { timelineAxis } from "@/lib/site/career";
import { pageHref } from "@/lib/site/pages";
import { pageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";
import { timeline } from "@/lib/timeline";

// The experience that goes on is drawn up to this month: built once a day.
export const revalidate = 86400;

export async function generateMetadata({ params }: PageProps<"/[lang]/career">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const { site: words } = await getDictionary(lang);
  return pageMetadata(lang, "/career", {
    title: words.pages.career,
    description: words.n1.pages.career.lead,
  });
}

/**
 * The career, in N1: the numbers, every experience on the years it lasted
 * (two at once one above the other), and the Trajectory's line, newest first,
 * each one anchored by its slug (`#nectar-crm`). Choosing one opens it in a
 * window over the page, with its own address; that address, opened directly,
 * is its page.
 */
export default async function CareerPage({ params }: PageProps<"/[lang]/career">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const dict = await getDictionary(lang);
  const words = dict.site.n1.pages;
  const t = words.career;
  const numbers = dict.bigNumbers.items;
  const items = timeline.map((entry) => experienceItem(lang, dict, entry));
  const axis = timelineAxis(timeline, new Date());

  return (
    <>
      <PageCover kicker={fill(t.kicker, { from: axis.from })} title={t.title} lead={t.lead}>
        <div className={pageStyles.actions}>
          <ButtonAnchor href={site.cvPath} variant="primary" icon="download" download>
            {words.summary.actions.cv}
          </ButtonAnchor>
          <ButtonLink href={pageHref(lang, "summary")} variant="ghost" icon="right">
            {dict.site.pages.summary}
          </ButtonLink>
        </div>
      </PageCover>

      {/* The window opens from inside the explorer, so the explorer wraps the
          paper band instead of sitting in it: a window is dark, and the paper
          would lend it its colours. */}
      <CareerExplorer items={items} labels={{ ...t.detail, ...t.window }}>
        <div className={`${pageStyles.paper} ${pageStyles.band}`} data-surface="paper">
          <div className="frame">
            <Numbers
              label={t.numbers}
              className={styles.numbersRow}
              items={[
                { key: "years", value: numbers.years.value, label: numbers.years.label },
                { key: "projects", value: numbers.projects.value, label: numbers.projects.label },
                { key: "llm", value: numbers.stacks.value, label: numbers.stacks.label },
                { key: "mentor", value: t.mentor.value, label: t.mentor.label },
              ]}
            />

            <section aria-labelledby="career-years">
              <div className={styles.yearsHead}>
                <h2 id="career-years" className={pageStyles.subheading}>
                  {t.timelineTitle}
                </h2>
              </div>
              <CareerTimeline axis={axis} items={items} label={t.timeline} />
            </section>

            <section className={styles.layout} aria-labelledby="career-roles">
              <div className={styles.layoutTitle}>
                <Kicker>{t.list}</Kicker>
                <h2 id="career-roles" className={pageStyles.heading}>
                  {t.listTitle}
                </h2>
              </div>
              <CareerList items={items} label={t.list} labels={t} />
            </section>
          </div>
        </div>
      </CareerExplorer>
    </>
  );
}
