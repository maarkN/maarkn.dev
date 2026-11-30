import { describe, expect, it } from "vitest";
import { projects as seed, type Project } from "@/lib/projects";
import { seedCasePosition } from "@/lib/project-text";
import {
  availability,
  codeAccess,
  filterCounts,
  filterProjects,
  highlights,
  hostOf,
  isOwn,
  listHref,
  MAX_QUERY,
  nextProject,
  OWN,
  projectActions,
  readFilter,
  readQuery,
  roleSummary,
  similarProjects,
  statusCounts,
  type ProjectFacts,
} from "./projects";

/** The seed, as the repository hands it to the pages without a database. */
const all = seed.map((p) => {
  const position = seedCasePosition(p.slug);
  return { ...p, successCase: position === null ? null : { position } };
});
const searchable = (p: ProjectFacts) => ({ title: p.name, terms: [...p.stack] });
const slugs = (list: readonly { slug: string }[]) => list.map((p) => p.slug);

function project(slug: string, extra: Partial<ProjectFacts> = {}): ProjectFacts {
  return {
    slug,
    name: slug,
    year: "2026",
    category: "web",
    status: "live",
    featured: false,
    stack: [],
    ...extra,
  };
}

describe("the address", () => {
  it("reads a category or the own projects from ?cat=, and nothing else", () => {
    expect(readFilter("ai")).toBe("ai");
    expect(readFilter(OWN)).toBe("own");
    expect(readFilter(["mobile", "ai"])).toBe("mobile");
    expect(readFilter("AI")).toBeNull();
    expect(readFilter("design")).toBeNull();
    expect(readFilter(undefined)).toBeNull();
  });

  it("reads the search trimmed and bounded", () => {
    expect(readQuery("  flutter  ")).toBe("flutter");
    expect(readQuery(["go", "rust"])).toBe("go");
    expect(readQuery(undefined)).toBe("");
    expect(readQuery("x".repeat(200))).toHaveLength(MAX_QUERY);
  });

  it("writes only what is set, in both languages", () => {
    expect(listHref("en", { filter: null, query: "" })).toBe("/en/projects");
    expect(listHref("pt-BR", { filter: "ai", query: "" })).toBe("/pt-BR/projects?cat=ai");
    expect(listHref("en", { filter: OWN, query: "node js" })).toBe("/en/projects?cat=own&q=node+js");
  });
});

