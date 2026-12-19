import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/n1/kit/button";
import { Numbers, PageCover } from "@/components/n1/pages/cover";
import { projectArt } from "@/components/n1/pages/projects/art";
import { ProjectHighlights } from "@/components/n1/pages/projects/highlights";
import { ProjectCard } from "@/components/n1/pages/projects/project-card";
import { ProjectIcon } from "@/components/n1/pages/projects/project-icon";
import { ProjectSearch } from "@/components/n1/pages/projects/search";
import styles from "@/components/n1/pages/projects/projects.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { counted, fill } from "@/lib/admin/text";
import { STAY } from "@/lib/n1/transition-types";
import { langAttr } from "@/lib/project-text";
import { getAllProjects, type RepoProject } from "@/lib/projects-repo";
import { pageMetadata } from "@/lib/seo";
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
  const dict = await getDictionary(lang);
  // `?cat=` and `?q=` are views of the same page: one canonical, one hreflang set.
  return pageMetadata(lang, "/projects", { title: dict.site.pages.projects, description: dict.site.n1.pages.projects.lead });
}

export const dynamic = "force-dynamic";

/**
 * Every public project, in N1: how many there are in each status, the
 * highlights (the garage), the categories with their counts and the search,
 * then the cards. `?cat=` (a category, or `own`) and `?q=` are read here, on
 * the server, so the list is the same with or without JavaScript; an unknown
 * category shows everything.
 */
export default async function ProjectsPage({ params, searchParams }: PageProps<"/[lang]/projects">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();

  const { cat, q } = await searchParams;
  const filter = readFilter(cat);
  const query = readQuery(q);

  const dict = await getDictionary(lang);
  const p = dict.projects;
  const t = dict.site.n1.pages.projects;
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
    <>
      <PageCover kicker={fill(t.kicker, { count: all.length })} title={t.title} lead={t.lead}>
        <Numbers
          label={t.numbers}
          className={styles.coverNumbers}
          items={[
            { key: "all", value: String(all.length), label: t.total },
            ...statusCounts(all).map(({ status, count }) => ({
              key: status,
              value: String(count),
              label: (
                <span className={styles.statusLabel}>
                  <span className={styles.dot} data-status={status} aria-hidden="true" />
                  {p.statuses[status]}
                </span>
              ),
            })),
          ]}
        />
      </PageCover>

      <ProjectHighlights
        labels={t.highlights}
        items={highlights(all).map((project) => ({
          slug: project.slug,
          name: project.name,
          href: `/${lang}/projects/${project.slug}`,
          tagline: project.tagline?.value ?? null,
          taglineLang: langAttr(project.tagline, lang),
          kind: p.categories[project.category],
          icon: <ProjectIcon project={project} art={projectArt(project.slug)} size="sm" />,
          stand: <ProjectIcon project={project} art={projectArt(project.slug)} size="xl" />,
        }))}
      />

      <section className={styles.list}>
        <div className="frame">
          <div className={styles.toolbar} id="results">
            <nav aria-label={t.filters} className={styles.filters}>
              <ul>
                {bar.map((entry) => (
                  <li key={entry ?? "all"}>
                    <Link
                      href={listHref(lang, { filter: entry, query })}
                      scroll={false}
                      prefetch={false}
                      transitionTypes={[STAY]}
                      aria-current={entry === filter ? "page" : undefined}
                    >
                      {name(entry)}
                      <span className={styles.count}>{counts.get(entry) ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <ProjectSearch locale={lang} filter={filter} query={query} labels={t} />
          </div>

          <p role="status" className={`mono ${styles.result}`}>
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
              <p>{query ? fill(t.none, { query }) : t.empty}</p>
              <ButtonLink
                href={listHref(lang, { filter: null, query: "" })}
                scroll={false}
                prefetch={false}
                transitionTypes={[STAY]}
                icon="close"
                iconBefore
              >
                {t.clear}
              </ButtonLink>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
