import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download, Mail } from "lucide-react";
import { BeamLink, HoloAnchor } from "@/components/holo/link";
import { experienceItem } from "@/components/site/career/items";
import pageStyles from "@/components/site/page.module.css";
import { CopySummary } from "@/components/site/summary/copy-summary";
import styles from "@/components/site/summary/summary.module.css";
import { TechList } from "@/components/tech/tech-name";
import { getDictionary, hasLocale } from "@/i18n/config";
import { langAttr } from "@/lib/project-text";
import { getSuccessCases } from "@/lib/projects-repo";
import { SITE_URL, routeAlternates } from "@/lib/seo";
import { site } from "@/lib/site";
import { RECENT_EXPERIENCES } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import { summaryFacts, summaryText } from "@/lib/site/summary";
import { timeline } from "@/lib/timeline";

// The cases come from the database: saving one in the backoffice revalidates
// this path (`revalidateProjectPages` in `@/lib/project-revalidation`).
export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/summary">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return {
    title: dict.site.summary.title,
    description: dict.site.summary.lead,
    alternates: routeAlternates(lang, "/summary"),
  };
}

const strip = (url: string) => url.replace(/^https?:\/\//i, "");

/**
 * The 1-minute summary, for whoever screens résumés: the facts (role,
 * seniority, today, what Marco is looking for, format, place, languages,
 * stack, AI), five deliveries, the latest roles and the success cases, with
 * the CV and the email at hand. It copies as plain text with the contacts, and
 * prints on one page.
 */
export default async function SummaryPage({ params }: PageProps<"/[lang]/summary">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const [dict, cases] = await Promise.all([getDictionary(lang), getSuccessCases(lang)]);
  const t = dict.site.summary;
  const facts = summaryFacts(dict, lang, site.available);
  const latest = timeline.slice(0, RECENT_EXPERIENCES).map((entry) => experienceItem(lang, dict, entry));
  const projects = pageHref(lang, "projects");
  const channels = [
    { label: dict.links.links.email.label, value: site.email, href: `mailto:${site.email}` },
    { label: dict.links.links.linkedin.label, value: strip(site.social.linkedin), href: site.social.linkedin },
    { label: dict.links.links.github.label, value: strip(site.social.github), href: site.social.github },
    { label: dict.links.links.whatsapp.label, value: site.phone, href: site.social.whatsapp },
    { label: dict.links.links.cv.label, value: `${strip(SITE_URL)}${site.cvPath}`, href: site.cvPath },
  ];

  const text = summaryText({
    name: site.name,
    role: dict.links.role,
    address: `${SITE_URL}${pageHref(lang, "summary")}`,
    facts,
    blocks: [
      { title: t.deliveries.title, lines: t.deliveries.items },
      { title: t.experiences, lines: latest.map((item) => `${item.company} · ${item.role} · ${item.period}`) },
      {
        title: t.cases,
        lines: cases.map((project) =>
          [project.name, project.successCase.result?.value, `${SITE_URL}${projects}/${project.slug}`]
            .filter(Boolean)
            .join(" · "),
        ),
      },
      {
        title: t.contacts,
        // The CV with its whole address: the text may be read far from the site.
        lines: channels.map(({ label, value, href }) => `${label}: ${href === site.cvPath ? `${SITE_URL}${href}` : value}`),
      },
    ],
  });

  return (
    <main id="content" tabIndex={-1} className={`site-root ${pageStyles.page} ${styles.summary}`}>
      <header className={styles.head}>
        <h1 tabIndex={-1}>{t.title}</h1>
        <p className={styles.who}>
          {site.available && <span className={pageStyles.now} aria-hidden="true" />}
          <strong>{site.name}</strong>
          <span>{dict.links.role}</span>
        </p>
        <p className={pageStyles.lead}>{t.lead}</p>
        <div className={styles.actions} role="group" aria-label={t.actions.label}>
          <HoloAnchor
            href={site.cvPath}
            target="_blank"
            rel="noopener noreferrer"
            variant="primary"
            seed="summary-cv"
          >
            <Download aria-hidden="true" />
            {t.actions.cv}
            <span className={pageStyles.hidden}>{dict.site.channels.newTab}</span>
          </HoloAnchor>
          <CopySummary text={text} labels={t.actions} />
          <HoloAnchor href={`mailto:${site.email}`} seed="summary-email">
            <Mail aria-hidden="true" />
            {t.actions.email}
          </HoloAnchor>
        </div>
      </header>

      <div className={styles.columns}>
        <section aria-labelledby="summary-facts">
          <h2 id="summary-facts" className={pageStyles.hidden}>
            {t.facts}
          </h2>
          <dl className={styles.facts}>
            {facts.map((fact) => (
              <div key={fact.key} data-fact={fact.key}>
                <dt>{fact.label}</dt>
                <dd>{fact.items ? <TechList names={fact.items} className={styles.stack} /> : fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className={styles.side}>
          <section aria-labelledby="summary-deliveries">
            <h2 id="summary-deliveries">{t.deliveries.title}</h2>
            <ul className={styles.points}>
              {t.deliveries.items.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="summary-experiences">
            <h2 id="summary-experiences">{t.experiences}</h2>
            <ul className={styles.entries}>
              {latest.map((item) => (
                <li key={item.slug}>
                  <span className={styles.entryHead}>
                    <BeamLink href={item.href}>{item.company}</BeamLink>
                    <span className={styles.when}>{item.period}</span>
                  </span>
                  <span className={styles.entryText}>{item.role}</span>
                </li>
              ))}
            </ul>
            <p className={styles.more}>
              <BeamLink href={pageHref(lang, "career")}>{t.allExperiences}</BeamLink>
            </p>
          </section>

          {cases.length > 0 && (
            <section aria-labelledby="summary-cases">
              <h2 id="summary-cases">{t.cases}</h2>
              <ul className={styles.entries}>
                {cases.map((project) => (
                  <li key={project.slug}>
                    <span className={styles.entryHead}>
                      <BeamLink href={`${projects}/${project.slug}`}>{project.name}</BeamLink>
                      <span className={styles.when}>{dict.projects.statuses[project.status]}</span>
                    </span>
                    {project.successCase.result && (
                      <span
                        className={styles.entryText}
                        lang={langAttr(project.successCase.result, lang)}
                      >
                        {project.successCase.result.value}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="summary-contacts">
            <h2 id="summary-contacts">{t.contacts}</h2>
            <ul className={styles.contacts}>
              {channels.map(({ label, value, href }) => (
                <li key={href}>
                  <span>{label}</span>
                  <BeamLink href={href} prefetch={false} {...(href === site.cvPath && { target: "_blank", rel: "noopener noreferrer" })}>
                    {value}
                  </BeamLink>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
