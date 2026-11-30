import type { Dictionary } from "@/i18n/config";
import type { RepoProject } from "@/lib/projects-repo";
import { pageHref } from "@/lib/site/pages";
import { whereUsed } from "@/lib/site/where-used";
import type { TimelineEntry } from "@/lib/timeline";
import { groupOrder, toolkit } from "@/lib/toolkit";
import { HomeSection, Shape } from "./section";
import { TechExplorer, type TechGroup, type TechRef } from "./tech-explorer";
import styles from "./home.module.css";

/** The toolkit with where each tool went, by index into the projects and companies that are named. */
export function techData(
  locale: string,
  dict: Dictionary,
  projects: readonly RepoProject[],
  entries: readonly TimelineEntry[],
): { groups: TechGroup[]; projects: TechRef[]; companies: TechRef[] } {
  const t = dict.site.home.tech;
  const projectRefs: TechRef[] = [];
  const companyRefs: TechRef[] = [];
  const index = (refs: TechRef[], ref: TechRef) => {
    const known = refs.findIndex((entry) => entry.href === ref.href);
    if (known !== -1) return known;
    refs.push(ref);
    return refs.length - 1;
  };
  const years = (n: number | undefined) =>
    n === undefined ? null : (n === 1 ? t.years.one : t.years.many).replace("{n}", String(n));

  const groups = groupOrder.map((key) => ({
    key,
    name: t.groups[key].name,
    caption: t.groups[key].caption,
    tools: toolkit[key].map((tool) => {
      const used = whereUsed(tool.name, projects, entries);
      return {
        name: tool.name,
        years: years(tool.years),
        projects: used.projects.map((project) =>
          index(projectRefs, { name: project.name, href: `${pageHref(locale, "projects")}/${project.slug}` }),
        ),
        companies: used.companies.map((entry) =>
          index(companyRefs, { name: entry.company.split(" · ")[0]!, href: `${pageHref(locale, "career")}/${entry.slug}` }),
        ),
      };
    }),
  }));
  return { groups, projects: projectRefs, companies: companyRefs };
}

export function Tech({
  locale,
  dict,
  projects,
  entries,
}: {
  locale: string;
  dict: Dictionary;
  projects: readonly RepoProject[];
  entries: readonly TimelineEntry[];
}) {
  const t = dict.site.home.tech;
  const data = techData(locale, dict, projects, entries);
  return (
    <HomeSection locale={locale} id="tech" name={dict.site.sections.tech} side="left" visual={<Shape name="orbits" />}>
      <h2>{t.title}</h2>
      <p className={styles.lead}>{t.lead}</p>
      <TechExplorer
        {...data}
        labels={{ groups: t.groupsLabel, projects: t.projects, companies: t.companies, daily: t.daily }}
      />
    </HomeSection>
  );
}
