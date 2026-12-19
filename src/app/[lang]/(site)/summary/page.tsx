import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonAnchor } from "@/components/n1/kit/button";
import { Kicker } from "@/components/n1/kit/kicker";
import { InlineAnchor, InlineLink } from "@/components/n1/kit/link";
import { experienceItem } from "@/components/n1/pages/career/items";
import pageStyles from "@/components/n1/pages/page.module.css";
import { SummaryActions } from "@/components/n1/pages/summary/actions";
import { summaryFacts } from "@/components/n1/pages/summary/facts";
import styles from "@/components/n1/pages/summary/summary.module.css";
import { TechList } from "@/components/tech/tech-name";
import { getDictionary, hasLocale } from "@/i18n/config";
import { langAttr } from "@/lib/project-text";
import { getSuccessCases } from "@/lib/projects-repo";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { site } from "@/lib/site";
import { RECENT_EXPERIENCES } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import { summaryText } from "@/lib/site/summary";
import { timeline } from "@/lib/timeline";

// The cases come from the database: saving one in the backoffice revalidates
// this path (`revalidateProjectPages` in `@/lib/project-revalidation`).
export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/summary">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = (await getDictionary(lang)).site.n1.pages.summary;
  return pageMetadata(lang, "/summary", { title: t.title, description: t.lead });
}

const strip = (url: string) => url.replace(/^https?:\/\//i, "");

/** "Senior Full Stack Engineer / Tech Lead", the bar in orange (the Resumo window). */
function RoleLine({ role }: { role: string }) {
  const parts = role.split(" / ");
  return (
    <>
      {parts.map((part, i) => (
        <span key={part}>
          {i > 0 && <em> / </em>}
          {part}
        </span>
      ))}
    </>
  );
}

/**
 * The 1-minute summary, for whoever screens résumés, in N1: the whole of the
 * home's Resumo window (the name, the role, the facts: role, seniority,
 * today, what Marco is looking for, format, place, languages, stack, AI),
 * then five deliveries, the latest roles, the success cases and the contacts,
 * with the CV and the email at hand. It copies as plain text with the
 * contacts, and prints on one sheet.
 */
export default async function SummaryPage({ params }: PageProps<"/[lang]/summary">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const [dict, cases] = await Promise.all([getDictionary(lang), getSuccessCases(lang)]);
  const words = dict.site.n1.pages;
  const t = words.summary;
  const facts = summaryFacts(t, dict.bigNumbers.items.years.value, lang, site.available);
  // The role is the English title in both languages: read as English.
  const roleLang = t.values.roleLang === lang ? undefined : t.values.roleLang;
  const latest = timeline.slice(0, RECENT_EXPERIENCES).map((entry) => experienceItem(lang, dict, entry));
  const projects = pageHref(lang, "projects");
  const channel = words.links.channels;
  const channels = [
    { label: channel.email, value: site.email, href: `mailto:${site.email}` },
    { label: channel.linkedin, value: strip(site.social.linkedin), href: site.social.linkedin },
    { label: channel.github, value: strip(site.social.github), href: site.social.github },
    { label: channel.whatsapp, value: site.phone, href: site.social.whatsapp },
    { label: channel.cv, value: `${strip(SITE_URL)}${site.cvPath}`, href: site.cvPath },
  ];

  const text = summaryText({
    name: site.name,
    role: t.values.role,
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
    <main id="content" tabIndex={-1} className={`n1-root ${styles.summary}`}>
      <header className={`${pageStyles.cover} ${styles.cover}`}>
        <div className={`frame ${styles.top}`}>
          <div>
            <Kicker>
              <span aria-hidden="true">{t.kicker}</span>
            </Kicker>
            <h1 tabIndex={-1} className={styles.name}>
              <span className="sr-only">{t.title}: </span>
              {site.name}
              <em>.</em>
            </h1>
            <p className={styles.role} lang={roleLang}>
              <RoleLine role={t.values.role} />
            </p>
            <p className={`lead ${pageStyles.lead}`}>{t.lead}</p>
            <div className={pageStyles.actions} role="group" aria-label={t.actions.label}>
              <ButtonAnchor href={site.cvPath} variant="primary" icon="download" download>
                {t.actions.cv}
              </ButtonAnchor>
              <ButtonAnchor href={`mailto:${site.email}`} icon="mail" iconBefore>
                {t.actions.email}
              </ButtonAnchor>
              <SummaryActions text={text} labels={t.actions} />
            </div>
          </div>

          <section aria-labelledby="summary-facts" className={styles.panel}>
            <h2 id="summary-facts" className="sr-only">
              {t.facts}
            </h2>
            <dl className={styles.facts}>
              {facts.map((fact) => (
                <div key={fact.key} data-fact={fact.key}>
                  <dt>{fact.label}</dt>
                  <dd lang={fact.key === "role" ? roleLang : undefined}>
                    {fact.items ? <TechList names={fact.items} className={styles.stack} /> : fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </header>

      <div className={`${pageStyles.paper} ${pageStyles.band}`} data-surface="paper">
        <div className={`frame ${styles.grid}`}>
          <section aria-labelledby="summary-deliveries" data-enter="">
            <h2 id="summary-deliveries" className={pageStyles.subheading}>
              {t.deliveries.title}
            </h2>
            <ol className={styles.deliveries}>
              {t.deliveries.items.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="summary-experiences" data-enter="">
            <h2 id="summary-experiences" className={pageStyles.subheading}>
              {t.experiences}
            </h2>
            <ul className={styles.entries}>
              {latest.map((item) => (
                <li key={item.slug}>
                  <span className={styles.entryHead}>
                    <InlineLink href={item.href}>{item.company}</InlineLink>
                    <span className={`mono ${styles.when}`}>{item.period}</span>
                  </span>
                  <span className={styles.entryText}>{item.role}</span>
                </li>
              ))}
            </ul>
            <p className={styles.more}>
              <InlineLink href={pageHref(lang, "career")}>{t.allExperiences}</InlineLink>
            </p>
          </section>

          {cases.length > 0 && (
            <section aria-labelledby="summary-cases" data-enter="">
              <h2 id="summary-cases" className={pageStyles.subheading}>
                {t.cases}
              </h2>
              <ul className={styles.entries}>
                {cases.map((project) => (
                  <li key={project.slug}>
                    <span className={styles.entryHead}>
                      <InlineLink href={`${projects}/${project.slug}`}>{project.name}</InlineLink>
                      <span className={`mono ${styles.when}`}>{dict.projects.statuses[project.status]}</span>
                    </span>
                    {project.successCase.result && (
                      <span className={styles.entryText} lang={langAttr(project.successCase.result, lang)}>
                        {project.successCase.result.value}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="summary-contacts" data-enter="">
            <h2 id="summary-contacts" className={pageStyles.subheading}>
              {t.contacts}
            </h2>
            <ul className={styles.contacts}>
              {channels.map(({ label, value, href }) => (
                <li key={href}>
                  <span>{label}</span>
                  {href.startsWith("http") ? (
                    <InlineAnchor href={href} target="_blank" newTabLabel={words.newTab}>
                      {value}
                    </InlineAnchor>
                  ) : (
                    <InlineAnchor href={href} download={href === site.cvPath || undefined}>
                      {value}
                    </InlineAnchor>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
