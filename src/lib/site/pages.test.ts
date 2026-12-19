import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import {
  ariaCurrent,
  currentPage,
  NAV_SECTIONS,
  OLD_ANCHORS,
  pageHref,
  PAGES,
  PAPER_SECTIONS,
  sectionHref,
  SECTIONS,
  TOP_PAGES,
} from "./pages";

describe("the site's map", () => {
  it("addresses pages and sections in the language of the visitor", () => {
    expect(pageHref("pt-BR", "home")).toBe("/pt-BR");
    expect(pageHref("en", "projects")).toBe("/en/projects");
    expect(sectionHref("en", "contact")).toBe("/en#contact");
    expect(PAGES).toEqual(expect.arrayContaining([...TOP_PAGES]));
  });

  it("lists the 1-minute summary in the top, after the projects (docs/design/site.md)", () => {
    expect(TOP_PAGES).toEqual(["career", "projects", "summary", "blog"]);
    expect(pageHref("pt-BR", "summary")).toBe("/pt-BR/summary");
    expect(currentPage("/en/summary")).toEqual({ page: "summary", exact: true });
  });

  it("knows which page the visitor is on, and when they are inside it", () => {
    expect(currentPage("/en")).toEqual({ page: "home", exact: true });
    expect(currentPage("/pt-BR/projects")).toEqual({ page: "projects", exact: true });
    expect(currentPage("/pt-BR/projects/")).toEqual({ page: "projects", exact: true });
    expect(currentPage("/en/blog/a-post")).toEqual({ page: "blog", exact: false });
    expect(currentPage("/en/nowhere")).toBeNull();
    // Not a page by having its name at the start.
    expect(currentPage("/en/projectsx")).toBeNull();
  });

  it("marks the current one, and only that one", () => {
    expect(ariaCurrent("/en/projects", "projects")).toBe("page");
    expect(ariaCurrent("/en/projects/x", "projects")).toBe("true");
    expect(ariaCurrent("/en/projects/x", "career")).toBeUndefined();
    // Everything is under the home, and that does not make it current.
    expect(ariaCurrent("/en/projects", "home")).toBeUndefined();
  });
});

describe("the home of N1", () => {
  it("has its ten sections in the prototype's order, and five of them in the top", () => {
    expect(SECTIONS).toEqual([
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
    ]);
    expect(NAV_SECTIONS).toEqual(["engineering", "projects", "method", "career", "about"]);
    expect(PAPER_SECTIONS).toEqual(["projects", "career"]);
  });

  it("keeps every old anchor of the home leading to a section that exists", () => {
    // The eight sections of the home before N1, in their order.
    const before = ["about", "experience", "cases", "solve", "process", "tech", "projects", "contact"];
    const kept = before.filter((section) => !(SECTIONS as readonly string[]).includes(section));
    expect(Object.keys(OLD_ANCHORS).sort()).toEqual([...kept].sort());
    for (const section of Object.values(OLD_ANCHORS)) expect(SECTIONS).toContain(section);
    expect(sectionHref("en", "career")).toBe("/en#career");
  });

  it("names every section in both languages, with the same words in the dictionaries", () => {
    for (const site of [en.site, ptBR.site]) {
      expect(Object.keys(site.n1.chrome.sections).sort()).toEqual([...SECTIONS].sort());
      for (const section of SECTIONS) expect(site.n1.chrome.sections[section]).toBeTruthy();
    }
  });
});

/** Every key of a JSON tree, as dotted paths. */
function paths(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([key, inner]) => paths(inner, prefix ? `${prefix}.${key}` : key));
}

describe("the words of N1", () => {
  it("are the same keys in both languages, none of them empty", () => {
    expect(paths(ptBR.site.n1)).toEqual(paths(en.site.n1));
    for (const site of [en.site, ptBR.site]) {
      for (const path of paths(site.n1)) {
        const value = path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], site.n1);
        expect(value, path).not.toBe("");
      }
    }
  });
});