describe("the list", () => {
  it("filters by category", () => {
    const ai = filterProjects(all, { filter: "ai", query: "" }, searchable);
    expect(ai.length).toBeGreaterThan(0);
    expect(ai.every((p) => p.category === "ai")).toBe(true);
    expect(slugs(ai)).toEqual(slugs(all.filter((p) => p.category === "ai")));
  });

  it("shows only Marco's own projects: open code on a public repository", () => {
    const own = filterProjects(all, { filter: OWN, query: "" }, searchable);
    expect(slugs(own)).toEqual(["remote-harness", "maarkn-dev", "jobradar-ai", "cloudscraper-go", "cloudscraper-js"]);
    expect(isOwn({ sourceVisibility: "public", links: {} })).toBe(false);
    expect(isOwn({ sourceVisibility: "private", links: { repo: "https://github.com/x/y" } })).toBe(false);
  });

  it("finds by technology", () => {
    const flutter = filterProjects(all, { filter: null, query: "flutter" }, searchable);
    expect(slugs(flutter).sort()).toEqual(["collectprime-app", "fintech-loan-api", "medical-shift-marketplace"]);

    const kafka = [project("events", { stack: ["Go", "Kafka"] }), project("site", { stack: ["Astro"] })];
    expect(slugs(filterProjects(kafka, { filter: null, query: "kafka" }, searchable))).toEqual(["events"]);
    expect(slugs(filterProjects(kafka, { filter: null, query: "KAFKA" }, searchable))).toEqual(["events"]);
  });

  it("finds without accents, and by name", () => {
    const found = filterProjects(all, { filter: null, query: "cidadao" }, searchable);
    expect(slugs(found)).toEqual(["municipalities-chatbot"]);
    expect(slugs(filterProjects(all, { filter: null, query: "bula" }, searchable))).toEqual(["drug-leaflet-platform"]);
  });

  it("searches inside the filter", () => {
    expect(slugs(filterProjects(all, { filter: "mobile", query: "nestjs" }, searchable))).toEqual([
      "medical-shift-marketplace",
      "collectprime-app",
    ]);
  });

  it("is empty when nothing matches, also inside a category without projects", () => {
    expect(filterProjects(all, { filter: null, query: "cobol" }, searchable)).toEqual([]);
    expect(filterProjects(all, { filter: "client", query: "" }, searchable)).toEqual([]);
    expect(filterProjects(all, { filter: null, query: "???" }, searchable)).toEqual([]);
  });

  it("counts every entry of the bar", () => {
    const counts = filterCounts(all);
    expect(counts.get(null)).toBe(all.length);
    expect(counts.get(OWN)).toBe(5);
    expect(counts.get("client")).toBe(0);
    const categories = (["web", "mobile", "ai", "backend", "client"] as const).map((c) => counts.get(c) ?? 0);
    expect(categories.reduce((a, b) => a + b, 0)).toBe(all.length);
  });

  it("counts by status, from what can be used to what was wound down", () => {
    const counts = statusCounts(all);
    expect(counts.map((c) => c.status)).toEqual(["live", "internal", "nda", "archived"]);
    expect(counts.reduce((n, c) => n + c.count, 0)).toBe(all.length);
    expect(statusCounts([project("a", { status: "archived" })])).toEqual([{ status: "archived", count: 1 }]);
    expect(statusCounts([])).toEqual([]);
  });
});

describe("the highlights", () => {
  it("are the featured projects, the success cases first", () => {
    expect(slugs(highlights(all))).toEqual([
      "dermatology-ai-platform",
      "medical-shift-marketplace",
      "voip-platform",
      "remote-harness",
      "go-v2-fiscal-backend",
    ]);
  });

  it("show 5 when more are featured: the success cases in the order of the home, then the list's", () => {
    const list = [
      project("a", { featured: true }),
      project("b", { featured: true, successCase: { position: 2 } }),
      project("c"),
      project("d", { featured: true }),
      project("e", { featured: true, successCase: { position: 1 } }),
      project("f", { featured: true }),
      project("g", { featured: true }),
      project("h", { featured: true }),
    ];
    expect(slugs(highlights(list))).toEqual(["e", "b", "a", "d", "f"]);
  });

  it("never include a project that is not featured, and may be fewer", () => {
    const list = [project("a"), project("b", { featured: true }), project("c", { featured: true, successCase: { position: 1 } })];
    expect(slugs(highlights(list))).toEqual(["c", "b"]);
    expect(highlights([project("a")])).toEqual([]);
  });
});

describe("similar projects", () => {
  const list = [
    project("one", { category: "mobile", stack: ["Flutter", "NestJS"] }),
    project("two", { category: "web", stack: ["NestJS"] }),
    project("three", { category: "mobile", stack: ["Swift"] }),
    project("four", { category: "mobile", stack: ["Flutter", "PostgreSQL + pgvector"] }),
    project("five", { category: "backend", stack: ["Go"] }),
    project("six", { category: "web", stack: ["pgvector"] }),
  ];

  it("weigh the category and each technology in common", () => {
    expect(slugs(similarProjects(list[0], list))).toEqual(["four", "three", "two"]);
    expect(slugs(similarProjects(list[3], list))).toEqual(["one", "three", "six"]);
  });

  it("keep the order of the list on a tie, every time", () => {
    const tied = [project("a", { stack: ["Go"] }), project("b", { stack: ["Go"] }), project("c", { stack: ["Go"] })];
    const target = project("x", { category: "ai", stack: ["Go"] });
    expect(slugs(similarProjects(target, tied))).toEqual(["a", "b", "c"]);
    expect(slugs(similarProjects(target, [...tied]))).toEqual(slugs(similarProjects(target, tied)));
  });

  it("are none when nothing is in common", () => {
    expect(similarProjects(list[4], list)).toEqual([]);
  });

  it("never include the project itself", () => {
    for (const p of all) expect(slugs(similarProjects(p, all))).not.toContain(p.slug);
  });
});

