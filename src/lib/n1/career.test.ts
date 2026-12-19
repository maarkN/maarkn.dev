import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { SYSTEM_PROMPT } from "@/lib/chat-system-prompt";
import { projects } from "@/lib/projects";
import { isOwn } from "@/lib/site/projects";
import { techLogo } from "@/lib/tech/logos";
import { timeline } from "@/lib/timeline";
import { toolkit } from "@/lib/toolkit";
import {
  careerCounts,
  careerLists,
  companyName,
  EMPLOYER_PROJECTS,
  LEAD_EXPERIENCE,
  MENTEES,
  OVERVIEW_STACK,
  twoDigits,
} from "./career";
import { hangarScale, journey, portraitFrame, portraitOpen } from "./motion/career";

const slugs = (list: readonly { slug: string }[]) => list.map((item) => item.slug);

describe("Trajetória's groups, from the seed (no database)", () => {
  const lists = careerLists(timeline, projects);

  it("lists every experience of the career page in Carreira, the lead job first and then newest first", () => {
    const keys = timeline.map((entry) => entry.key);
    expect(lists.career.map((entry) => entry.key)).toEqual([LEAD_EXPERIENCE, ...keys.filter((key) => key !== LEAD_EXPERIENCE)]);
    expect(lists.career[0]!.key).toBe("imobitech");
  });

  it("puts the projects with public code in Autorais, the same rule as the projects page", () => {
    expect(slugs(lists.own).sort()).toEqual(slugs(projects.filter(isOwn)).sort());
    expect(lists.own).toHaveLength(5);
  });

  it("puts the client projects in Consultoria, leaving out the ones built as an employee", () => {
    expect(lists.consulting).toHaveLength(9);
    for (const slug of Object.keys(EMPLOYER_PROJECTS)) expect(slugs(lists.consulting)).not.toContain(slug);
    for (const project of lists.consulting) expect(isOwn(project)).toBe(false);
  });

  it("keeps every employer project in the seed and every experience it names in the timeline", () => {
    for (const [slug, key] of Object.entries(EMPLOYER_PROJECTS)) {
      expect(slugs(projects), slug).toContain(slug);
      expect(timeline.map((entry) => entry.key), key).toContain(key);
    }
  });

  it("orders projects by year, newest first, the curated order breaking ties", () => {
    for (const list of [lists.consulting, lists.own]) {
      const years = list.map((project) => project.year);
      expect(years).toEqual([...years].sort().reverse());
    }
    const of2026 = slugs(lists.consulting.filter((project) => project.year === "2026"));
    expect(of2026).toEqual(slugs(projects.filter((project) => of2026.includes(project.slug))));
  });

  it("counts each group, as the filters show it", () => {
    expect(careerCounts(lists)).toEqual([
      { group: "career", count: timeline.length },
      { group: "consulting", count: 9 },
      { group: "own", count: 5 },
    ]);
    expect(twoDigits(9)).toBe("09");
    expect(twoDigits(12)).toBe("12");
  });
});

describe("Trajetória's groups, from the database", () => {
  const row = (slug: string, year: string, extra: object = {}) => ({ slug, year, sourceVisibility: "private", links: {}, ...extra });

  it("places a project created in the backoffice by its code: public repository in Autorais, otherwise Consultoria", () => {
    const lists = careerLists(timeline, [
      row("new-client", "2027"),
      row("new-own", "2027", { sourceVisibility: "public", links: { repo: "https://github.com/maarkN/new" } }),
      row("go-v2-fiscal-backend", "2026"),
    ]);
    expect(slugs(lists.consulting)).toEqual(["new-client"]);
    expect(slugs(lists.own)).toEqual(["new-own"]);
  });

  it("hides a group with nothing in it, and the others stay", () => {
    const lists = careerLists(timeline, [row("only-client", "2025")]);
    expect(careerCounts(lists).map(({ group }) => group)).toEqual(["career", "consulting"]);
    expect(careerCounts(careerLists([], [])).length).toBe(0);
  });
});

describe("the numbers and the Resumo, with their sources (D13)", () => {
  it("takes the mentees from the Imobitech experience", () => {
    expect(MENTEES).toBe("4");
    expect(en.career.details.imobitech.responsibilities.join(" ")).toMatch(/four developers/);
    expect(ptBR.career.details.imobitech.responsibilities.join(" ")).toMatch(/quatro desenvolvedores/);
  });

  it("says the years and the products of bigNumbers in the Resumo", () => {
    const years = en.bigNumbers.items.years.value;
    const products = en.bigNumbers.items.projects.value;
    expect(en.site.n1.overview.reach).toContain(years);
    expect(en.site.n1.overview.reach).toContain(products);
    expect(ptBR.site.n1.overview.reach).toContain(`Mais de ${years.replace("+", "")} anos`);
    expect(ptBR.site.n1.overview.reach).toContain(`mais de ${products.replace("+", "")} produtos`);
  });

  it("lists in the Resumo only technologies of the toolkit, each with its logo", () => {
    const known = Object.values(toolkit).flat().map((tool) => tool.name);
    for (const name of OVERVIEW_STACK) {
      expect(known, name).toContain(name);
      expect(techLogo(name), name).not.toBeNull();
    }
  });

  it("titles each experience of Carreira in both languages, and only experiences of the timeline", () => {
    const keys = timeline.map((entry) => entry.key);
    expect(Object.keys(ptBR.site.n1.career.roles)).toEqual(keys);
    expect(Object.keys(en.site.n1.career.roles)).toEqual(keys);
  });

  it("shows a company without the note after its name", () => {
    expect(companyName("Maarkn Dev Solutions · Consulting")).toBe("Maarkn Dev Solutions");
    expect(companyName("Imobitech")).toBe("Imobitech");
  });
});

