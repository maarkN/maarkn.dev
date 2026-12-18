/**
 * The site's map, for whatever lists it: top, menu, footer and search. A page
 * or a section enters here with the screen that makes it exist, never before:
 * a link from here always has somewhere to land.
 */

const PATHS = {
  home: "",
  career: "/career",
  projects: "/projects",
  summary: "/summary",
  blog: "/blog",
  links: "/links",
} as const;

export type PageKey = keyof typeof PATHS;

export const PAGES = Object.keys(PATHS) as PageKey[];

/** The ones in the top, in this order (docs/design/site.md). The brand is the home. */
export const TOP_PAGES: readonly PageKey[] = ["career", "projects", "summary", "blog"];

export const pageHref = (locale: string, page: PageKey) => `/${locale}${PATHS[page]}`;

/**
 * The sections of the home, in the order they are read, by their anchor (the
 * same in both languages). `#about`, `#projects` and `#contact` are the
 * anchors of the homes before, so a link that carries one still lands there;
 * the other old anchors are `OLD_ANCHORS`.
 */
export const SECTIONS = [
  "start",
  "engineering",
  "performance",
  "projects",
  "talk",
  "method",
  "stack",
  "career",
  "about",
  "contact",
] as const;
export type SectionKey = (typeof SECTIONS)[number];

/**
 * The sections the top names, in order. One without an item belongs to the
 * item before it (the talk to the projects, the stack to the method).
 */
export const NAV_SECTIONS = ["engineering", "projects", "method", "career", "about"] as const satisfies readonly SectionKey[];
export type NavSectionKey = (typeof NAV_SECTIONS)[number];

/** The light sections; the others are dark. */
export const PAPER_SECTIONS: readonly SectionKey[] = ["projects", "career"];

/**
 * The anchors of the home before N1 that are not a section any more, and the
 * section each one lands on (an empty target at its start, with its margin).
 */
export const OLD_ANCHORS = {
  experience: "career",
  cases: "projects",
  solve: "method",
  process: "method",
  tech: "stack",
} as const satisfies Record<string, SectionKey>;

/**
 * The eight sections of the home before N1, for its modules (the rail, the
 * menu at the base, the projection), which stay until they are removed.
 */
export const LEGACY_SECTIONS = [
  "about",
  "experience",
  "cases",
  "solve",
  "process",
  "tech",
  "projects",
  "contact",
] as const;
export type LegacySectionKey = (typeof LEGACY_SECTIONS)[number];

export const sectionHref = (locale: string, section: SectionKey | LegacySectionKey) => `/${locale}#${section}`;

/** The page the visitor is on; `exact` is false inside it (a project, a post). */
export function currentPage(pathname: string): { page: PageKey; exact: boolean } | null {
  const path = pathname.replace(/^\/[^/]+/, "").replace(/\/+$/, "");
  const page = PAGES.find((key) => PATHS[key] === path);
  if (page) return { page, exact: true };
  const parent = PAGES.find((key) => key !== "home" && path.startsWith(`${PATHS[key]}/`));
  return parent ? { page: parent, exact: false } : null;
}

/** `aria-current` of a link to `page`, seen from `pathname`. */
export function ariaCurrent(pathname: string, page: PageKey): "page" | "true" | undefined {
  const current = currentPage(pathname);
  if (current?.page !== page) return undefined;
  return current.exact ? "page" : "true";
}
