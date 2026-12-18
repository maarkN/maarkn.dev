// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import type { Dictionary } from "@/i18n/config";
import { resolveCase, resolveText } from "@/lib/project-text";
import { projects as seed, successCaseSlugs } from "@/lib/projects";
import type { RepoProject } from "@/lib/projects-repo";
import { site } from "@/lib/site";
import { LEGACY_SECTIONS as SECTIONS } from "@/lib/site/pages";
import { timeline } from "@/lib/timeline";
import { toolkit } from "@/lib/toolkit";
import { About } from "./about";
import { Cases, type SuccessCase } from "./cases";
import { Contact } from "./contact";
import { Experience } from "./experience";
import { Opening } from "./opening";
import { PersonalProjects } from "./personal-projects";
import { Process } from "./process";
import { Solve } from "./solve";
import { Tech } from "./tech";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/en",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/_actions/contact", () => ({ submitContact: vi.fn() }));

type Locale = "en" | "pt-BR";
const DICTS = { en: en as unknown as Dictionary, "pt-BR": ptBR as unknown as Dictionary };

/** The seed as `projects-repo` gives it without a database. */
function repo(locale: Locale): RepoProject[] {
  return seed.map(({ gallery = [], ...project }) => ({
    ...project,
    ...resolveText(locale, project.slug, null),
    gallery: gallery.map(({ url, monogram }) => ({ url, caption: null, monogram })),
    successCase: resolveCase(
      locale,
      project.slug,
      successCaseSlugs.includes(project.slug) ? successCaseSlugs.indexOf(project.slug) + 1 : null,
      null,
    ),
  }));
}
const casesOf = (projects: RepoProject[]) =>
  projects.filter((p): p is SuccessCase => p.successCase !== null).sort((a, b) => a.successCase.position - b.successCase.position);

function Home({ locale, projects = repo(locale) }: { locale: Locale; projects?: RepoProject[] }) {
  const dict = DICTS[locale];
  return (
    <main>
      <Opening locale={locale} dict={dict} available={site.available} />
      <About locale={locale} dict={dict} />
      <Experience locale={locale} dict={dict} entries={timeline} />
      <Cases locale={locale} dict={dict} cases={casesOf(projects)} />
      <Solve locale={locale} dict={dict} projects={projects} />
      <Process locale={locale} dict={dict} />
      <Tech locale={locale} dict={dict} projects={projects} entries={timeline} />
      <PersonalProjects locale={locale} dict={dict} projects={projects} />
      <Contact locale={locale} dict={dict} />
    </main>
  );
}

/** The HTML the server sends: what is there before, and without, JavaScript. */
function html(node: ReactNode) {
  const element = document.createElement("div");
  element.innerHTML = renderToString(node);
  return element;
}

/** Each pain with the project that proves it, as docs/design/site.md pairs them. */
const PROOFS = [
  ["team", "Dermagenix"],
  ["vendor", "SenseVox"],
  ["handover", "Agritech Field Sales Platform"],
  ["whatsapp", "Miami Real Estate Assistant"],
  ["scattered", "Bula Digital"],
  ["slow", "GO v2 · Tax Platform"],
] as const;

/** The pains of "What I solve" as the page shows them: the pain, the proof's name and its link. */
const painsOf = (page: HTMLElement) =>
  [...page.querySelectorAll("#solve details")].map((details) => {
    const proof = details.querySelector("a");
    return [details.querySelector("summary")?.textContent, proof?.textContent, proof?.getAttribute("href")];
  });
const expectedPains = (locale: Locale, order: readonly (typeof PROOFS)[number][] = PROOFS) =>
  order.map(([key, name]) => [
    DICTS[locale].site.home.solve.items[key].pain,
    name,
    `/${locale}/projects/${seed.find((p) => p.name === name)?.slug}`,
  ]);

