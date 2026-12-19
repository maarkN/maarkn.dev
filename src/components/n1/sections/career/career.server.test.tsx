import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { companyName, LEAD_EXPERIENCE } from "@/lib/n1/career";
import type { RepoProject } from "@/lib/projects-repo";
import { site } from "@/lib/site";
import { isOwn } from "@/lib/site/projects";
import { timeline } from "@/lib/timeline";

/**
 * Trajetória, the pilot and the hangar (group 8 of n1-redesign) as the server
 * sends them: what is read without JavaScript. Without a database the
 * projects are the seed; `repo.rows` stands for the backoffice's. What the
 * page does once it answers is in sections.test.tsx.
 */

const repo = vi.hoisted(() => ({ rows: null as RepoProject[] | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ dbConfigured: false, db: {} }));
vi.mock("@/app/_actions/contact", () => ({ submitContact: vi.fn() }));
vi.mock("@/lib/projects-repo", async (original) => {
  const actual = await original<typeof import("@/lib/projects-repo")>();
  return { ...actual, getAllProjects: async (lang: "en" | "pt-BR") => repo.rows ?? actual.getAllProjects(lang) };
});

const { Career } = await import("./career");
const { About } = await import("./about");
const { Contact } = await import("./contact");
const { getAllProjects } = await import("@/lib/projects-repo");

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};
const parse = (html: string) => new JSDOM(html).window.document;
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

const WORDS = { en: en.site.n1, "pt-BR": ptBR.site.n1 } as const;
type Lang = keyof typeof WORDS;
const career = async (lang: Lang) => Career({ t: WORDS[lang], locale: lang }) as Promise<ReactElement>;

beforeEach(() => {
  repo.rows = null;
});

describe("Trajetória, in the server's HTML", () => {
  it("has the numbers with their sources, the title, the CV and every group with its name", async () => {
    const doc = parse(renderToStaticMarkup(await career("pt-BR")));
    const section = doc.getElementById("career")!;
    expect(section.getAttribute("aria-labelledby")).toBe("career-title");
    expect(section.getAttribute("data-surface")).toBe("paper");
    expect(text(doc.getElementById("career-title"))).toBe(ptBR.site.n1.career.title);
    expect([...section.querySelectorAll("ul[aria-label] > li")].map(text)).toEqual([
      `${ptBR.bigNumbers.items.years.value} ${ptBR.site.n1.career.numbers.years}`,
      `${ptBR.bigNumbers.items.projects.value} ${ptBR.site.n1.career.numbers.products}`,
      `${ptBR.bigNumbers.items.stacks.value} ${ptBR.site.n1.career.numbers.models}`,
      `4 ${ptBR.site.n1.career.numbers.mentees}`,
    ]);
    const cv = section.querySelector<HTMLAnchorElement>("a[download]")!;
    expect(cv.getAttribute("href")).toBe(site.cvPath);
    expect(text(cv)).toBe(ptBR.site.n1.career.cv);

    const groups = [...section.querySelectorAll("[data-list]")];
    expect(groups.map((group) => group.getAttribute("data-list"))).toEqual(["career", "consulting", "own"]);
    expect(groups.map((group) => text(group.querySelector("h3")))).toEqual(["Carreira", "Consultoria", "Autorais"]);
    expect(groups.map((group) => group.querySelectorAll("ol > li").length)).toEqual([timeline.length, 9, 5]);
    expect(groups.map((group) => group.hasAttribute("data-current"))).toEqual([true, false, false]);
    // Without JavaScript a style takes the controls away and shows every group.
    expect(section.querySelector("noscript")?.textContent).toContain("display:none");
  });

  it("opens the first row of each group, each one leading to its page", async () => {
    const doc = parse(renderToStaticMarkup(await career("pt-BR")));
    for (const group of doc.querySelectorAll("[data-list]")) {
      const rows = [...group.querySelectorAll("details")];
      expect(rows.map((row) => row.hasAttribute("open"))).toEqual(rows.map((_, index) => index === 0));
    }
    // The lead job opens Carreira, as in the prototype (careerLists).
    const lead = timeline.find((entry) => entry.key === LEAD_EXPERIENCE)!;
    const first = doc.querySelector("[data-list=career] li")!;
    expect(text(first.querySelector("summary"))).toContain(companyName(lead.company));
    expect(text(first.querySelector("summary"))).toContain("hoje");
    expect(first.querySelector("a")?.getAttribute("href")).toBe(`/pt-BR/career/${lead.slug}`);
    const project = doc.querySelector("[data-list=own] li a")!;
    expect(project.getAttribute("href")).toMatch(/^\/pt-BR\/projects\/[a-z0-9-]+$/);
    // Technologies through TechList: a logo before the name where there is one.
    expect(first.querySelectorAll("svg[data-tech-logo]").length).toBeGreaterThan(0);
  });

  it("names the filters with their counts, and hides a group the database leaves empty", async () => {
    const seed = await getAllProjects("en");
    repo.rows = seed.filter((project) => !isOwn(project));
    const doc = parse(renderToStaticMarkup(await career("en")));
    expect([...doc.querySelectorAll("[data-list]")].map((group) => group.getAttribute("data-list"))).toEqual([
      "career",
      "consulting",
    ]);
    expect([...doc.querySelectorAll("[role=group] button")].map(text)).toEqual([
      `Career${String(timeline.length).padStart(2, "0")} (${timeline.length})`,
      "Consulting09 (9)",
    ]);
  });

  it("writes the English, with English labels", async () => {
    const doc = parse(renderToStaticMarkup(await career("en")));
    expect(text(doc.getElementById("career-title"))).toBe(en.site.n1.career.title);
    expect(text(doc.querySelector("[data-list=career] li a"))).toBe(en.site.n1.career.experience);
    expect(text(doc.querySelector("[data-list=career] summary"))).toContain("present");
  });
});

