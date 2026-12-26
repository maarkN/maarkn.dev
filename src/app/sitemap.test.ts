import { describe, expect, it, vi } from "vitest";
import { getPosts } from "@/lib/ghost";
import { routeAlternates } from "@/lib/seo";
import { timeline } from "@/lib/timeline";
import sitemap from "./sitemap";

/* The loaders touch Ghost and the DB; both are replaced so the test proves
   the sitemap's shape, not the backends. The project slugs are deliberately
   absent from the static catalogue: the DB-first list must win, as it does
   on the pages. One post has a last save in Ghost, the other only its
   publication, like the notes kept in the repository; one project has a
   date, the other none, like the seed. */
const EDITED = "2026-06-02T08:30:00.000Z";
const PUBLISHED = "2026-05-20T12:00:00.000Z";
const PROJECT_DATE = new Date("2026-07-14T18:45:00.000Z");

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ghost", () => ({
  getPosts: vi.fn(async () => [
    { slug: "hello-world", publishedAt: "2026-04-01T09:00:00.000Z", updatedAt: EDITED },
    { slug: "second-post", publishedAt: PUBLISHED },
  ]),
}));
vi.mock("@/lib/projects-repo", () => ({
  getAllProjects: vi.fn(async () => [{ slug: "db-only-project" }, { slug: "another-db-project" }]),
  getProjectsModifiedAt: vi.fn(async () => new Map([["db-only-project", PROJECT_DATE]])),
}));

const paths = async () => (await sitemap()).map((e) => new URL(e.url).pathname);

/** The entry of one address, by its path. */
const at = async (path: string) => {
  const entry = (await sitemap()).find((e) => new URL(e.url).pathname === path);
  if (!entry) throw new Error(`${path} is not in the sitemap`);
  return entry;
};

describe("sitemap", () => {
  it("leaves the CLI version out, indexable as it is", async () => {
    expect((await paths()).filter((u) => u.includes("terminal"))).toEqual([]);
  });

  it("lists /projects in both locales and never /chat", async () => {
    const urls = await paths();
    expect(urls).toContain("/en/projects");
    expect(urls).toContain("/pt-BR/projects");
    expect(urls.some((u) => u.includes("/chat"))).toBe(false);
  });

  it("lists home, the four listings, the summary, projects, career and posts per locale", async () => {
    const urls = await paths();
    for (const l of ["en", "pt-BR"]) {
      for (const p of ["", "/projects", "/career", "/summary", "/blog", "/links"]) {
        expect(urls).toContain(`/${l}${p}`);
      }
      expect(urls).toContain(`/${l}/projects/db-only-project`);
      expect(urls).toContain(`/${l}/blog/hello-world`);
      for (const t of timeline) expect(urls).toContain(`/${l}/career/${t.slug}`);
    }
    // 1 home + 4 listings + the summary + 2 projects + N career + 2 posts, times 2 locales
    expect(urls).toHaveLength((1 + 4 + 1 + 2 + timeline.length + 2) * 2);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("uses the same project list as the pages (DB rows replace the static catalogue)", async () => {
    const urls = await paths();
    const { projects } = await import("@/lib/projects");
    for (const p of projects) expect(urls).not.toContain(`/en/projects/${p.slug}`);
  });

  it("declares the pages' own hreflang set on every entry, x-default included", async () => {
    for (const entry of await sitemap()) {
      const path = new URL(entry.url).pathname.replace(/^\/(en|pt-BR)/, "");
      expect(entry.alternates?.languages).toEqual({
        en: `https://maarkn.dev/en${path}`,
        "pt-BR": `https://maarkn.dev/pt-BR${path}`,
        "x-default": `https://maarkn.dev/en${path}`,
      });
      const page = routeAlternates("en", path).languages as Record<string, string>;
      expect(entry.alternates?.languages).toEqual(
        Object.fromEntries(Object.entries(page).map(([lang, href]) => [lang, `https://maarkn.dev${href}`])),
      );
    }
  });
});

describe("the sitemap's dates", () => {
  it("dates a project by its row, a post by its last save or else its publication", async () => {
    for (const l of ["en", "pt-BR"]) {
      expect((await at(`/${l}/projects/db-only-project`)).lastModified).toEqual(PROJECT_DATE);
      expect((await at(`/${l}/blog/hello-world`)).lastModified).toEqual(new Date(EDITED));
      expect((await at(`/${l}/blog/second-post`)).lastModified).toEqual(new Date(PUBLISHED));
    }
  });

  it("dates /projects and /blog by the newest of what they list", async () => {
    expect((await at("/en/projects")).lastModified).toEqual(PROJECT_DATE);
    expect((await at("/pt-BR/blog")).lastModified).toEqual(new Date(EDITED));
  });

  it("gives no date to a page that keeps none, never the time it is generated", async () => {
    const undated = ["", "/career", "/summary", "/links", "/projects/another-db-project"];
    for (const l of ["en", "pt-BR"]) {
      for (const p of [...undated, ...timeline.map((t) => `/career/${t.slug}`)]) {
        expect((await at(`/${l}${p}`)).lastModified, `/${l}${p}`).toBeUndefined();
      }
    }
  });

  it("leaves out a date Ghost writes that is not one", async () => {
    vi.mocked(getPosts).mockResolvedValueOnce([
      { slug: "broken-date", publishedAt: "2026-04-01T09:00:00.000Z", updatedAt: "not a date" },
    ] as Awaited<ReturnType<typeof getPosts>>);
    const entries = await sitemap();
    const post = entries.find((e) => e.url.endsWith("/en/blog/broken-date"));
    expect(post?.lastModified).toBeUndefined();
    expect(entries.find((e) => e.url.endsWith("/en/blog"))?.lastModified).toBeUndefined();
  });

  it("writes neither changefreq nor priority, which Google ignores", async () => {
    for (const entry of await sitemap()) {
      expect(entry.changeFrequency).toBeUndefined();
      expect(entry.priority).toBeUndefined();
    }
  });
});
