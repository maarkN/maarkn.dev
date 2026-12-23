import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";

/**
 * The career, the summary, the notes and the links, from their sources to the
 * HTML the server sends: what is there without JavaScript. No database (the
 * seed), and a Ghost that does not answer (the notes kept in the repository).
 * What only the browser does (the window, copying) is in `components/n1/pages`.
 */

vi.hoisted(() => {
  process.env.GHOST_URL = "https://ghost.invalid";
  process.env.GHOST_CONTENT_API_KEY = "content-key";
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ dbConfigured: false, db: {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  usePathname: () => "/en/career",
  useParams: () => ({ lang: "en" }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const fetchMock = vi.fn(async () => {
  throw new Error("connect ECONNREFUSED");
});
vi.stubGlobal("fetch", fetchMock);
const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
afterAll(() => quiet.mockRestore());

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};
const parse = (html: string) => new JSDOM(html).window.document;

const { default: CareerPage } = await import("./career/page");
const { default: ExperiencePage } = await import("./career/[slug]/page");
const { default: SummaryPage } = await import("./summary/page");
const { default: NotesPage } = await import("./blog/page");
const { default: NotePage } = await import("./blog/[slug]/page");
const { default: LinksPage } = await import("./links/page");
const { timeline } = await import("@/lib/timeline");
const { fill } = await import("@/lib/admin/text");
const en = (await import("@/dictionaries/en.json")).default;
const ptBR = (await import("@/dictionaries/pt-BR.json")).default;

type Page = (props: never) => Promise<React.ReactElement>;
async function render(page: Page, params: Record<string, string>) {
  const element = await page({ params: Promise.resolve(params), searchParams: Promise.resolve({}) } as never);
  return parse(renderToStaticMarkup(element));
}

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const all = (doc: Document, selector: string) => [...doc.querySelectorAll(selector)];

describe("the career", () => {
  it("lists every experience, newest first, each anchored by its slug", async () => {
    const doc = await render(CareerPage as Page, { lang: "en" });
    expect(all(doc, "h1").map(text)).toEqual([en.site.n1.pages.career.title]);
    expect(all(doc, "ol[class*=list] > li").map((li) => li.id)).toEqual(timeline.map((entry) => entry.slug));
    const nectar = doc.getElementById("nectar-crm");
    expect(text(nectar?.querySelector("h3"))).toBe("Nectar CRM");
    expect(nectar?.querySelector("a")?.getAttribute("href")).toBe("/en/career/nectar-crm");
  });

  it("names each technology of an experience once, with its logo where it has one", async () => {
    const doc = await render(CareerPage as Page, { lang: "en" });
    const stack = [...doc.getElementById("nectar-crm")!.querySelectorAll("ul[class*=stack] > li")];
    expect(stack.map(text)).toEqual(["NestJS", "Asterisk", "MongoDB", "RabbitMQ", "OpenAI Whisper"]);
    expect(stack.map((li) => li.querySelector("svg[aria-hidden=true]")?.getAttribute("data-tech-logo") ?? null)).toEqual([
      "nestjs",
      null,
      "mongodb",
      "rabbitmq",
      "openai",
    ]);
  });

  it("draws a bar per experience, named by company, role and period, without depending on the drawing", async () => {
    const doc = await render(CareerPage as Page, { lang: "pt-BR" });
    const timelineList = doc.querySelector("[data-timeline] ol[aria-label]");
    expect(timelineList?.getAttribute("aria-label")).toMatch(/^Linha do tempo, de 2020 a \d{4}$/);
    const bars = all(doc, "[data-timeline] ol[aria-label] a");
    expect(bars).toHaveLength(timeline.length);
    const nectar = bars.find((a) => a.getAttribute("href") === "/pt-BR/career/nectar-crm");
    // Its name is its label: one string, no space the hidden text would add before the comma.
    expect(nectar?.getAttribute("aria-label")).toBe("Nectar CRM, Desenvolvedor Sênior (Nível 2), jan 2024 – nov 2024");
    expect(text(nectar)).toBe("Nectar CRM");
    // The years are seen, not read.
    expect(doc.querySelector("[data-timeline] ol[aria-hidden=true]")).not.toBeNull();
  });

  it("puts two experiences at once on different lines", async () => {
    const doc = await render(CareerPage as Page, { lang: "en" });
    const lane = (slug: string) =>
      (doc.querySelector(`[data-timeline] li[data-experience="${slug}"]`) as HTMLElement | null)?.getAttribute("style");
    expect(lane("collectprime")).toMatch(/--lane:\s*1/);
    expect(lane("sevencred")).toMatch(/--lane:\s*2/);
  });

  it("gives every experience its own page, with the same content as its window and the way back", async () => {
    const doc = await render(ExperiencePage as Page, { lang: "en", slug: "nectar-crm" });
    expect(all(doc, "h1").map(text)).toEqual(["Nectar CRM"]);
    const detail = en.career.details["nectar-crm"];
    const body = text(doc.querySelector("article"));
    for (const line of [detail.tagline, detail.context, detail.outcome, ...detail.achievements, ...detail.responsibilities]) {
      expect(body).toContain(line);
    }
    for (const heading of Object.values(en.site.n1.pages.career.detail)) expect(all(doc, "h2").map(text)).toContain(heading);
    expect(all(doc, "article ul[class*=stack] > li").map(text)).toEqual(timeline.find((entry) => entry.slug === "nectar-crm")!.tech);
    expect(doc.querySelectorAll("article ul[class*=stack] svg[aria-hidden=true][data-tech-logo]")).toHaveLength(4);
    expect(doc.querySelector("nav a[href='/en/career']")).not.toBeNull();
    const pager = `nav[aria-label="${en.site.n1.pages.career.pager}"] a`;
    expect(all(doc, pager).map((a) => a.getAttribute("href"))).toEqual([
      "/en/career/self-employed-freelance",
      "/en/career/sevencred",
    ]);
  });

  it("answers 404 for an address that is no experience", async () => {
    await expect(render(ExperiencePage as Page, { lang: "en", slug: "nowhere" })).rejects.toThrow("404");
  });
});

describe("the 1-minute summary", () => {
  it("has the facts, five deliveries, the latest roles, the cases and the contacts, with the CV at hand", async () => {
    const doc = await render(SummaryPage as Page, { lang: "pt-BR" });
    const t = ptBR.site.n1.pages.summary;
    expect(all(doc, "h1").map(text)).toEqual([`${t.title}: Marco Filho.`]);
    expect(all(doc, "dl > div dt").map(text)).toEqual(Object.values(t.labels));
    expect(text(doc.querySelector("[data-fact=seeking] dd"))).toBe(t.values.seeking);
    const stack = all(doc, "[data-fact=stack] dd li");
    expect(stack.map(text)).toEqual(t.values.stack);
    expect(stack.every((li) => li.querySelector("svg[aria-hidden=true][data-tech-logo]"))).toBe(true);
    expect(all(doc, "section[aria-labelledby=summary-deliveries] li").map(text)).toEqual(t.deliveries.items);
    expect(all(doc, "section[aria-labelledby=summary-experiences] li a").map((a) => a.getAttribute("href"))).toEqual(
      timeline.slice(0, 3).map((entry) => `/pt-BR/career/${entry.slug}`),
    );
    expect(all(doc, "section[aria-labelledby=summary-cases] li")).toHaveLength(3);
    expect(doc.querySelector("header a[href='/cv/marco-filho.pdf']")).not.toBeNull();
    expect(doc.querySelector("header a[href='mailto:contact@maarkn.dev']")).not.toBeNull();
    expect(text(doc.querySelector("header button"))).toBe(t.actions.copy);
  });
});

describe("the notes", () => {
  it("show the notes kept in the repository when Ghost does not answer, with no technical error", async () => {
    const doc = await render(NotesPage as Page, { lang: "en" });
    expect(fetchMock).toHaveBeenCalled();
    const titles = all(doc, "ol > li h2").map(text);
    expect(titles.length).toBeGreaterThan(0);
    expect(text(doc.querySelector("main, body"))).not.toMatch(/ECONNREFUSED|error/i);
    const dates = all(doc, "ol > li time").map((time) => time.getAttribute("datetime") ?? "");
    expect(dates).toEqual([...dates].sort().reverse());
    for (const item of all(doc, "ol > li")) {
      const minutes = item.querySelector("ul li:nth-child(2)");
      expect(text(minutes)).toMatch(new RegExp(`^${fill(en.site.n1.pages.notes.minutes, { count: "\\d+" })}$`));
    }
  });

  it("mark a note written in another language, and say so on the list", async () => {
    const doc = await render(NotesPage as Page, { lang: "pt-BR" });
    for (const item of all(doc, "ol > li")) {
      expect(item.querySelector("h2")?.getAttribute("lang")).toBe("en");
      expect(text(item.querySelector("ul"))).toContain(ptBR.site.n1.pages.notes.language.en);
    }
    const note = await render(NotePage as Page, { lang: "pt-BR", slug: "voip-from-scratch" });
    expect(note.querySelector("h1")?.getAttribute("lang")).toBe("en");
    expect(note.querySelector("[class*=prose]")?.getAttribute("lang")).toBe("en");
    expect(note.querySelector("nav a[href='/pt-BR/blog']")).not.toBeNull();
  });

  it("do not mark a note written in the language of the page", async () => {
    const doc = await render(NotesPage as Page, { lang: "en" });
    expect(all(doc, "ol > li [lang]")).toEqual([]);
    expect(text(doc.querySelector("ol"))).not.toContain(en.site.n1.pages.notes.language.en);
  });

  it("make a block of code reachable by the keyboard", async () => {
    const note = await render(NotePage as Page, { lang: "en", slug: "shipping-with-three-themes" });
    expect(note.querySelector("[class*=prose] pre")?.getAttribute("tabindex")).toBe("0");
  });

  it("answer 404 for an address that is no note", async () => {
    await expect(render(NotePage as Page, { lang: "en", slug: "no-such-note" })).rejects.toThrow("404");
  });
});

describe("the links", () => {
  it("show every channel and the availability, without a photograph", async () => {
    const doc = await render(LinksPage as Page, { lang: "en" });
    const hrefs = all(doc, "main ul a").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "mailto:contact@maarkn.dev",
      "https://linkedin.com/in/maarkn",
      "https://github.com/maarkn",
      "https://wa.me/5562981736748",
      "/cv/marco-filho.pdf",
      "https://instagram.com/maarkn",
    ]);
    expect(text(doc.querySelector("main"))).toContain(en.site.n1.pages.links.available);
    expect(doc.querySelector("main img")).toBeNull();
  });
});