describe("the languages, one line everywhere (D24)", () => {
  const LINE = {
    "pt-BR": "Português nativo · Inglês intermediário alto · Alemão iniciante",
    en: "Portuguese native · English upper-intermediate · German beginner",
  } as const;

  it.each([
    ["pt-BR", ptBR],
    ["en", en],
  ] as const)("says the same line in the leadership scene, the Resumo and the summary page, in %s", (locale, dict) => {
    const step = dict.site.n1.method.languages.items.map((language) => `${language.name} ${language.level}`).join(" · ");
    expect(step).toBe(LINE[locale]);
    expect(dict.site.n1.overview.languages.text).toBe(LINE[locale]);
    expect(dict.site.n1.pages.summary.values.languages).toBe(LINE[locale]);
  });

  it("gives the Rádio and the assistant's facts the same three levels", () => {
    expect(ptBR.site.n1.radio.topics.languages.answer).toMatch(/^Português nativo, inglês intermediário alto e alemão iniciante\./);
    expect(en.site.n1.radio.topics.languages.answer).toMatch(/^Native Portuguese, upper-intermediate English and beginner German\./);
    expect(SYSTEM_PROMPT).toContain("native Portuguese, upper-intermediate English and beginner German");
  });
});

describe("ROOST in Carreira (D26)", () => {
  const roost = timeline[0]!;

  it("is the newest of the timeline, a volunteer open-source contribution still going on, second in Carreira", () => {
    expect(roost).toMatchObject({ key: "roost", slug: "roost", company: "ROOST", period: "Sep 2026 — Now", current: true });
    expect(careerLists(timeline, projects).career[1]!.key).toBe("roost");
    expect(en.about.timeline.roost.role).toBe("Open-Source Contributor");
    expect(en.site.n1.career.roles.roost).toBe("Volunteer open-source contributor");
    expect(ptBR.site.n1.career.roles.roost).toBe("Colaborador voluntário de código aberto");
  });

  it("calls merged only what was merged, and names the rest as in review (the career material)", () => {
    for (const detail of [en.career.details.roost, ptBR.career.details.roost]) {
      const [upstream, coop, banking] = detail.achievements;
      expect(upstream).toMatch(/^content-review-filters #37, (merged|aceito):/);
      expect(coop).toMatch(/^Coop #1173, (merged|aceito):/);
      expect(banking).toMatch(/^Coop #1208, (in review|em revisão):/);
    }
  });

  it("is in the assistant's facts", () => {
    expect(SYSTEM_PROMPT).toMatch(/^- ROOST — open-source contributor.*\(Sep 2026 – now\)/m);
  });
});

describe("every experience, in both languages", () => {
  it.each(timeline.map((entry) => [entry.key, entry] as const))("%s has its role, summary and case", (_, entry) => {
    for (const dict of [en, ptBR]) {
      const roles = dict.about.timeline as Record<string, { role: string; summary: string } | undefined>;
      const details = dict.career.details as Record<string, { tagline: string } | undefined>;
      expect(roles[entry.key]?.role).toBeTruthy();
      expect(roles[entry.key]?.summary).toBeTruthy();
      expect(details[entry.slug]?.tagline).toBeTruthy();
    }
  });
});

describe("the scroll scenes of the end of the home", () => {
  it("fills Trajetória's line as the list goes up the screen", () => {
    expect(journey({ top: 900, height: 1000 }, 900)).toBe(0);
    expect(journey({ top: 85, height: 1000 }, 900)).toBeCloseTo(0.5);
    expect(journey({ top: -600, height: 1000 }, 900)).toBe(1);
  });

  it("opens the portrait as it rises, and its last frame is the photo whole without the helmet", () => {
    expect(portraitOpen({ top: 900, height: 600 }, 900)).toBe(0);
    expect(portraitOpen({ top: 100, height: 600 }, 900)).toBe(1);
    const closed = portraitFrame(0);
    expect(closed.photo).toBe(0);
    expect(closed.helmet.opacity).toBe(1);
    // The portrait as the server draws it, and with reduced motion: the photo whole, no helmet.
    const still = portraitFrame(1);
    expect(still.photo).toBe(1);
    expect(still.helmet.opacity).toBe(0);
    expect(still.rings).toBe(50);
    const half = portraitFrame(0.5);
    expect(half.helmet.opacity).toBeGreaterThan(0);
    expect(half.helmet.opacity).toBeLessThan(1);
  });

  it("brings the hangar closer only while the contact is below the top of the screen", () => {
    expect(hangarScale({ top: 900, height: 800 }, 900)).toBeCloseTo(1.14);
    expect(hangarScale({ top: 450, height: 800 }, 900)).toBeCloseTo(1.07);
    expect(hangarScale({ top: -10, height: 800 }, 900)).toBe(1);
  });
});
