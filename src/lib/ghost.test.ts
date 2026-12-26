import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Ghost, from the site's side: the language of a post, its topics, and the
 * notes kept in the repository whenever Ghost does not answer.
 */

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

/** The module reads its configuration when it loads. */
async function ghost({ live }: { live: boolean }) {
  vi.resetModules();
  vi.stubEnv("GHOST_URL", live ? "https://ghost.invalid/" : "");
  vi.stubEnv("GHOST_CONTENT_API_KEY", live ? "content-key" : "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  return import("./ghost");
}

const answer = (posts: unknown[]) =>
  vi.fn(async () => new Response(JSON.stringify({ posts }), { status: 200, headers: { "content-type": "application/json" } }));

describe("the language of a post", () => {
  it("is Portuguese with the internal tag #pt-BR, English otherwise", async () => {
    const { postLanguage } = await ghost({ live: false });
    expect(postLanguage([{ slug: "hash-pt-br" }])).toBe("pt-BR");
    expect(postLanguage([{ slug: "HASH-PT-BR" }, { slug: "ai" }])).toBe("pt-BR");
    expect(postLanguage([{ slug: "hash-en" }])).toBe("en");
    expect(postLanguage([{ slug: "pt-br" }])).toBe("en");
    expect(postLanguage([])).toBe("en");
  });

  it("comes from Ghost's tags, and the internal ones are not topics", async () => {
    vi.stubGlobal(
      "fetch",
      answer([
        {
          slug: "uma-nota",
          title: "Uma nota",
          html: "<p>Oi</p>",
          published_at: "2026-05-01T10:00:00.000Z",
          reading_time: 2,
          tags: [
            { name: "#pt-BR", slug: "hash-pt-br" },
            { name: "Arquitetura", slug: "arquitetura" },
          ],
        },
      ]),
    );
    const { getPosts } = await ghost({ live: true });
    const [post] = await getPosts(5);
    expect(post.lang).toBe("pt-BR");
    expect(post.tags).toEqual([{ name: "Arquitetura", slug: "arquitetura" }]);
  });
});

describe("the last save of a post", () => {
  it("is asked of Ghost and kept as updatedAt, the sitemap's lastmod", async () => {
    const fetch = answer([
      { slug: "edited", title: "Edited", published_at: "2026-05-01T10:00:00.000Z", updated_at: "2026-06-03T11:00:00.000Z" },
      { slug: "untouched", title: "Untouched", published_at: "2026-05-02T10:00:00.000Z" },
    ]);
    vi.stubGlobal("fetch", fetch);
    const { getPosts } = await ghost({ live: true });
    const [edited, untouched] = await getPosts(5);

    const asked = new URL(String((fetch.mock.calls[0] as unknown[])[0]));
    expect(asked.searchParams.get("fields")?.split(",")).toContain("updated_at");
    expect(edited.updatedAt).toBe("2026-06-03T11:00:00.000Z");
    expect(untouched.updatedAt).toBeUndefined();
  });

  it("is absent from the notes kept in the repository, whose date is their publication", async () => {
    const { getPosts } = await ghost({ live: false });
    for (const post of await getPosts(20)) {
      expect(post.updatedAt).toBeUndefined();
      expect(Number.isNaN(new Date(post.publishedAt).getTime())).toBe(false);
    }
  });
});

describe("when Ghost does not answer", () => {
  it("lists the notes kept in the repository, without throwing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("connect ECONNREFUSED"))));
    const { getPosts } = await ghost({ live: true });
    const posts = await getPosts(20);
    expect(posts.length).toBeGreaterThan(0);
    expect(posts.every((post) => post.title && post.html && post.lang === "en")).toBe(true);
  });

  it("lists them too when it answers with an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const { getPosts } = await ghost({ live: true });
    expect((await getPosts(3)).length).toBe(3);
  });

  it("still finds a kept note by its address, and nothing for an unknown one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("timeout"))));
    const { getPostBySlug } = await ghost({ live: true });
    expect((await getPostBySlug("voip-from-scratch"))?.title).toMatch(/VoIP/);
    expect(await getPostBySlug("no-such-note")).toBeNull();
  });

  it("is never asked when it is not configured", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { getPosts } = await ghost({ live: false });
    expect((await getPosts(2)).length).toBe(2);
    expect(fetch).not.toHaveBeenCalled();
  });
});
