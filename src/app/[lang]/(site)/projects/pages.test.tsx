import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The list and the detail of the projects, from `projects-repo` to the HTML
 * the server sends: what is there without JavaScript. Without a database the
 * seed; with one, its rows. What only the browser does (the highlights passing,
 * the gallery window, copying) is in `components/n1/pages/projects/projects.test.tsx`.
 */

const held = vi.hoisted(() => ({ configured: false, rows: [] as Record<string, unknown>[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  get dbConfigured() {
    return held.configured;
  },
  db: { project: { findMany: async () => held.rows } },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
  usePathname: () => "/en/projects",
  useParams: () => ({ lang: "en" }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// A document to query the HTML with. jsdom has no types of its own here; the
// pages render in Node, where `server-only` resolves.
const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: { document: Document } };
};
const parse = (html: string) => new JSDOM(html).window.document;

const { default: ListPage } = await import("./page");
const { default: DetailPage } = await import("./[slug]/page");
const { quickAnswers } = await import("@/components/n1/pages/projects/answers");
const { getAllProjects } = await import("@/lib/projects-repo");
const en = (await import("@/dictionaries/en.json")).default;
const ptBR = (await import("@/dictionaries/pt-BR.json")).default;

type Search = Record<string, string | string[] | undefined>;

async function list(lang: string, search: Search = {}) {
  const page = await ListPage({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(search) } as never);
  return parse(renderToStaticMarkup(page));
}

async function detail(lang: string, slug: string) {
  const page = await DetailPage({ params: Promise.resolve({ lang, slug }), searchParams: Promise.resolve({}) } as never);
  return parse(renderToStaticMarkup(page));
}

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const names = (doc: Document) => [...doc.querySelectorAll("ul[class*=grid] h2")].map(text);
const headings = (doc: Document) => [...doc.querySelectorAll("h2")].map(text);
const hrefs = (doc: Document) => [...doc.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));

function row(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    id: slug,
    slug,
    name: slug.toUpperCase(),
    year: "2026",
    category: "web",
    status: "live",
    featured: false,
    monogram: "XX",
    accentFrom: "#4f6ef7",
    accentTo: "#22d3ee",
    stackJson: JSON.stringify(["Go"]),
    sourceVisibility: "public",
    repoUrl: null,
    demoUrl: null,
    caseUrl: null,
    coverImage: null,
    tagline: "A tagline.",
    taglinePt: "Um resumo.",
    description: "What it is.",
    descriptionPt: "O que é.",
    role: "Sole developer: everything.",
    rolePt: "Único desenvolvedor: tudo.",
    featuresJson: JSON.stringify(["One thing"]),
    featuresPtJson: JSON.stringify(["Uma coisa"]),
    caseProblemEn: null,
    caseProblemPt: null,
    caseWorkEn: null,
    caseWorkPt: null,
    caseResultEn: null,
    caseResultPt: null,
    casePosition: null,
    images: [],
    createdAt: new Date(),
    ...overrides,
  };
}

beforeEach(() => {
  held.configured = false;
  held.rows = [];
});

describe("the list, on the server", () => {
  it("shows every project, the count by status and every category with projects", async () => {
    const doc = await list("en");
    expect(names(doc)).toHaveLength(19);
    expect(text(doc.querySelector("[role=status]"))).toBe("19 projects");
    expect(text(doc.querySelector("dl"))).toContain("Live3");
    const chips = [...doc.querySelectorAll("nav[aria-label=Categories] a")];
    expect(chips.map(text)).toEqual(["All19", "Personal5", "Web app5", "Mobile4", "AI · Chatbots5", "Backend · APIs5"]);
    expect(chips[0].getAttribute("aria-current")).toBe("page");
  });

  it("filters by the category in the address, and marks it", async () => {
    const doc = await list("en", { cat: "ai" });
    expect(names(doc)).toEqual(["Dermagenix", "Canal Cidadão", "Miami Real Estate Assistant", "JobRadar AI", "Valora Carbon"]);
    expect(text(doc.querySelector("nav[aria-label=Categories] a[aria-current]"))).toBe("AI · Chatbots5");
    expect(text(doc.querySelector("[role=status]"))).toBe("5 of 19 projects");
  });

  it("shows only Marco's own projects", async () => {
    expect(names(await list("pt-BR", { cat: "own" }))).toEqual([
      "Remote Harness",
      "maarkn.dev",
      "JobRadar AI",
      "cloudscraper-go",
      "cloudscraper.js",
    ]);
  });

  it("searches by technology and without accents, inside the filter", async () => {
    expect(names(await list("en", { q: "flutter" })).sort()).toEqual(["CollectPrime", "DoctorX", "Sevencred"]);
    expect(names(await list("pt-BR", { q: "CIDADAO" }))).toEqual(["Canal Cidadão"]);
    expect(names(await list("en", { cat: "mobile", q: "nestjs" }))).toEqual(["DoctorX", "CollectPrime"]);
  });

  it("keeps the search in the form and in every category", async () => {
    const doc = await list("en", { cat: "web", q: "react" });
    expect(doc.querySelector<HTMLInputElement>("form[role=search] input[name=q]")?.value).toBe("react");
    expect(doc.querySelector<HTMLInputElement>("form[role=search] input[name=cat]")?.value).toBe("web");
    expect(doc.querySelector("form[role=search]")?.getAttribute("method")).toBe("get");
    expect(hrefs(doc)).toContain("/en/projects?cat=mobile&q=react");
  });

  it("says when nothing matches, and offers to clear the filters", async () => {
    const doc = await list("en", { q: "kafka" });
    expect(names(doc)).toEqual([]);
    expect(text(doc.querySelector("[class*=empty] p"))).toBe("Nothing here matches “kafka”.");
    expect(text(doc.querySelector("[class*=empty] a"))).toBe("Clear filters");
    expect(doc.querySelector("[class*=empty] a")?.getAttribute("href")).toBe("/en/projects");

    const empty = await list("pt-BR", { cat: "client" });
    expect(text(empty.querySelector("[class*=empty] p"))).toBe("Nada nessa categoria ainda.");
    expect(text(empty.querySelector("nav[aria-label=Categorias] a[aria-current]"))).toBe("Trabalho de cliente0");
  });

  it("shows on each card what the project is made with, so a search by technology shows why it matched", async () => {
    for (const lang of ["en", "pt-BR"] as const) {
      const doc = await list(lang);
      for (const project of await getAllProjects(lang)) {
        const card = doc.querySelector(`ul[class*=grid] a[href="/${lang}/projects/${project.slug}"]`)?.closest("article");
        expect(project.stack.length).toBeGreaterThan(0);
        const stack = [...(card?.querySelectorAll("ul[class*=cardStack] > li") ?? [])];
        expect(stack.map(text)).toEqual(project.stack);
        /* Each technology with a logo has it, hidden from assistive technology. */
        for (const item of stack) {
          const logo = item.querySelector("svg");
          if (logo) expect(logo.getAttribute("aria-hidden")).toBe("true");
        }
        expect(stack.some((item) => item.querySelector("svg[data-tech-logo]"))).toBe(true);
      }
    }
    const found = [...(await list("pt-BR", { q: "flutter" })).querySelectorAll("ul[class*=grid] article")];
    expect(found).toHaveLength(3);
    for (const card of found) expect(text(card)).toContain("Flutter");
  });

  it("shows everything for a category it does not know", async () => {
    expect(names(await list("en", { cat: "design" }))).toHaveLength(19);
  });

  it("opens with the highlights, the first one shown with its link", async () => {
    const doc = await list("en");
    const region = doc.querySelector("section[aria-roledescription=carousel]")!;
    expect(region.getAttribute("aria-label")).toBe("Highlights");
    const slides = [...region.querySelectorAll("[aria-roledescription=highlight]")];
    expect(slides.map((slide) => text(slide.querySelector("h2")))).toEqual([
      "Dermagenix",
      "DoctorX",
      "SenseVox",
      "Remote Harness",
      "GO v2 · Tax Platform",
    ]);
    expect(slides.map((slide) => slide.hasAttribute("hidden"))).toEqual([false, true, true, true, true]);
    expect(slides[0].querySelector("a")?.getAttribute("href")).toBe("/en/projects/dermatology-ai-platform");
  });
});

describe("the detail, on the server", () => {
  it("has the path, the name, what it is, the role, what was delivered and the facts", async () => {
    const doc = await detail("en", "remote-harness");
    expect([...doc.querySelectorAll("h1")].map(text)).toEqual(["Remote Harness"]);
    expect([...doc.querySelectorAll("nav[aria-label=Path] li")].map(text)).toEqual(["Projects", "Mobile", "Remote Harness"]);
    expect(hrefs(doc)).toEqual(expect.arrayContaining(["/en/projects", "/en/projects?cat=mobile"]));
    expect(headings(doc)).toEqual(
      expect.arrayContaining(["What it is", "My role", "What I delivered", "Quick questions", "Fact sheet", "Links"]),
    );
    expect(text(doc.querySelector("[class*=meta]"))).toBe("Live2026MobileOpen source");
    expect(doc.querySelectorAll("[class*=delivered] li")).toHaveLength(4);
  });

  it("opens a live project in a new tab and links its open code", async () => {
    const doc = await detail("en", "remote-harness");
    const open = [...doc.querySelectorAll("a")].find((a) => text(a).startsWith("Open remoteharness.app"));
    expect(open?.getAttribute("href")).toBe("https://remoteharness.app");
    expect(open?.getAttribute("target")).toBe("_blank");
    expect(text(open)).toContain("(opens in a new tab)");
    expect(hrefs(doc)).toContain("https://github.com/maarkN/remote-harness");
    expect(text(doc.querySelector("dl[class*=questions]"))).toContain("Is it live?Yes, at remoteharness.app.");
  });

  it("says a private project is private, and never links its code", async () => {
    const doc = await detail("en", "dermatology-ai-platform");
    expect(text(doc.querySelector("[class*=meta]"))).toContain("Private code");
    expect(hrefs(doc).filter((href) => href?.includes("github.com/maarkN/"))).toEqual([]);
    expect(text(doc.body)).toContain("The source code is private");
    expect(hrefs(doc)).toContain("https://dermagenix.pro");
    expect(text(doc.body)).not.toContain("Request a demo");
  });

  it("asks for a demonstration when there is no site and no open code", async () => {
    const doc = await detail("pt-BR", "voip-platform");
    const demo = [...doc.querySelectorAll("a")].find((a) => text(a) === "Pedir uma demonstração");
    expect(demo?.getAttribute("href")).toBe("/pt-BR#contact");
    expect(text(doc.querySelector("aside"))).toContain("Sem links públicos");
    expect(text(doc.querySelector("dl[class*=questions]"))).toContain("Está no ar?Não. O projeto foi encerrado.");
    expect(text(doc.querySelector("dl[class*=questions]"))).toContain("NestJS, Asterisk, MongoDB, RabbitMQ e Python.");
  });

  it("without images shows its icon on the stand and no gallery", async () => {
    const doc = await detail("en", "go-v2-fiscal-backend");
    expect(doc.querySelector("header [data-showroom][aria-hidden=true]")).not.toBeNull();
    // Once, beside the name: not also small before it.
    expect(doc.querySelectorAll("header [class*=plate]")).toHaveLength(1);
    expect(headings(doc)).not.toContain("Gallery");
    expect(doc.querySelector("section[aria-labelledby=gallery]")).toBeNull();
    /* The only pictures are the icons of the projects around it. */
    expect([...doc.querySelectorAll("img")].filter((img) => !img.closest("picture"))).toHaveLength(0);
  });

  it("with images shows the screen and the gallery, in order, with captions and text alternatives", async () => {
    held.configured = true;
    held.rows = [
      row("shots", {
        images: [
          { path: "/uploads/a.webp", captionEn: "The board", captionPt: "O quadro" },
          { path: "/uploads/b.webp", captionEn: null, captionPt: "Só em português" },
          { path: "/uploads/c.webp", captionEn: null, captionPt: null },
        ],
      }),
      row("other"),
    ];
    const doc = await detail("en", "shots");
    expect(headings(doc)).toContain("Gallery");
    const gallery = doc.querySelector("section[aria-labelledby=gallery]")!;
    expect([...gallery.querySelectorAll("h3")].map(text)).toEqual(["The board", "Só em português", "Image 3"]);
    expect([...gallery.querySelectorAll("img")].map((img) => img.getAttribute("alt"))).toEqual([
      "SHOTS, image 1",
      "SHOTS, image 2",
      "SHOTS, image 3",
    ]);
    expect([...gallery.querySelectorAll("h3 a")].map((a) => a.getAttribute("href"))).toEqual([
      "/uploads/a.webp",
      "/uploads/b.webp",
      "/uploads/c.webp",
    ]);
    expect([...gallery.querySelectorAll("[lang]")].map((el) => el.getAttribute("lang"))).toEqual(["pt-BR"]);
    expect(doc.querySelector("figure[class*=screen] figcaption")?.textContent).toBe("The board");
    expect(doc.querySelector("[data-showroom]")).toBeNull();
    expect(doc.querySelectorAll("header [class*=plate]")).toHaveLength(1);
  });

  it("is in the language of the page, and marks what only exists in the other", async () => {
    held.configured = true;
    held.rows = [row("half", { description: null, role: null }), row("other")];
    const doc = await detail("en", "half");
    expect(doc.querySelector("section[aria-labelledby=what] p")?.getAttribute("lang")).toBe("pt-BR");
    expect(text(doc.querySelector("section[aria-labelledby=what] p"))).toBe("O que é.");
    expect(doc.querySelector("section[aria-labelledby=delivered] ul")?.hasAttribute("lang")).toBe(false);
    const role = [...doc.querySelectorAll("dl[class*=questions] dd")].find((dd) => dd.getAttribute("lang"));
    expect(text(role)).toBe("Único desenvolvedor");
  });

  it("offers similar projects and the next one", async () => {
    const doc = await detail("en", "remote-harness");
    const similar = doc.querySelector("section[aria-labelledby=similar]")!;
    expect([...similar.querySelectorAll("h3")].map(text)).toEqual(["Agritech Field Sales Platform", "CollectPrime", "DoctorX"]);
    expect(text(doc.querySelector("section[aria-labelledby=next] h3"))).toBe("GO v2 · Tax Platform");
  });

  it("answers 404 for an address that is no project", async () => {
    await expect(detail("en", "nope")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
    await expect(detail("xx", "remote-harness")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });
});

describe("the quick questions, for each situation", () => {
  const labels = (dict: typeof en) => ({
    questions: dict.site.n1.pages.project.questions,
    privateNote: dict.site.n1.pages.project.privateNote,
  });
  const answers = async (locale: "en" | "pt-BR", slug: string, change: Record<string, unknown> = {}) => {
    const project = { ...(await getAllProjects(locale)).find((p) => p.slug === slug)!, ...change };
    return Object.fromEntries(
      quickAnswers(project, locale, labels(locale === "en" ? en : (ptBR as typeof en))).map((a) => [a.question, a.answer]),
    );
  };

  it("say where a live project is, and when it has no address, only that it is live", async () => {
    expect((await answers("en", "remote-harness"))["Is it live?"]).toBe("Yes, at remoteharness.app.");
    expect((await answers("en", "remote-harness", { links: {} }))["Is it live?"]).toBe("Yes, it is live.");
  });

  it("never say a project that is not live is available", async () => {
    expect((await answers("en", "go-v2-fiscal-backend"))["Is it live?"]).toBe("Not to the public: it is used internally.");
    expect((await answers("en", "agritech-field-sales-platform"))["Is it live?"]).toBe(
      "It is under an NDA, so it cannot be shown in public.",
    );
    const wound = await answers("pt-BR", "cloudscraper-js");
    expect(wound["Está no ar?"]).toBe("Não. O projeto foi encerrado.");
  });

  it("say whether the code is open, from the visibility and the repository", async () => {
    expect((await answers("en", "jobradar-ai"))["Is the code open?"]).toBe("Yes, on github.com.");
    expect((await answers("en", "jobradar-ai", { links: {} }))["Is the code open?"]).toBe("It is not published.");
    expect((await answers("pt-BR", "drug-leaflet-platform"))["O código é aberto?"]).toBe(
      ptBR.site.n1.pages.project.privateNote,
    );
  });

  it("sum up the role and list the technologies in the language of the page", async () => {
    const pt = await answers("pt-BR", "medical-shift-marketplace");
    expect(pt["Qual foi a sua função?"]).toBe("Backend, painel interno, documentação e infraestrutura");
    expect(pt["Com o que foi feito?"]).toBe("NestJS, PostgreSQL + PostGIS, Flutter, React e Redis.");
    const none = await answers("en", "medical-shift-marketplace", { role: null, stack: [] });
    expect(Object.keys(none)).toEqual(["Is it live?", "Is the code open?"]);
  });
});
