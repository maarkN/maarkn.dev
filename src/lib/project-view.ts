import type { Locale } from "@/i18n/config";
import { httpHref } from "@/lib/http-url";
import { decodeStringList } from "@/lib/json-list";
import {
  resolveCaption,
  resolveCaseFrom,
  resolveTextFrom,
  storedCaseText,
  storedText,
  type ByLocale,
  type CaseColumns,
  type CaseText,
  type Localized,
  type ProjectText,
  type ResolvedCase,
  type ResolvedText,
  type TextColumns,
} from "@/lib/project-resolve";
import type { Project, ProjectCategory, ProjectStatus, SourceVisibility } from "@/lib/projects";

/**
 * A row of `Project` as the site shows it, in one language. Pure, and without
 * the dictionaries: the seed of the project comes as an argument. The site
 * (`@/lib/projects-repo`) and the preview of the backoffice's editor both
 * call this one, so the preview is what the site will show.
 */

/** One image of the gallery. Without a `url` it is a stylized placeholder. */
export type RepoImage = {
  url: string;
  caption: Localized<string> | null;
  monogram?: string;
};

/**
 * A project with its text resolved for one language. Each piece carries the
 * language it is written in, because a project with text in one language only
 * is shown in that one.
 */
export type RepoProject = Omit<Project, "gallery"> &
  ResolvedText & {
    gallery: RepoImage[];
    /** Set when the project is a success case of the home. */
    successCase: ResolvedCase | null;
  };

/** The columns the site reads, and the gallery. */
export type ProjectViewRow = TextColumns &
  CaseColumns & {
    slug: string;
    name: string;
    year: string;
    category: string;
    status: string;
    featured: boolean;
    monogram: string;
    accentFrom: string;
    accentTo: string;
    stackJson: string;
    sourceVisibility: string;
    repoUrl: string | null;
    demoUrl: string | null;
    caseUrl: string | null;
    coverImage: string | null;
    casePosition: number | null;
    images: { path: string; captionEn: string | null; captionPt: string | null }[];
  };

/** The text of the repository for this project, which the database wins over. */
export type ProjectSeed = { text: ByLocale<ProjectText>; cases: ByLocale<CaseText> };

/**
 * A path on this site, or nothing. Second lock, like `httpHref` below: next/image
 * throws on a host it does not know, and one bad row would take the page down.
 */
export function sitePath(path: string): string | null {
  return /^\/(?![/\\])[^\s\\]*$/.test(path) && !path.includes("..") ? path : null;
}

export function projectView(row: ProjectViewRow, lang: Locale, seed: ProjectSeed): RepoProject {
  return {
    slug: row.slug,
    name: row.name,
    year: row.year,
    category: row.category as ProjectCategory,
    status: row.status as ProjectStatus,
    featured: row.featured,
    monogram: row.monogram,
    accent: { from: row.accentFrom, to: row.accentTo },
    stack: decodeStringList(row.stackJson),
    sourceVisibility: (row.sourceVisibility as SourceVisibility) ?? "public",
    // Second lock on the schemes, on the read side: these three columns become
    // `href` on the public site, and rows written before `httpUrlSchema`
    // existed (or written straight into the DB) were never checked. Anything
    // that is not http(s) — `javascript:`, `data:`, `vbscript:` — is dropped
    // here instead of reaching a renderer we have to trust.
    links: {
      repo: httpHref(row.repoUrl),
      demo: httpHref(row.demoUrl),
      case: httpHref(row.caseUrl),
    },
    coverImage: row.coverImage ?? null,
    ...resolveTextFrom(lang, [storedText(row), seed.text]),
    gallery: row.images.flatMap((image) => {
      const url = sitePath(image.path);
      if (!url) return [];
      const captions = { en: image.captionEn, "pt-BR": image.captionPt };
      return [{ url, caption: resolveCaption(lang, captions) }];
    }),
    successCase: resolveCaseFrom(lang, row.casePosition, [storedCaseText(row), seed.cases]),
  };
}