describe("the home, as the server sends it", () => {
  for (const locale of ["en", "pt-BR"] as const) {
    const t = DICTS[locale].site;

    it(`has the opening and the eight sections in order, in ${locale}`, () => {
      const page = html(<Home locale={locale} />);
      expect([...page.querySelectorAll("main > section[id]")].map((s) => s.id)).toEqual([...SECTIONS]);
      expect(page.querySelectorAll("h1")).toHaveLength(1);
      expect(page.querySelector("h1")?.textContent).toBe(t.opening.title);
      for (const section of SECTIONS) {
        const element = page.querySelector(`#${section}`)!;
        const name = page.querySelector(`#${element.getAttribute("aria-labelledby")}`)?.textContent;
        expect(name).toBe(t.sections[section]);
        expect(element.querySelector("[data-tag-slot]")).not.toBeNull();
        expect(element.querySelector("[data-projection-slot]")).not.toBeNull();
      }
    });

    it(`carries every text and the main links without JavaScript, in ${locale}`, () => {
      const page = html(<Home locale={locale} />);
      const text = page.textContent!;
      const hrefs = [...page.querySelectorAll("a")].map((a) => a.getAttribute("href"));
      for (const paragraph of t.home.about.paragraphs) expect(text).toContain(paragraph.split("{products}")[0]);
      for (const name of Object.values(t.home.about.destinations.names)) expect(text).toContain(name);
      for (const { pain, solution } of Object.values(t.home.solve.items)) {
        expect(text).toContain(pain);
        expect(text).toContain(solution);
      }
      for (const step of t.home.process.steps) for (const part of Object.values(step)) expect(text).toContain(part);
      for (const group of Object.values(t.home.tech.groups)) expect(text).toContain(group.name);
      for (const tool of Object.values(toolkit).flat()) expect(text).toContain(tool.name);
      expect(text).not.toMatch(/proficiency|\d+%\s*$/m);
      for (const entry of timeline.slice(0, 3)) {
        expect(text).toContain(entry.company);
        expect(hrefs).toContain(`/${locale}/career/${entry.slug}`);
      }
      expect(hrefs).toContain(`/${locale}/career`);
      for (const slug of successCaseSlugs) expect(hrefs).toContain(`/${locale}/projects/${slug}`);
      for (const slug of ["remote-harness", "maarkn-dev", "jobradar-ai", "cloudscraper-go", "cloudscraper-js"]) {
        expect(hrefs).toContain(`/${locale}/projects/${slug}`);
      }
      expect(hrefs).toEqual(expect.arrayContaining(["mailto:contact@maarkn.dev", "/cv/marco-filho.pdf", `/${locale}#contact`]));
    });
  }

  it("says the real situation of each case, in the case's own words", () => {
    const page = html(<Home locale="pt-BR" />);
    const doctorx = [...page.querySelectorAll("#cases li")].find((li) => li.textContent!.includes("DoctorX"))!;
    expect(doctorx.textContent).toContain("beta fechado");
  });

  it("shows only the cases there are, and a sentence when there is none", () => {
    const projects = repo("en");
    const two = casesOf(projects).slice(0, 2);
    const page = html(<Cases locale="en" dict={DICTS.en} cases={two} />);
    expect(page.querySelectorAll("#cases ol > li")).toHaveLength(2);
    const none = html(<Cases locale="en" dict={DICTS.en} cases={[]} />);
    expect(none.querySelector("#cases ol")).toBeNull();
    expect(none.textContent).toContain(en.site.home.cases.empty);
    expect(none.querySelector("#cases a[href='/en/projects']")).not.toBeNull();
  });

  it("has a sentence, not an empty list, without personal projects", () => {
    const page = html(<PersonalProjects locale="en" dict={DICTS.en} projects={[]} />);
    expect(page.querySelector("#projects article")).toBeNull();
    expect(page.textContent).toContain(en.site.home.projects.empty);
  });

  it("lets a pain open without JavaScript, one at a time, with the project that proves it", () => {
    const page = html(<Home locale="en" />);
    const pains = [...page.querySelectorAll<HTMLDetailsElement>("#solve details")];
    expect(pains).toHaveLength(6);
    expect(new Set(pains.map((d) => d.getAttribute("name")))).toEqual(new Set(["solve"]));
  });

  for (const locale of ["en", "pt-BR"] as const) {
    it(`gives each pain its own proof, in ${locale}`, () => {
      expect(painsOf(html(<Home locale={locale} />))).toEqual(expectedPains(locale));
    });
  }

  it("keeps each pain with its proof when the pains change places", () => {
    const solve = en.site.home.solve;
    const items = Object.fromEntries(Object.entries(solve.items).reverse());
    const dict = { ...en, site: { ...en.site, home: { ...en.site.home, solve: { ...solve, items } } } };
    const page = html(<Solve locale="en" dict={dict as unknown as Dictionary} projects={repo("en")} />);
    expect(painsOf(page)).toEqual(expectedPains("en", [...PROOFS].reverse()));
  });

  for (const locale of ["en", "pt-BR"] as const) {
    it(`leads to the 1-minute summary beside the contact and the CV, in ${locale}`, () => {
      const links = [...html(<Opening locale={locale} dict={DICTS[locale]} available />).querySelectorAll("section a")];
      expect(links.map((a) => a.getAttribute("href"))).toEqual([`/${locale}#contact`, `/${locale}/summary`, site.cvPath]);
      expect(links[1].textContent).toBe(DICTS[locale].site.opening.summary);
    });

    it(`says he is available only when he is, in ${locale}`, () => {
      const t = DICTS[locale].site.opening;
      for (const available of [true, false]) {
        const who = html(<Opening locale={locale} dict={DICTS[locale]} available={available} />).querySelector("section p")!;
        expect(who.textContent).toContain(site.name);
        expect(who.textContent!.includes(t.available)).toBe(available);
        expect(who.querySelector("[aria-hidden=true]") !== null).toBe(available);
      }
    });
  }

  it("shows the three newest experiences, and no more", () => {
    const start = (period: string) => {
      const [month, year] = period.split("—")[0]!.trim().split(" ");
      return Number(year) * 12 + new Date(`${month} 1, 2000`).getMonth();
    };
    const starts = timeline.map((entry) => start(entry.period));
    expect(starts).toEqual([...starts].sort((a, b) => b - a));
    expect(timeline.length).toBeGreaterThan(3);
    const page = html(<Experience locale="en" dict={DICTS.en} entries={timeline} />);
    const cards = [...page.querySelectorAll("#experience ol > li")];
    expect(cards.map((li) => li.querySelector("a")?.getAttribute("href"))).toEqual(
      timeline.slice(0, 3).map((entry) => `/en/career/${entry.slug}`),
    );
  });
});

