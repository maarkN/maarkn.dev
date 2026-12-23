import { Icon } from "@/components/n1/kit/icon";
import { InlineLink } from "@/components/n1/kit/link";
import { Kicker } from "@/components/n1/kit/kicker";
import { Accordion } from "@/components/n1/kit/accordion";
import { TechList } from "@/components/tech/tech-name";
import { getDictionary, type Locale } from "@/i18n/config";
import { careerCounts, careerLists, companyName, MENTEES, type CareerGroup } from "@/lib/n1/career";
import { getAllProjects, type RepoProject } from "@/lib/projects-repo";
import { site } from "@/lib/site";
import { formatPeriod } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import { roleSummary } from "@/lib/site/projects";
import { timeline } from "@/lib/timeline";
import { SectionTitle } from "../shell";
import type { N1Words } from "../types";
import { CareerExplorer, type ExplorerGroup } from "./career-explorer";
import { SectionRoot } from "./section-root";
import styles from "./career.module.css";

type Item = {
  key: string;
  when: string;
  name: string;
  role: string | null;
  summary: string | null;
  /** The language of the role and the summary, when it is not the page's (a project written in one only). */
  lang?: string;
  tech: readonly string[];
  href: string;
  link: string;
};

/**
 * Without JavaScript nothing chooses a group: every group shows, with its
 * name, every row of it, and no control that would not answer.
 */
const noScript = [
  `.${styles.filters},.${styles.toggle}{display:none!important}`,
  `.${styles.group}{display:block!important}`,
  `.${styles.track} .${styles.item}{display:block!important}`,
  `.${styles.groupName}{position:static;width:auto;height:auto;overflow:visible;clip-path:none;white-space:normal;` +
    `margin:48px 0 26px;font:650 clamp(19px,1.5vw,26px)/1.2 var(--face-text);letter-spacing:-0.03em}`,
  `.${styles.group}:first-of-type .${styles.groupName}{margin-top:0}`,
].join("");

/** A figure with its "+" in orange, as the prototype writes it. */
function Figure({ value }: { value: string }) {
  const plus = value.endsWith("+");
  return (
    <b className={styles.figure}>
      {plus ? value.slice(0, -1) : value}
      {plus && <em>+</em>}
    </b>
  );
}

/** A project of Consultoria or Autorais: its year, its public name, its role and its line. */
function projectItem(project: RepoProject, locale: Locale, link: string): Item {
  const written = project.tagline ?? project.role;
  return {
    key: project.slug,
    when: project.year,
    name: project.name,
    role: project.role ? roleSummary(project.role.value) : null,
    summary: project.tagline?.value ?? null,
    lang: written && written.lang !== locale ? written.lang : undefined,
    tech: project.stack,
    href: `${pageHref(locale, "projects")}/${project.slug}`,
    link,
  };
}

/** One row of the list: a `<details>`, open by itself only when it is the first. */
function Row({ item, open }: { item: Item; open: boolean }) {
  return (
    <li className={styles.item}>
      <Accordion
        open={open}
        className={styles.row}
        summaryClassName={styles.rowSummary}
        summary={
          <>
            <span className={`mono ${styles.when}`}>{item.when}</span>
            <span className={styles.name}>{item.name}</span>
            {item.role && (
              <span className={styles.role} lang={item.lang}>
                {item.role}
              </span>
            )}
          </>
        }
      >
        {item.summary && (
          <p className={styles.summary} lang={item.lang}>
            {item.summary}
          </p>
        )}
        {item.tech.length > 0 && <TechList names={item.tech} className={styles.tech} />}
        <InlineLink href={item.href} className={styles.more} prefetch={false}>
          {item.link}
          <Icon name="right" />
        </InlineLink>
      </Accordion>
    </li>
  );
}

/**
 * Trajetória, on paper (spec site-home, "Trajetória"): the four numbers, the
 * sticky title with the filters and the CV, and the list. The three groups
 * are all in the HTML, each with its name, so without JavaScript every item
 * is read one after the other; the explorer (a client island) shows one
 * group at a time, three items until "see all", and fills the orange line as
 * the list is read.
 */
export async function Career({ t, locale }: { t: N1Words; locale: Locale }) {
  const [dict, projects] = await Promise.all([getDictionary(locale), getAllProjects(locale)]);
  const words = t.career;
  const lists = careerLists(timeline, projects);
  const big = dict.bigNumbers.items;
  /*
   * The title of each experience as a sentence of the page's language, from
   * the career material (`role` of each experience); `about.timeline` keeps
   * the title as the CV and LinkedIn write it, and is what an experience
   * without one here says.
   */
  const roles: Partial<Record<string, string>> = words.roles;
  const numbers = [
    { value: big.years.value, label: words.numbers.years },
    { value: big.projects.value, label: words.numbers.products },
    { value: big.stacks.value, label: words.numbers.models },
    { value: MENTEES, label: words.numbers.mentees },
  ];

  const items: Record<CareerGroup, Item[]> = {
    career: lists.career.map((entry) => ({
      key: entry.slug,
      when: formatPeriod(entry.period, locale, words.now),
      name: companyName(entry.company),
      role: roles[entry.key] ?? dict.about.timeline[entry.key].role,
      summary: dict.about.timeline[entry.key].summary,
      tech: entry.tech,
      href: `${pageHref(locale, "career")}/${entry.slug}`,
      link: words.experience,
    })),
    consulting: lists.consulting.map((project) => projectItem(project, locale, words.project)),
    own: lists.own.map((project) => projectItem(project, locale, words.project)),
  };

  const groups: ExplorerGroup[] = careerCounts(lists).map(({ group, count }) => ({
    group,
    count,
    label: words.groups[group],
    more: (group === "career" ? words.all : words.allProjects).replace("{count}", String(count)),
    items: items[group].map((item, index) => <Row key={item.key} item={item} open={index === 0} />),
  }));

  return (
    <SectionRoot id="career" className={styles.career}>
      <div className="frame">
        <ul className={styles.numbers} aria-label={words.numbers.label} data-enter="">
          {numbers.map(({ value, label }) => (
            <li key={label}>
              <Figure value={value} /> <span>{label}</span>
            </li>
          ))}
        </ul>
        <CareerExplorer
          groups={groups}
          labels={{ filters: words.filters, shown: words.shown, less: words.less }}
          head={
            <>
              <Kicker>{words.kicker}</Kicker>
              <SectionTitle id="career" className={styles.title}>
                {words.title}
              </SectionTitle>
            </>
          }
          cv={
            <a className={styles.cv} href={site.cvPath} download="Marco-Filho-CV.pdf">
              <Icon name="download" />
              <span>{words.cv}</span>
            </a>
          }
        />
        <noscript>
          <style>{noScript}</style>
        </noscript>
      </div>
    </SectionRoot>
  );
}