describe("the next project", () => {
  it("is the one after it, and after the last the first", () => {
    const list = [project("a"), project("b"), project("c")];
    expect(nextProject(list[0], list)?.slug).toBe("b");
    expect(nextProject(list[2], list)?.slug).toBe("a");
  });

  it("is none for a project alone or out of the list", () => {
    expect(nextProject(project("a"), [project("a")])).toBeNull();
    expect(nextProject(project("z"), [project("a"), project("b")])).toBeNull();
  });
});

describe("the quick questions", () => {
  const byStatus = (status: Project["status"], links: ProjectFacts["links"] = {}) => availability({ status, links });

  it("say a live project is live, with its address", () => {
    expect(byStatus("live", { demo: "https://www.remoteharness.app/en" })).toEqual({ kind: "live", host: "remoteharness.app" });
    expect(byStatus("live")).toEqual({ kind: "live", host: null });
  });

  it("never suggest that a project wound down is there, even with a link", () => {
    expect(byStatus("archived", { demo: "https://example.com" })).toEqual({ kind: "archived" });
    expect(byStatus("internal")).toEqual({ kind: "internal" });
    expect(byStatus("nda")).toEqual({ kind: "nda" });
  });

  it("say whether the code is open", () => {
    expect(codeAccess({ sourceVisibility: "public", links: { repo: "https://github.com/maarkN/x" } })).toEqual({
      kind: "open",
      host: "github.com",
    });
    expect(codeAccess({ sourceVisibility: "public", links: {} })).toEqual({ kind: "unpublished" });
    expect(codeAccess({ sourceVisibility: "private", links: { repo: "https://github.com/maarkN/x" } })).toEqual({
      kind: "private",
    });
  });

  it("sum the role up in a few words", () => {
    expect(roleSummary("Sole engineer: product design, architecture, all apps.")).toBe("Sole engineer");
    expect(roleSummary("Backend, staff admin, docs and infrastructure; rewrote the legacy API.")).toBe(
      "Backend, staff admin, docs and infrastructure",
    );
    expect(roleSummary("Tech Lead and sole backend author.")).toBe("Tech Lead and sole backend author");
    expect(roleSummary("Fullstack developer, then senior and main engineer.")).toBe(
      "Fullstack developer, then senior and main engineer",
    );
    expect(roleSummary("Built on Node.js and Go")).toBe("Built on Node.js and Go");
  });

  it("read a host or nothing", () => {
    expect(hostOf("https://github.com/maarkN/x")).toBe("github.com");
    expect(hostOf("not a url")).toBeNull();
    expect(hostOf(undefined)).toBeNull();
  });
});

describe("the actions", () => {
  it("open the live site and the public code", () => {
    expect(projectActions({ sourceVisibility: "public", links: { demo: "https://a.app", repo: "https://github.com/x" } })).toEqual({
      open: "https://a.app",
      code: "https://github.com/x",
      demo: false,
    });
  });

  it("never link the code of a private project", () => {
    expect(projectActions({ sourceVisibility: "private", links: { demo: "https://a.app", repo: "https://github.com/x" } })).toEqual({
      open: "https://a.app",
      code: null,
      demo: false,
    });
  });

  it("ask for a demonstration when there is no site and no public code", () => {
    expect(projectActions({ sourceVisibility: "private", links: {} })).toEqual({ open: null, code: null, demo: true });
    expect(projectActions({ sourceVisibility: "public", links: {} }).demo).toBe(true);
    for (const p of all.filter((p) => !p.links?.demo && p.sourceVisibility === "private")) {
      expect(projectActions(p).demo, p.slug).toBe(true);
    }
  });
});
