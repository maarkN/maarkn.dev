// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, type ReactElement } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Talk+ from the server's HTML to the page that answers (group 6): every
 * route is in the HTML and opens without JavaScript; hydrating it moves
 * nothing and warns of nothing; then the filters, one route open at a time,
 * "Executar exemplo" (the mock response, no request) and "Copiar JSON",
 * allowed or refused. The scroll scenes are src/lib/n1/talk.test.ts.
 */

/** The project page Talk+ leads to: published (the seed has it), or not. */
const published = vi.hoisted(() => ({ slugs: new Set(["voip-platform"]) }));
vi.mock("@/lib/projects-repo", () => ({
  getProjectBySlug: async (slug: string) => (published.slugs.has(slug) ? { slug } : null),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/pt-BR",
  useParams: () => ({ lang: "pt-BR" }),
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The browser's observers that jsdom lacks: present, and silent. */
class Quiet {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
vi.stubGlobal("ResizeObserver", Quiet);
vi.stubGlobal("IntersectionObserver", Quiet);
const fetchSpy = vi.fn(async () => {
  throw new Error("Talk+ never asks the network");
});
vi.stubGlobal("fetch", fetchSpy);

const errors: unknown[][] = [];
const consoleError = vi.spyOn(console, "error").mockImplementation((...args) => void errors.push(args));
afterAll(() => consoleError.mockRestore());

const { Talk } = await import("./talk");
const { NoticeOutlet } = await import("@/components/n1/kit/notice");
const { readTalkGroups, printJson } = await import("@/lib/n1/talk");
const en = (await import("@/dictionaries/en.json")).default;
const ptBR = (await import("@/dictionaries/pt-BR.json")).default;

const WORDS = { en: en.site.n1, "pt-BR": ptBR.site.n1 as typeof en.site.n1 };
type Lang = keyof typeof WORDS;
const ROUTES = readTalkGroups(WORDS.en.talk.doc.groups).flatMap((group) => group.routes);
const CSS = readFileSync(join(process.cwd(), "src/components/n1/sections/talk/talk.module.css"), "utf8");

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

async function element(lang: Lang): Promise<ReactElement> {
  return (
    <>
      {await Talk({ t: WORDS[lang], lang })}
      <NoticeOutlet />
    </>
  );
}

/** The server's HTML, in a document of its own: what a reader without JavaScript gets. */
async function serverHtml(lang: Lang) {
  const container = document.createElement("div");
  container.innerHTML = renderToString(await element(lang));
  return container;
}

let container: HTMLDivElement;
let root: Root | null = null;

/** The server's HTML, hydrated: what the page becomes. */
async function hydrate(lang: Lang) {
  container = document.createElement("div");
  document.body.append(container);
  const tree = await element(lang);
  container.innerHTML = renderToString(tree);
  const recoverable: unknown[] = [];
  await act(async () => {
    root = hydrateRoot(container, tree, { onRecoverableError: (error) => void recoverable.push(error) });
  });
  return recoverable;
}

const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = <T extends Element = HTMLElement>(selector: string) => [...container.querySelectorAll<T>(selector)];
const chip = (label: string) => $$("[data-talk-doc] [role=group] button").find((b) => text(b) === label)!;
const route = (path: string) => $$<HTMLDetailsElement>("details").find((d) => text(d.querySelector("code")) === path)!;
const shownGroups = () =>
  $$("[data-talk-doc] h3")
    .filter((h3) => !h3.parentElement!.hasAttribute("data-off"))
    .map(text);
const openPaths = () => $$<HTMLDetailsElement>("details[open]").map((d) => text(d.querySelector("code")));

async function click(el: Element) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

/** Opens or closes a route as the browser does: the attribute, then a `toggle` event. */
async function toggle(details: HTMLDetailsElement, open: boolean) {
  await act(async () => {
    details.open = open;
    details.dispatchEvent(new Event("toggle"));
  });
}

beforeEach(() => {
  errors.length = 0;
  fetchSpy.mockClear();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container?.remove();
});

describe("Talk+ in the server's HTML", () => {
  it.each(["pt-BR", "en"] as const)("is one section with its title, the case and the sourced saving (%s)", async (lang) => {
    const html = await serverHtml(lang);
    const words = WORDS[lang].talk;
    const section = html.querySelector("section#talk")!;
    expect(section.getAttribute("aria-labelledby")).toBe("talk-title");
    expect(html.querySelectorAll("h2")).toHaveLength(1);
    expect(text(html.querySelector("h2#talk-title"))).toBe("Talk+");
    expect(text(html.querySelector("h2 em"))).toBe("+");
    expect(text(section)).toContain(words.kicker);
    expect(text(section)).toContain(`${words.saving.value} ${words.saving.label}`);
    expect(text(section)).toContain(words.pilot);
    expect(text(section)).toContain(words.doc.notice);
    const product = [...html.querySelectorAll("a")].find((a) => text(a).startsWith(words.product.label))!;
    expect(product.getAttribute("href")).toBe("https://nectarcrm.com.br/produto/telefonia-voip-no-crm");
    expect(product.getAttribute("target")).toBe("_blank");
    expect(product.getAttribute("rel")).toContain("noopener");
    expect(text(product)).toContain(words.newTab);
    const project = [...html.querySelectorAll("a")].find((a) => text(a) === words.project)!;
    expect(project.getAttribute("href")).toBe(`/${lang}/projects/voip-platform`);
  });

  it("leads to the project page only while the project is published", async () => {
    published.slugs.clear();
    const html = await serverHtml("pt-BR");
    published.slugs.add("voip-platform");
    expect([...html.querySelectorAll("a")].map(text)).not.toContain(WORDS["pt-BR"].talk.project);
    const { projects } = await import("@/lib/projects");
    expect(projects.some((project) => project.slug === "voip-platform")).toBe(true);
  });

  it.each(["pt-BR", "en"] as const)("has every route of the five groups, each opening with its explanation and request (%s)", async (lang) => {
    const html = await serverHtml(lang);
    const routes = readTalkGroups(WORDS[lang].talk.doc.groups).flatMap((group) => group.routes);
    const details = [...html.querySelectorAll("details")];
    expect(details).toHaveLength(routes.length);
    expect([...html.querySelectorAll("[data-talk-doc] h3")].map(text)).toEqual(
      readTalkGroups(WORDS[lang].talk.doc.groups).map((group) => group.label),
    );
    routes.forEach((route, i) => {
      const row = details[i]!;
      expect(row.getAttribute("name")).toBe("talk-route");
      expect(text(row.querySelector("summary"))).toBe(
        `${route.method.toUpperCase()} ${route.path} ${route.title}`,
      );
      const body = text(row.querySelector("summary + *"));
      expect(body).toContain(route.text);
      expect(body).toContain(route.detail);
      for (const param of route.params) expect(body).toContain(param.example);
      const pre = row.querySelector("pre");
      if (route.request === undefined) expect(pre).toBeNull();
      else expect(JSON.parse(pre!.textContent!)).toEqual(route.request);
      // The mock response comes only with "Executar exemplo".
      expect(row.querySelector("[data-response]")).toBeNull();
    });
    expect(details.map((d) => d.hasAttribute("open"))).toEqual(routes.map((_, i) => i === 0));
  });

  it("is laid out as the page that answers: the first group, while the filters and the run button keep their place unseen", async () => {
    const html = await serverHtml("pt-BR");
    const doc = html.querySelector("[data-talk-doc]")!;
    expect(doc.hasAttribute("data-ready")).toBe(false);
    // The groups the first filter hides are hidden from the server on, so an anchor below Talk+ is aimed right.
    expect(html.querySelectorAll("[data-off]")).toHaveLength(4);
    expect(html.querySelector("[data-talk-doc] [data-all]")).toBeNull();
    expect(CSS).toMatch(/\n\.group\[data-off\] \{\n  display: none;/);
    expect(CSS).toMatch(/\n\.groups:not\(\[data-all\]\) \.groupTitle \{\n  position: absolute;/);
    expect(CSS).not.toMatch(/\[data-ready\][^{]*(\.group|\.groupTitle)/);
    // Hydrating changes only the visibility of what was kept in its place.
    expect(CSS).toMatch(/\.doc:not\(\[data-ready\]\) \[data-js\] \{\n  visibility: hidden;\n\}/);
    expect(html.querySelectorAll("[data-js]")).toHaveLength(1 + ROUTES.length);
    expect(html.querySelector("[data-js] [role=group]")!.getAttribute("aria-label")).toBe(WORDS["pt-BR"].talk.doc.filters);
  });

  it("shows every group under its title without JavaScript and on paper, with no room kept for the controls", () => {
    const start = CSS.indexOf("@media (scripting: none), print {");
    expect(start).toBeGreaterThan(-1);
    const block = CSS.slice(start, CSS.indexOf("\n}\n", start));
    expect(block).toMatch(/\.group\[data-off\] \{\n    display: grid;/);
    expect(block).toMatch(/\.groups:not\(\[data-all\]\) \.groupTitle \{\n    position: static;/);
    expect(block).toMatch(/\.doc \[data-js\],\n  \.tryRow \{\n    display: none;/);
  });
});

describe("Talk+ on the page", () => {
  it("hydrates without a warning, then chooses the first group", async () => {
    const recoverable = await hydrate("pt-BR");
    expect(recoverable).toEqual([]);
    expect(errors).toEqual([]);
    expect($("[data-talk-doc]").hasAttribute("data-ready")).toBe(true);
    expect(chip("Ramais").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Todas").getAttribute("aria-pressed")).toBe("false");
    expect(shownGroups()).toEqual(["Ramais"]);
    expect(openPaths()).toEqual(["/v1/extensions"]);
  });

  it("filters by group with aria-pressed, opening the group's first route; All shows them all", async () => {
    await hydrate("pt-BR");
    await click(chip("IA"));
    expect(chip("IA").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Ramais").getAttribute("aria-pressed")).toBe("false");
    expect(shownGroups()).toEqual(["IA"]);
    expect(openPaths()).toEqual(["/v1/calls/{id}/transcription"]);
    expect($("[data-talk-doc] [data-changed]")).not.toBeNull();

    await click(chip("Todas"));
    expect(shownGroups()).toEqual(["Ramais", "Chamadas", "IA", "Cobrança", "Plataforma"]);
    expect(openPaths()).toEqual(["/v1/extensions"]);
  });

  it("keeps one route open at a time", async () => {
    await hydrate("pt-BR");
    await toggle(route("/v1/numbers"), true);
    expect(openPaths()).toEqual(["/v1/numbers"]);
    await toggle(route("/v1/numbers"), false);
    expect(openPaths()).toEqual([]);
    await toggle(route("/v1/ivr"), true);
    expect(openPaths()).toEqual(["/v1/ivr"]);
  });

  it("runs the example as a mock response, with no request, and clears it", async () => {
    await hydrate("pt-BR");
    await click(chip("Cobrança"));
    const row = route("/v1/balance/recharge");
    await toggle(row, true);
    const run = () => [...row.querySelectorAll("button")].find((b) => /Executar exemplo|Limpar resultado/.test(text(b)))!;
    expect(text(run())).toBe("Executar exemplo");
    await click(run());
    const response = row.querySelector("[data-response]")!;
    expect(text(response.querySelector("p"))).toBe("201 Created · Resposta simulada");
    const expected = ROUTES.find((r) => r.id === "add-credit")!.response.body;
    expect(JSON.parse(response.querySelector("pre")!.textContent!)).toEqual(expected);
    expect(text(run())).toBe("Limpar resultado");
    expect(text($("[data-talk-doc] > [role=status]"))).toBe("201 Created · Resposta simulada");
    expect(fetchSpy).not.toHaveBeenCalled();

    await click(run());
    expect(row.querySelector("[data-response]")).toBeNull();
    expect(text(run())).toBe("Executar exemplo");

    // A new filter starts clean.
    await click(run());
    await click(chip("Plataforma"));
    expect($$("[data-response]")).toHaveLength(0);
  });

  it("says the WebSocket's frames and the status of each method in the page's language", async () => {
    await hydrate("en");
    await click(chip("Calls"));
    const row = route("/v1/events");
    await toggle(row, true);
    await click([...row.querySelectorAll("button")].find((b) => text(b) === "Run example")!);
    expect(text(row.querySelector("[data-response] p"))).toBe("101 Switching Protocols · Mock response");
    expect(text(row.querySelector("[data-response] button[aria-label]")!.parentElement)).toContain("Mock response");
    expect(row.querySelector("[data-response] button")!.getAttribute("aria-label")).toBe("Copy JSON");
  });

  it("copies the JSON and says so; refused, leaves it selected and says how to copy it", async () => {
    await hydrate("pt-BR");
    const row = route("/v1/extensions");
    await click([...row.querySelectorAll("button")].find((b) => text(b) === "Executar exemplo")!);
    const copy = row.querySelector<HTMLButtonElement>("[data-response] button[aria-label='Copiar JSON']")!;
    const json = printJson(ROUTES[0]!.response.body);
    const outlet = () => text(container.querySelector(":scope > [role=status]"));

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await click(copy);
    expect(writeText).toHaveBeenCalledWith(json);
    expect(outlet()).toBe("JSON copiado.");

    writeText.mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    document.execCommand = vi.fn(() => false);
    await click(copy);
    expect(document.execCommand).toHaveBeenCalledWith("copy");
    expect(outlet()).toBe(WORDS["pt-BR"].talk.doc.copyBlocked);
    expect(String(window.getSelection())).toBe(json);
  });
});
