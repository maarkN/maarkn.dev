import "server-only";
import { cache } from "react";
import type { Locale } from "@/i18n/config";
import { db, dbConfigured } from "@/lib/db";
import {
  MAX_SUCCESS_CASES,
  resolveCaption,
  resolveCase,
  resolveText,
  seedCaption,
  seedCaseText,
  seedCasePosition,
  seedText,
  type ResolvedCase,
} from "@/lib/project-text";
import { projectView, type RepoProject } from "@/lib/project-view";
import { projects as staticProjects, projectCategories, type Project } from "@/lib/projects";

export type { RepoImage, RepoProject } from "@/lib/project-view";

/** Deduped within a request; `null` means "use the seed". */
const readRows = cache(async () => {
  if (!dbConfigured) return null;
  try {
    const rows = await db.project.findMany({
      include: { images: { orderBy: { position: "asc" } } },
      orderBy: [{ featured: "desc" }, { year: "desc" }, { createdAt: "asc" }],
    });
    return rows.length > 0 ? rows : null;
  } catch (err) {
    console.error("[projects-repo] DB read failed; using the seed", err);
    return null;
  }
});

type ProjectRow = NonNullable<Awaited<ReturnType<typeof readRows>>>[number];

function rowToProject(row: ProjectRow, lang: Locale): RepoProject {
  return projectView(row, lang, { text: seedText(row.slug), cases: seedCaseText(row.slug) });
}

function seedToProject({ gallery = [], ...project }: Project, lang: Locale): RepoProject {
  return {
    ...project,
    ...resolveText(lang, project.slug, null),
    gallery: gallery.map(({ url, captionKey, monogram }) => ({
      url,
      caption: resolveCaption(lang, seedCaption(project.slug, captionKey)),
      monogram,
    })),
    successCase: resolveCase(lang, project.slug, seedCasePosition(project.slug), null),
  };
}

const curatedIndex = new Map(staticProjects.map((p, i) => [p.slug, i]));

/**
 * Featured first, then the order of the curated list in `lib/projects.ts`;
 * projects that only exist in the DB (created in the admin) go last, newest
 * year first. Stable, so ties keep the DB order.
 */
export function sortByCuratedOrder<T extends { slug: string; featured: boolean; year: string }>(
  items: T[]
): T[] {
  const position = (slug: string) => curatedIndex.get(slug) ?? Number.POSITIVE_INFINITY;
  return [...items].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    const byList = position(a.slug) - position(b.slug);
    if (byList !== 0 && Number.isFinite(byList)) return byList;
    if (Number.isFinite(position(a.slug)) !== Number.isFinite(position(b.slug))) {
      return Number.isFinite(position(a.slug)) ? -1 : 1;
    }
    return b.year.localeCompare(a.year);
  });
}

/**
 * All projects in one language. The database wins; without it, or when it fails
 * or has no project, the seed in the repository (ADR 0003).
 */
export const getAllProjects = cache(async (lang: Locale): Promise<RepoProject[]> => {
  const rows = await readRows();
  if (!rows) return staticProjects.map((project) => seedToProject(project, lang));
  return sortByCuratedOrder(rows.map((row) => rowToProject(row, lang)));
});

/**
 * When each project's page last changed, by slug: the newest `updatedAt` of
 * its row and of its images. Empty when `getAllProjects` serves the seed,
 * which keeps no date: the sitemap then leaves those `lastmod` out.
 */
export async function getProjectsModifiedAt(): Promise<Map<string, Date>> {
  const rows = await readRows();
  return new Map(
    (rows ?? []).map((row) => [
      row.slug,
      [row.updatedAt, ...row.images.map((image) => image.updatedAt)].reduce((a, b) => (b > a ? b : a)),
    ]),
  );
}

export const getFeaturedProjects = cache(async (lang: Locale): Promise<RepoProject[]> => {
  return (await getAllProjects(lang)).filter((p) => p.featured);
});

export async function getProjectBySlug(slug: string, lang: Locale): Promise<RepoProject | null> {
  return (await getAllProjects(lang)).find((p) => p.slug === slug) ?? null;
}

/** The success cases of the home, in the order Marco chose; at most three. */
export async function getSuccessCases(
  lang: Locale,
): Promise<(RepoProject & { successCase: ResolvedCase })[]> {
  return (await getAllProjects(lang))
    .flatMap((p) => (p.successCase ? [{ ...p, successCase: p.successCase }] : []))
    .sort((a, b) => a.successCase.position - b.successCase.position)
    .slice(0, MAX_SUCCESS_CASES);
}

export { projectCategories };
