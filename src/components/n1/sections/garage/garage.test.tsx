// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import type { Locale } from "@/i18n/config";
import { APP_KEYS, PHONE_APPS, type AppKey } from "@/lib/n1/phone/apps";
import { PASS_LEAD, PASS_STEP } from "@/lib/n1/phone/motion";
import type { N1Words } from "../types";

/*
 * The garage (tasks 5.1 to 5.3, 5.9, 5.10, 14.1 and 14.2): what the server
 * writes, read without JavaScript, the link to every project, and the phone
 * on the client, opening each demo in its product's language, closing it
 * back to its icon, and saying only what the visitor opened.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/en",
  useSearchParams: () => new URLSearchParams(),
}));
// DoctorX is left unpublished: its item leads nowhere, and its panel to its site only.
vi.mock("@/lib/projects-repo", () => ({
  getAllProjects: vi.fn(async () => [{ slug: "remote-harness" }, { slug: "dermatology-ai-platform" }]),
}));

const { Projects } = await import("./projects");

const WORDS: Record<Locale, N1Words> = { en: en.site.n1 as N1Words, "pt-BR": ptBR.site.n1 as N1Words };
const section = async (lang: Locale) => Projects({ t: WORDS[lang], lang });

function parse(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content;
}

describe("the garage on the server", () => {
  it.each(["en", "pt-BR"] as const)("lists the three apps, leading to their pages without JavaScript (%s)", async (lang) => {
    const page = parse(renderToStaticMarkup(await section(lang)));
    const words = WORDS[lang].projects;
    expect(page.querySelector("section#projects h2")?.textContent).toBe(WORDS[lang].projects.title);
    const items = [...page.querySelectorAll("section#projects ul[aria-label] > li")];
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.querySelector("a")?.getAttribute("href") ?? null)).toEqual([
      `/${lang}/projects/remote-harness`,
      `/${lang}/projects/dermatology-ai-platform`,
      null,
    ]);
    APP_KEYS.forEach((key, i) => {
      expect(items[i].textContent).toContain(PHONE_APPS[key].name);
      expect(items[i].textContent).toContain(words.apps[key].type);
    });
    // What each app was, for whoever has no JavaScript: inside <noscript>.
    expect(page.querySelectorAll("section#projects noscript")).toHaveLength(3);
    // The pass's lines come with the script: the server's list has none.
    expect(page.querySelectorAll("section#projects [data-pass-line]")).toHaveLength(0);
  });

  it.each(["en", "pt-BR"] as const)("leads to every project under the list, above Talk+, in the career's words (%s)", async (lang) => {
    const page = parse(renderToStaticMarkup(await section(lang)));
    const all = [...page.querySelectorAll<HTMLAnchorElement>("section#projects a")].find(
      (link) => link.getAttribute("href") === `/${lang}/projects`,
    );
    expect(all?.textContent).toBe(WORDS[lang].career.allProjects.replace("{count}", "2"));
    expect(all?.textContent).toBe(lang === "en" ? "Show all projects (2)" : "Ver todos os projetos (2)");
    const talk = page.querySelector<HTMLAnchorElement>(`section#projects a[href="/${lang}#talk"]`)!;
    const list = page.querySelector("section#projects ul")!;
    expect(list.compareDocumentPosition(all!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(all!.compareDocumentPosition(talk) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("pins over a track of a short lead and one step per app, the same lengths as the pass's math", () => {
    const css = readFileSync(join(process.cwd(), "src/components/n1/sections/garage/garage.module.css"), "utf8");
    expect(css).toContain(`--lead: ${PASS_LEAD}svh;`);
    expect(css).toContain(`--step: ${PASS_STEP}svh;`);
    expect(css).toContain(`calc(var(--lead) + ${APP_KEYS.length} * var(--step))`);
  });

  it("writes the phone on its home screen, with no demo and no time", async () => {
    const page = parse(renderToStaticMarkup(await section("en")));
    const stage = page.querySelector("[data-phone-stage]")!;
    expect(stage.getAttribute("data-phone-stage")).toBe("home");
    expect(stage.hasAttribute("data-app")).toBe(false);
    // Talk+'s signal leaves from the phone's foot: the phone is marked, the row of its tools comes after it.
    expect(stage.firstElementChild?.hasAttribute("data-phone")).toBe(true);
    expect(stage.querySelectorAll("[data-phone]")).toHaveLength(1);
    expect(stage.querySelector("[data-demo-root]")).toBeNull();
    expect(stage.textContent).not.toMatch(/\d\d:\d\d/);
    expect(stage.querySelectorAll("button:not([disabled])")).toHaveLength(0);
  });

  it("starts the case panel with how to use the phone", async () => {
    const page = parse(renderToStaticMarkup(await section("pt-BR")));
    const aside = page.querySelector("aside")!;
    expect(aside.hasAttribute("data-start")).toBe(true);
    const shown = aside.querySelectorAll("[data-shown]");
    expect(shown).toHaveLength(1);
    expect(shown[0].textContent).toContain(WORDS["pt-BR"].projects.start.title);
  });

  it("holds every app's panel in the case from the server on, none of them shown, so changing the app moves nothing", async () => {
    const page = parse(renderToStaticMarkup(await section("en")));
    const panels = [...page.querySelectorAll("aside > [data-panel]")];
    expect(panels.map((panel) => panel.getAttribute("data-panel"))).toEqual(["start", ...APP_KEYS]);
    APP_KEYS.forEach((key, i) => {
      expect(panels[i + 1].hasAttribute("data-shown")).toBe(false);
      expect(panels[i + 1].querySelector("h3")?.textContent).toBe(PHONE_APPS[key].name);
    });
  });
});

describe("the garage on the client", () => {
  let root: Root;
  let container: HTMLDivElement;
  const html = document.documentElement;

  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", () => 0);
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("scrollTo", vi.fn());
    // No grow and no slide: the screen closes at once.
    html.setAttribute("data-motion", "reduce");
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    html.removeAttribute("data-motion");
    vi.unstubAllGlobals();
  });

  const stage = () => container.querySelector<HTMLElement>("[data-phone-stage]")!;
  const item = (key: AppKey) =>
    [...container.querySelectorAll<HTMLButtonElement>("ul > li button")].find((button) =>
      button.textContent?.includes(PHONE_APPS[key].name),
    )!;
  const icon = (key: AppKey) =>
    [...stage().querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === PHONE_APPS[key].name)!;

  async function open(key: AppKey) {
    await act(async () => item(key).click());
    await vi.waitFor(() => expect(container.querySelector("[data-demo-root] [lang]")).not.toBeNull());
  }

  it.each(APP_KEYS)("opens %s in its product's language, whatever the page's", async (key) => {
    await act(async () => root.render(await section("en")));
    const said = container.querySelector("[aria-live]")!;
    expect(said.textContent).toBe("");
    // With reduced motion the scroll drives nothing: the demos' scroll areas and the case are as after a choice.
    expect(stage().dataset.pass).toBe("rest");
    await open(key);
    // The visitor's own opening is said; one by the scroll never is (e2e, `garagem:pela rolagem`).
    expect(said.textContent).toBe(WORDS.en.projects.demo.replace("{name}", PHONE_APPS[key].name));
    expect(stage().dataset.phoneStage).toBe("app");
    expect(stage().dataset.app).toBe(key);
    expect(item(key).getAttribute("aria-pressed")).toBe("true");
    expect([...container.querySelectorAll("aside > [data-shown]")].map((panel) => panel.getAttribute("data-panel"))).toEqual([key]);
    expect(container.querySelector("[data-demo-root] [lang]")?.getAttribute("lang")).toBe(PHONE_APPS[key].lang);
    expect(PHONE_APPS.dermagenix.lang).toBe("pt-BR");
  });

  it("closes with Esc, gives the focus back to the icon, and starts the demo over", async () => {
    await act(async () => root.render(await section("pt-BR")));
    await open("remote-harness");
    const allow = [...container.querySelectorAll<HTMLButtonElement>("[data-demo-root] button")].find(
      (button) => button.textContent === "Allow",
    )!;
    act(() => allow.click());
    expect(container.querySelector("[data-result]")).not.toBeNull();

    const phone = stage().querySelector('[role="group"]')!;
    await act(async () => phone.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await vi.waitFor(() => expect(stage().dataset.phoneStage).toBe("home"));
    expect(stage().hasAttribute("data-app")).toBe(false);
    expect(document.activeElement).toBe(icon("remote-harness"));
    expect(container.querySelector("[aria-live]")?.textContent).toBe("");
    // Once the visitor chose, the list says which app is open, and none on the home screen.
    expect(item("remote-harness").getAttribute("aria-pressed")).toBe("false");

    await open("remote-harness");
    expect(container.querySelector("[data-result]")).toBeNull();
  });

  it("goes home by the home line", async () => {
    await act(async () => root.render(await section("en")));
    await open("doctorx");
    const line = stage().querySelector<HTMLButtonElement>("button[data-home-line]")!;
    expect(line.getAttribute("aria-hidden")).toBe("true");
    expect(line.tabIndex).toBe(-1);
    await act(async () => line.click());
    await vi.waitFor(() => expect(stage().dataset.phoneStage).toBe("home"));
  });
});