describe("the pilot, in the server's HTML", () => {
  it("has the photo, the text, GitHub, LinkedIn and the Playlist, which waits for the page", () => {
    const doc = parse(renderToStaticMarkup(<About t={WORDS["pt-BR"]} />));
    const section = doc.getElementById("about")!;
    expect(text(doc.getElementById("about-title"))).toBe(ptBR.site.n1.about.title);
    expect(section.querySelector("img[alt='Marco Filho']")).not.toBeNull();
    const links = [...section.querySelectorAll<HTMLAnchorElement>("a[target=_blank]")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([site.social.github, site.social.linkedin]);
    for (const link of links) expect(link.getAttribute("rel")).toContain("noopener");
    const playlist = [...section.querySelectorAll("button")].find((button) => text(button).includes("Playlist"))!;
    expect(playlist.getAttribute("aria-haspopup")).toBe("dialog");
    expect(section.querySelector("noscript")?.textContent).toContain("display:none");
    // The helmet is the page's: the server sends the photo open.
    expect(section.querySelectorAll("img").length).toBe(1);
  });
});

describe("the hangar, in the server's HTML", () => {
  it("shows the email as a link, and the buttons only with JavaScript", () => {
    const doc = parse(renderToStaticMarkup(<Contact t={WORDS.en} />));
    const section = doc.getElementById("contact")!;
    expect(text(doc.getElementById("contact-title"))).toBe(en.site.n1.contact.title);
    const email = section.querySelector<HTMLAnchorElement>(`a[href="mailto:${site.email}"]`)!;
    expect(text(email)).toBe(site.email);
    expect(section.querySelector("button[aria-label='Copy email']")).not.toBeNull();
    expect(text(section.querySelector("button[aria-haspopup=dialog]"))).toBe(en.site.n1.contact.write);
    expect(section.querySelector("noscript")?.textContent).toContain("display:none");
  });
});


describe("the Resumo window, rendered by the server", () => {
  it("has everything in English, with the technologies' logos and links that work without the page", async () => {
    const { OverviewWindow } = await import("./overview-window");
    const labels = { trigger: en.site.n1.chrome.overview, ...en.site.n1.overview };
    const doc = parse(
      renderToStaticMarkup(<OverviewWindow open onClose={() => {}} locale="en" labels={labels} closeLabel="Close" />),
    );
    const dialog = doc.querySelector("dialog")!;
    expect(text(dialog.querySelector("h2"))).toBe(en.site.n1.overview.title);
    expect(text(dialog)).toContain(en.site.n1.overview.reach);
    expect(dialog.querySelectorAll("dd svg[data-tech-logo]").length).toBe(9);
    expect([...dialog.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual([
      "/en#career",
      "/en#talk",
      "/en#stack",
      site.cvPath,
      `mailto:${site.email}`,
      site.social.linkedin,
      site.social.github,
      "/en#projects",
      "/en/summary",
    ]);
  });
});
