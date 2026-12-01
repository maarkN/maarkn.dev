/**
 * The facts of the projects pages that are not text: which filter the address
 * asks for, what a search finds, which projects open the list, which ones are
 * like another and what the quick questions answer. The words are in the
 * dictionaries; the projects come from `projects-repo`. Pure, so every rule is
 * tested without a page.
 */
import { projectCategories, type ProjectCategory, type ProjectStatus } from "@/lib/projects";
import { fold, rank, type Searchable } from "./search";

/** What these rules read of a project; `RepoProject` has all of it. */
export type ProjectFacts = {
  slug: string;
  name: string;
  year: string;
  category: ProjectCategory;
  status: ProjectStatus;
  featured: boolean;
  stack: string[];
  sourceVisibility?: string;
  links?: { repo?: string | null; demo?: string | null };
  successCase?: { position: number } | null;
};

/* ── the filter and the search, in the address ───────────────────────────── */

/** `?cat=own`: Marco's own projects, next to the categories. */
export const OWN = "own";
export type ProjectFilter = typeof OWN | ProjectCategory;

/** In the order of the bar: everything, the own ones, then the categories. */
export const FILTERS: readonly ProjectFilter[] = [OWN, ...projectCategories];

/** The longest search the list reads; the rest of what was typed is dropped. */
export const MAX_QUERY = 80;

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);

/** `?cat=` as a filter; anything else shows everything. */
export function readFilter(value: unknown): ProjectFilter | null {
  const text = first(value);
  return typeof text === "string" && (FILTERS as readonly string[]).includes(text) ? (text as ProjectFilter) : null;
}

/** `?q=` as a search: trimmed, at most `MAX_QUERY` characters. */
export function readQuery(value: unknown): string {
  const text = first(value);
  return typeof text === "string" ? text.trim().slice(0, MAX_QUERY).trim() : "";
}

/** The address of the list with this filter and this search; empty ones stay out. */
export function listHref(locale: string, { filter, query }: { filter: ProjectFilter | null; query: string }): string {
  const params = new URLSearchParams();
  if (filter) params.set("cat", filter);
  if (query) params.set("q", query);
  const search = params.toString();
  return `/${locale}/projects${search ? `?${search}` : ""}`;
}

/**
 * Marco's own: the code is open, on a public repository. The same rule as the
 * personal projects of the home.
 */
export function isOwn(project: Pick<ProjectFacts, "sourceVisibility" | "links">): boolean {
  return (project.sourceVisibility ?? "public") === "public" && !!project.links?.repo;
}

function matches(project: ProjectFacts, filter: ProjectFilter | null): boolean {
  if (filter === null) return true;
  return filter === OWN ? isOwn(project) : project.category === filter;
}

/**
 * The projects of a filter that a search finds: by name and by technology,
 * without accents or case (the matching of the site's search). With nothing
 * typed, all of them in the order given; with a search, the best first.
 */
export function filterProjects<P extends ProjectFacts>(
  projects: readonly P[],
  { filter, query }: { filter: ProjectFilter | null; query: string },
  searchable: (project: P) => Searchable,
): P[] {
  const pool = projects.filter((project) => matches(project, filter));
  if (!query) return pool;
  return rank(
    pool.map((project) => ({ ...searchable(project), project })),
    query,
    () => true,
  ).map(({ project }) => project);
}

/** How many projects each entry of the bar has; `null` is everything. */
export function filterCounts(projects: readonly ProjectFacts[]): Map<ProjectFilter | null, number> {
  return new Map([null, ...FILTERS].map((filter) => [filter, projects.filter((p) => matches(p, filter)).length]));
}

/* ── the counts by status ─────────────────────────────────────────────────── */

/** From what can be used today to what has been wound down. */
export const STATUS_ORDER: readonly ProjectStatus[] = ["live", "internal", "nda", "archived"];

/** How many projects are in each status, in `STATUS_ORDER`; a status with none stays out. */
export function statusCounts(projects: readonly ProjectFacts[]): { status: ProjectStatus; count: number }[] {
  return STATUS_ORDER.map((status) => ({ status, count: projects.filter((p) => p.status === status).length })).filter(
    ({ count }) => count > 0,
  );
}

