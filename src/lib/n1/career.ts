import { isOwn } from "@/lib/site/projects";
import type { TimelineEntry } from "@/lib/timeline";
import { CAREER_GROUPS, type CareerGroup } from "./career-groups";

export { CAREER_GROUPS, SHOWN, twoDigits, type CareerGroup } from "./career-groups";

/**
 * What Trajetória lists (change n1-redesign, D12 and D19), pure: the three
 * groups, their counts and their order. The page side is
 * src/components/n1/sections/career/.
 *
 * - Carreira: the experiences of the career page, `src/lib/timeline.ts`,
 *   with the job the opening is about first (`LEAD_EXPERIENCE`).
 * - Autorais: the personal projects, the same rule as the projects page
 *   (`isOwn`: public source and a repository).
 * - Consultoria: every other project, except the ones built as an employee in
 *   an experience of Carreira (`EMPLOYER_PROJECTS`). A project created in the
 *   backoffice lands here, or in Autorais when it has a public repository.
 */

/**
 * The projects built as an employee, by the experience they belong to. They
 * are told on the experience's page, so Consultoria leaves them out. A test
 * keeps every slug in the seed and every key in the timeline.
 */
export const EMPLOYER_PROJECTS: Readonly<Record<string, TimelineEntry["key"]>> = {
  "go-v2-fiscal-backend": "imobitech",
  "voip-platform": "nectar",
  "fintech-loan-api": "sevencred",
  "collectprime-app": "collectprime",
  locasty: "ecto",
};

type ProjectFacts = {
  slug: string;
  year: string;
  sourceVisibility?: string;
  links?: { repo?: string | null };
};

const own = (project: ProjectFacts) => isOwn(project);

/** Newest year first; the same year keeps the order it came in (the curated one). */
const byYear = <P extends ProjectFacts>(projects: readonly P[]) =>
  projects
    .map((project, index) => ({ project, index }))
    .sort((a, b) => b.project.year.localeCompare(a.project.year) || a.index - b.index)
    .map(({ project }) => project);

export type CareerLists<E, P> = { career: E[]; consulting: P[]; own: P[] };

/**
 * The experience Carreira opens with, open: the Tech Lead job the opening and
 * the Resumo are about. The prototype moves it to the top
 * (`chapters.js`, `list.unshift(...list.splice(1, 1))`); the rest keep the
 * timeline's order, newest first, so the ROOST, a volunteer contribution
 * started after it, comes second.
 */
export const LEAD_EXPERIENCE: TimelineEntry["key"] = "imobitech";

const leadFirst = <E extends Pick<TimelineEntry, "key">>(timeline: readonly E[]) => {
  const lead = timeline.find((entry) => entry.key === LEAD_EXPERIENCE);
  return lead ? [lead, ...timeline.filter((entry) => entry !== lead)] : [...timeline];
};

/** The three lists, in the order they are read. */
export function careerLists<E extends Pick<TimelineEntry, "key">, P extends ProjectFacts>(
  timeline: readonly E[],
  projects: readonly P[],
): CareerLists<E, P> {
  return {
    career: leadFirst(timeline),
    consulting: byYear(projects.filter((project) => !own(project) && !(project.slug in EMPLOYER_PROJECTS))),
    own: byYear(projects.filter(own)),
  };
}

/** The groups that have something, each with its count, in the order of the filters. */
export function careerCounts(lists: CareerLists<unknown, unknown>): { group: CareerGroup; count: number }[] {
  return CAREER_GROUPS.map((group) => ({ group, count: lists[group].length })).filter(({ count }) => count > 0);
}

/** "Maarkn Dev Solutions · Consulting" is "Maarkn Dev Solutions": the role says the rest. */
export const companyName = (company: string) => company.split(" · ")[0]!.trim();

/**
 * The developers Marco mentors at Imobitech: "Mentor the four developers"
 * (`career.details.imobitech`, from the Career bank). The other three
 * numbers of Trajetória are `bigNumbers` of the dictionaries.
 */
export const MENTEES = "4";

/** The technologies of the Resumo window, each in the toolkit and with a logo (tested). */
export const OVERVIEW_STACK = [
  "Go",
  "TypeScript",
  "NestJS",
  "React",
  "React Native",
  "Flutter",
  "PostgreSQL",
  "Python",
  "AWS",
] as const;