describe("on the client", () => {
  let root: Root;
  let container: HTMLDivElement;
  const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
  const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  beforeEach(() => {
    const proto = HTMLDialogElement.prototype;
    proto.showModal = function () {
      this.open = true;
    };
    proto.close = function () {
      this.open = false;
    };
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("opens an experience in a window, with context, what was led, highlights and outcome", async () => {
    act(() => root.render(<Experience locale="en" dict={DICTS.en} entries={timeline} />));
    const card = $<HTMLAnchorElement>("a[href='/en/career/nectar-crm']");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    act(() => void card.dispatchEvent(click));
    expect(click.defaultPrevented).toBe(true);
    await act(async () => void (await import("./experience-window")));
    await settle();
    const dialog = $<HTMLDialogElement>("dialog");
    expect(dialog.open).toBe(true);
    const detail = en.career.details["nectar-crm"];
    for (const heading of Object.values(en.career.chrome)) expect(dialog.textContent).toContain(heading);
    expect(dialog.textContent).toContain(detail.context);
    expect(dialog.textContent).toContain(detail.achievements[0]);
    expect(dialog.textContent).toContain(detail.outcome);
    expect(dialog.querySelector("a[href='/en/career']")).not.toBeNull();

    // With a modifier the link is the browser's: a new tab, the page.
    let prevented: boolean | null = null;
    window.addEventListener(
      "click",
      (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault(); // jsdom would follow it
      },
      { once: true },
    );
    act(() => void card.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true })));
    // Next's link leaves a modified click alone too: nothing took it.
    expect(prevented).toBe(false);
  });

  it("says where a technology went, and that a practice is everyday use", () => {
    act(() => root.render(<Tech locale="en" dict={DICTS.en} projects={repo("en")} entries={timeline} />));
    const tab = (name: string) => $$("[role=tab]").find((b) => b.textContent === name)!;
    const tool = (name: string) => $$("[role=tabpanel][data-selected] button").find((b) => b.textContent!.startsWith(name))!;
    act(() => tab("Backend").click());
    act(() => tool("Go").click());
    expect(tool("Go").getAttribute("aria-pressed")).toBe("true");
    const detail = $("[aria-live=polite]");
    expect(detail.querySelector("h3")?.textContent).toBe("Go");
    expect([...detail.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/en/projects/remote-harness",
      "/en/projects/go-v2-fiscal-backend",
      "/en/projects/cloudscraper-go",
      "/en/career/imobitech",
    ]);
    act(() => tab("Practices").click());
    act(() => tool("SOLID").click());
    expect(detail.querySelectorAll("a, ul")).toHaveLength(0);
    expect(detail.textContent).toContain(en.site.home.tech.daily);
  });
});