/* ── the highlights ───────────────────────────────────────────────────────── */

/** How many projects the highlights pass through. */
export const MAX_HIGHLIGHTS = 5;

/**
 * The projects that open the list: the featured ones, the success cases of the
 * home first, in the order Marco gave them, then the others in the order of
 * the list.
 */
export function highlights<P extends ProjectFacts>(projects: readonly P[], max = MAX_HIGHLIGHTS): P[] {
  const featured = projects.filter((p) => p.featured);
  const cases = featured
    .filter((p) => p.successCase)
    .sort((a, b) => a.successCase!.position - b.successCase!.position);
  return [...cases, ...featured.filter((p) => !p.successCase)].slice(0, max);
}

/* ── similar projects and the next one ───────────────────────────────────── */

/** How many similar projects the detail offers. */
export const MAX_SIMILAR = 3;

/** `PostgreSQL + pgvector` is two technologies. */
const technologies = (project: ProjectFacts) =>
  new Set(project.stack.flatMap((item) => item.split("+")).map((item) => fold(item).trim()).filter(Boolean));

/**
 * Projects like this one: the same category is worth two, each technology in
 * common one. Nothing in common is not similar. Ties keep the order of the
 * list, so the same project always offers the same ones.
 */
export function similarProjects<P extends ProjectFacts>(project: P, projects: readonly P[], max = MAX_SIMILAR): P[] {
  const own = technologies(project);
  return projects
    .filter((other) => other.slug !== project.slug)
    .map((other, index) => {
      const shared = [...technologies(other)].filter((tech) => own.has(tech)).length;
      return { other, index, score: (other.category === project.category ? 2 : 0) + shared };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, max)
    .map(({ other }) => other);
}

/** The one after it in the list, and after the last, the first. Alone, none. */
export function nextProject<P extends ProjectFacts>(project: P, projects: readonly P[]): P | null {
  const index = projects.findIndex((p) => p.slug === project.slug);
  if (index === -1 || projects.length < 2) return null;
  return projects[(index + 1) % projects.length];
}

/* ── the quick questions ─────────────────────────────────────────────────── */

/** Where a link goes, as people say it: `remoteharness.app`, `github.com`. */
export function hostOf(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Whether it can be used: live, with its address when it has one; inside a
 * client; under an NDA; or wound down, which never suggests it is there.
 */
export type Availability =
  | { kind: "live"; host: string | null }
  | { kind: "internal" }
  | { kind: "nda" }
  | { kind: "archived" };

export function availability(project: Pick<ProjectFacts, "status" | "links">): Availability {
  if (project.status === "live") return { kind: "live", host: hostOf(project.links?.demo) };
  return { kind: project.status };
}

/** Whether the code can be read: on a public repository, open but not published, or private. */
export type CodeAccess = { kind: "open"; host: string | null } | { kind: "unpublished" } | { kind: "private" };

export function codeAccess(project: Pick<ProjectFacts, "sourceVisibility" | "links">): CodeAccess {
  if ((project.sourceVisibility ?? "public") === "private") return { kind: "private" };
  return project.links?.repo ? { kind: "open", host: hostOf(project.links.repo) } : { kind: "unpublished" };
}

/**
 * The role in a few words: what comes before the detail. "Sole engineer:
 * product design, …" is "Sole engineer".
 */
export function roleSummary(role: string): string {
  const head = role.split(/[:;]|\.(?:\s|$)/)[0]?.trim() ?? "";
  return (head || role.trim()).replace(/\.$/, "");
}

/** What the visitor can do from the top of the detail. */
export type ProjectActions = {
  /** The live address, opened in a new tab. */
  open: string | null;
  /** The public repository. */
  code: string | null;
  /** No site and no public code: the main action is to ask for a demonstration. */
  demo: boolean;
};

export function projectActions(project: Pick<ProjectFacts, "sourceVisibility" | "links">): ProjectActions {
  const open = project.links?.demo ?? null;
  const code = codeAccess(project).kind === "open" ? (project.links?.repo ?? null) : null;
  return { open, code, demo: !open && !code };
}
