import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { projects } from "@/lib/projects";
import { formatPeriod, personalProjects, PROCESS_LOOPS, SOLVE_PROOFS } from "./home";

describe("the personal projects", () => {
  it("are the ones with open code, the featured first", () => {
    const { featured, others } = personalProjects(projects);
    expect(featured?.slug).toBe("remote-harness");
    expect(others.map((p) => p.slug)).toEqual(["maarkn-dev", "jobradar-ai", "cloudscraper-go", "cloudscraper-js"]);
  });

  it("leave out private code and projects without a repository", () => {
    const { featured, others } = personalProjects([
      { featured: true, sourceVisibility: "private", links: { repo: "https://github.com/x/y" } },
      { featured: false, sourceVisibility: "public", links: {} },
    ]);
    expect(featured).toBeNull();
    expect(others).toEqual([]);
  });

  it("are none, not an error, when the list is empty", () => {
    expect(personalProjects([])).toEqual({ featured: null, others: [] });
  });
});

describe("the period of an experience", () => {
  it("is written in the language of the page", () => {
    expect(formatPeriod("Apr 2026 — Now", "en", "now")).toBe("Apr 2026 – now");
    expect(formatPeriod("Apr 2026 — Now", "pt-BR", "hoje")).toBe("abr 2026 – hoje");
    expect(formatPeriod("Jan 2024 — Nov 2024", "pt-BR", "hoje")).toBe("jan 2024 – nov 2024");
  });

  it("is shown as it is when it cannot be read", () => {
    expect(formatPeriod("2024", "en", "now")).toBe("2024");
    expect(formatPeriod("Spring 2024 — Now", "en", "now")).toBe("Spring 2024 – now");
  });
});

describe("the facts behind the texts", () => {
  it("has one proof for each pain, by its key, in both languages", () => {
    const pains = Object.keys(SOLVE_PROOFS).sort();
    for (const dict of [en, ptBR]) expect(Object.keys(dict.site.home.solve.items).sort()).toEqual(pains);
    for (const slug of Object.values(SOLVE_PROOFS)) expect(projects.map((p) => p.slug)).toContain(slug);
  });

  it("never names, in a solution, the project that proves another pain", () => {
    const name = (slug: string) => projects.find((p) => p.slug === slug)!.name;
    for (const dict of [en, ptBR]) {
      for (const [pain, { solution }] of Object.entries(dict.site.home.solve.items)) {
        for (const [other, slug] of Object.entries(SOLVE_PROOFS)) {
          if (other !== pain) expect(solution, `${pain} names ${other}'s proof`).not.toContain(name(slug));
        }
      }
    }
  });

  it("has five steps, and loops between steps that exist", () => {
    for (const dict of [en, ptBR]) expect(dict.site.home.process.steps).toHaveLength(5);
    for (const { from, to } of PROCESS_LOOPS) {
      expect(from).toBeGreaterThan(to);
      expect(from).toBeLessThanOrEqual(5);
      expect(to).toBeGreaterThanOrEqual(1);
    }
  });
});
