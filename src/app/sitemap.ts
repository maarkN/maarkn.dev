import type { MetadataRoute } from "next";
import { SITE_URL, hreflangPaths } from "@/lib/seo";
import { defaultLocale, locales } from "@/i18n/config";
import { getPosts } from "@/lib/ghost";
import { projects as staticProjects } from "@/lib/projects";
import { getAllProjects, getProjectsModifiedAt } from "@/lib/projects-repo";
import { timeline } from "@/lib/timeline";

/*
 * Every public route in both locales, each with the pages' own hreflang set
 * (`hreflangPaths`, `x-default` included): home, the four listings, the
 * 1-minute summary, each project case, each career entry and each post.
 * `/chat` is a redirect and the CLI version repeats what the pages say: both
 * stay out (the CLI version stays indexable, with its own canonical
 * address). Projects come from the same DB-first loader as the pages
 * (`getAllProjects` replaces the static list once the admin has rows, so
 * listing and sitemap always agree); career is the static timeline; posts
 * come from Ghost through the same cached loader as the blog. The sitemap is
 * regenerated hourly instead of frozen at build time.
 *
 * `lastModified` is when the page's content last changed, and only where one
 * date covers the whole page: a project's case, by its row and images in the
 * database (removing an image dates the row, `removeProjectImage`), and a
 * post, by its last save in Ghost (its publication, for the notes kept in the
 * repository). Every other page carries none. The career entries and the
 * links are the dictionaries and the code, which keep no date; the home and
 * the summary mix project rows with that text; and a listing (/projects,
 * /blog) changes when an item leaves it, which no remaining row records, so
 * the newest of what it lists would move back in time. The time of the
 * regeneration is no answer either: it would tell crawlers that every page
 * changed every hour, and Google and Bing stop trusting a `lastmod` that
 * does. No `changeFrequency` nor `priority`: Google ignores both, and Bing
 * largely does.
 */
export const revalidate = 3600;

type Entry = { path: string; lastModified?: Date };

/** A date `toISOString` can write, or nothing. */
function validDate(value: string | undefined): Date | undefined {
  const date = value === undefined ? undefined : new Date(value);
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, projects, projectDates] = await Promise.all([
    getPosts(50).catch(() => []),
    getAllProjects(defaultLocale).catch(() => staticProjects),
    getProjectsModifiedAt().catch(() => new Map<string, Date>()),
  ]);

  const projectEntries: Entry[] = projects.map((p) => ({
    path: `/projects/${p.slug}`,
    lastModified: projectDates.get(p.slug),
  }));
  const postEntries: Entry[] = posts.map((post) => ({
    path: `/blog/${post.slug}`,
    lastModified: validDate(post.updatedAt ?? post.publishedAt),
  }));

  const entries: Entry[] = [
    ...["", "/projects", "/career", "/summary", "/blog", "/links"].map((path) => ({ path })),
    ...projectEntries,
    ...timeline.map((t) => ({ path: `/career/${t.slug}` })),
    ...postEntries,
  ];

  return entries.flatMap(({ path, lastModified }) => {
    const languages = Object.fromEntries(
      Object.entries(hreflangPaths(path)).map(([lang, href]) => [lang, `${SITE_URL}${href}`]),
    );
    return locales.map((l) => ({
      url: `${SITE_URL}/${l}${path}`,
      lastModified,
      alternates: { languages },
    }));
  });
}
