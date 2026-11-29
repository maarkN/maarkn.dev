import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HoloLink } from "@/components/holo/link";
import { ProjectHighlights } from "@/components/site/projects/highlights";
import { ProjectCard } from "@/components/site/projects/project-card";
import { ProjectIcon } from "@/components/site/projects/project-icon";
import { ProjectScreen } from "@/components/site/projects/project-screen";
import { ProjectSearch } from "@/components/site/projects/project-search";
import styles from "@/components/site/projects/projects.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { counted, fill } from "@/lib/admin/text";
import { langAttr } from "@/lib/project-text";
import { getAllProjects, type RepoProject } from "@/lib/projects-repo";
import { routeAlternates } from "@/lib/seo";
import {
  filterCounts,
  filterProjects,
  FILTERS,
  highlights,
  listHref,
  OWN,
  readFilter,
  readQuery,
  statusCounts,
  type ProjectFilter,
} from "@/lib/site/projects";

export async function generateMetadata({ params }: PageProps<"/[lang]/projects">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: "Selected work",
    description:
      "Every product Marco Filho is willing to put his name on — filtered by category.",
    // `?cat=` and `?q=` are views of the same page: one canonical, one hreflang set.
    alternates: routeAlternates(lang, "/projects"),
  };
}

export const dynamic = "force-dynamic";

/**
 * Every public project: the count by status, the highlights, the categories
 * with their counts and the search. `?cat=` (a category, or `own`) and `?q=`
 * are read here, on the server, so the list is the same with or without
 * JavaScript; an unknown category shows everything.
 */
export default async function ProjectsPage({ params, searchParams }: PageProps<"/[lang]/projects">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const { cat, q } = await searchParams;
  const filter = readFilter(cat);
  const query = readQuery(q);

  const dict = await getDictionary(lang);
  const p = dict.projects;
  const t = p.list;
  const all = await getAllProjects(lang);
  const shown = filterProjects(all, { filter, query }, (project: RepoProject) => ({
    title: project.name,
    detail: project.tagline?.value,
    terms: [...project.stack, p.categories[project.category], project.year],
  }));
  const counts = filterCounts(all);
  const name = (entry: ProjectFilter | null) => (entry === null ? t.all : entry === OWN ? t.own : p.categories[entry]);
  const bar = [null, ...FILTERS].filter((entry) => entry === filter || entry === null || (counts.get(entry) ?? 0) > 0);
  const narrowed = filter !== null || query !== "";

  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.page}`}>
      <div className={styles.listHead}>
        <h1 tabIndex={-1}>{p.page.title}</h1>
        <p className={styles.lead}>{p.page.sub}</p>
        <dl className={styles.statuses} aria-label={t.statuses}>
          <div>
            <dt className={styles.hidden}>{t.all}</dt>
            <dd>{counted(t.total, all.length)}</dd>
          </div>
          {statusCounts(all).map(({ status, count }) => (
            <div key={status}>
              <dt>
                <span className={styles.dot} data-status={status} aria-hidden="true" />
                {p.statuses[status]}
              </dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ProjectHighlights
        labels={t.highlights}
        items={highlights(all).map((project) => ({
          slug: project.slug,
          name: project.name,
          href: `/${lang}/projects/${project.slug}`,
          tagline: project.tagline?.value ?? null,
          taglineLang: langAttr(project.tagline, lang),
          kind: p.categories[project.category],
          icon: <ProjectIcon project={project} size="sm" />,
          screen: <ProjectScreen project={project} compact />,
        }))}
      />

      <div className={styles.toolbar} id="results">
        <nav aria-label={t.filters}>
          <ul className={styles.chips}>
            {bar.map((entry) => (
              <li key={entry ?? "all"}>
                <HoloLink
                  href={listHref(lang, { filter: entry, query })}
                  size="sm"
                  scroll={false}
                  prefetch={false}
                  seed={`filter-${entry ?? "all"}`}
                  aria-current={entry === filter ? "page" : undefined}
                >
                  {name(entry)}
                  <span className={styles.chipCount}>{counts.get(entry) ?? 0}</span>
                </HoloLink>
              </li>
            ))}
          </ul>
        </nav>
        <ProjectSearch locale={lang} filter={filter} query={query} labels={t} />
      </div>

      <p role="status" className={styles.count}>
        {narrowed
          ? fill(t.results.some, { count: shown.length, total: all.length })
          : counted(t.results.all, all.length)}
      </p>

      {shown.length > 0 ? (
        <ul className={styles.grid}>
          {shown.map((project) => (
            <li key={project.slug}>
              <ProjectCard project={project} locale={lang} labels={p} />
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>{query ? fill(t.none, { query }) : p.page.empty}</p>
          <HoloLink href={listHref(lang, { filter: null, query: "" })} scroll={false} prefetch={false} seed="clear-filters">
            {t.clear}
          </HoloLink>
        </div>
      )}
    </main>
  );
}
