// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoticeOutlet } from "@/components/n1/kit/notice";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { SCROLLED_ATTR } from "@/lib/n1/motion/masthead";
import { MOTION_ATTR, MOTION_KEY, N1_BAR } from "@/lib/n1/motion-preference";
import { CLI_PAGE } from "@/lib/site-theme";
import { useN1Bar } from "./bar";
import { NAV_SECTIONS } from "@/lib/site/pages";
import { Footer } from "./footer";
import { n1Labels } from "./labels";
import { loadPart, setPartLabels } from "./load-part";
import { Masthead } from "./masthead";
import { RadioTrigger } from "./radio-trigger";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pathname = "/en";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

const LABELS = { en: n1Labels(en.site), "pt-BR": n1Labels(ptBR.site as typeof en.site) };
const html = document.documentElement;

/** A requestAnimationFrame that runs only when the test says so. */
let frames: FrameRequestCallback[];
const flush = () =>
  act(() => {
    const due = frames;
    frames = [];
    due.forEach((callback) => callback(performance.now()));
  });

/** Where the page is scrolled to, for the scheduler (`window.scrollY`). */
const scrollTo = (y: number) => {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  window.dispatchEvent(new Event("scroll"));
  flush();
};

/** The home's sections, at these tops of the document (px), 900 px tall each. */
function sections(tops: Record<string, number>) {
  const made = Object.entries(tops).map(([id, top]) => {
    const section = document.createElement("section");
    section.id = id;
    section.getBoundingClientRect = () => ({ top: top - window.scrollY, height: 900 }) as DOMRect;
    document.body.append(section);
    return section;
  });
  return () => made.forEach((section) => section.remove());
}

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const render = (node: ReactNode) => act(() => root.render(node));
const masthead = (locale: "en" | "pt-BR" = "en") => render(<Masthead locale={locale} labels={LABELS[locale]} />);
const itemOf = (section: (typeof NAV_SECTIONS)[number], locale: "en" | "pt-BR" = "en") =>
  $$("nav a").find((link) => link.textContent === LABELS[locale].sections[section])!;

let wide: { matches: boolean; listeners: Set<() => void> };

beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  wide = { matches: false, listeners: new Set() };
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return wide.matches;
    },
    addEventListener: (_: string, listener: () => void) => wide.listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => wide.listeners.delete(listener),
  }));
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  pathname = "/en";
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  html.removeAttribute(MOTION_ATTR);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("top", () => {
  it("has the mark, the Resumo, the sections, then search, sound, language, Contato and the menu", () => {
    masthead("pt-BR");
    const names = $$("header a[href], header button")
      .filter((element) => !element.closest("[class*=menuMore]"))
      .map((element) => element.getAttribute("aria-label") ?? element.textContent!.trim());
    expect(names).toEqual([
      "maarkn.dev, início",
      "Resumo",
      "Engenharia",
      "Projetos",
      "Como trabalho",
      "Trajetória",
      "Sobre mim",
      "Buscar",
      "Som off",
      "EN, English",
      "Contato",
      "Menu",
    ]);
    expect($("header button[aria-keyshortcuts]").getAttribute("aria-keyshortcuts")).toBe("Meta+K Control+K");
  });

  it("marks the section being read on the home, and none once the contact reaches the line", () => {
    const remove = sections({ engineering: 900, projects: 2700, talk: 3500, method: 3900, career: 6300, about: 6700, contact: 7500 });
    masthead();
    flush();
    const current = () => $$("nav a[aria-current]").map((link) => [link.textContent, link.getAttribute("aria-current")]);
    expect(current()).toEqual([]);

    scrollTo(2700 - 300); // the projects' top is 300 px down the screen, above the line (768 × 0.46)
    expect(current()).toEqual([["Projects", "location"]]);
    scrollTo(3500 - 100); // the talk has no item: the projects stay current
    expect(current()).toEqual([["Projects", "location"]]);
    scrollTo(7500 - 300);
    expect(current()).toEqual([]);
    remove();
  });

  it("turns solid past 48 px and draws how much of the page was read", () => {
    Object.defineProperty(html, "scrollHeight", { value: 768 * 3, configurable: true });
    masthead();
    flush();
    const header = $("header");
    expect(header.hasAttribute("data-scrolled")).toBe(false);
    scrollTo(48);
    expect(html.hasAttribute("data-n1-scrolled")).toBe(false);
    scrollTo(49);
    expect(header.hasAttribute("data-scrolled")).toBe(true);
    expect(html.hasAttribute("data-n1-scrolled")).toBe(true);
    scrollTo(768);
    expect(header.style.getPropertyValue("--read")).toBe("0.5000");
    act(() => root.unmount());
    expect(html.hasAttribute("data-n1-scrolled")).toBe(false);
    root = createRoot(container);
  });

  it("in the projects or the career, their item is the page, and it leads to the page", () => {
    pathname = "/en/projects";
    masthead();
    expect(itemOf("projects").getAttribute("aria-current")).toBe("page");
    expect(itemOf("projects").getAttribute("href")).toBe("/en/projects");
    expect(itemOf("engineering").getAttribute("href")).toBe("/en#engineering");

    pathname = "/en/career/imobitech";
    masthead();
    expect(itemOf("career").getAttribute("aria-current")).toBe("true");
    expect(itemOf("projects").hasAttribute("aria-current")).toBe(false);
  });

  it("opens the phone menu, and closes it on Esc (focus back on its button), outside, on a choice and when it grows", () => {
    masthead();
    const button = $<HTMLButtonElement>("button[aria-controls]");
    const nav = $("nav");
    expect(button.getAttribute("aria-controls")).toBe(nav.id);
    const open = () => {
      act(() => button.click());
      expect(button.getAttribute("aria-expanded")).toBe("true");
      expect(html.hasAttribute("data-n1-menu")).toBe(true);
    };
    const closed = () => {
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(html.hasAttribute("data-n1-menu")).toBe(false);
    };

    open();
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    closed();
    expect(document.activeElement).toBe(button);

    open();
    act(() => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })));
    closed();

    open();
    act(() => nav.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const link = itemOf("method");
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
    act(() => link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    closed();

    open();
    wide.matches = true;
    act(() => wide.listeners.forEach((listener) => listener()));
    closed();
  });

  it("takes the focus into the phone menu, whose items come before its button, and closes when the focus leaves the top", () => {
    masthead("pt-BR");
    const button = $<HTMLButtonElement>("button[aria-controls]");
    const page = document.createElement("a");
    page.href = "#behind";
    document.body.append(page);

    act(() => button.focus());
    act(() => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    // The first item of the menu, the Resumo, has the focus: Tab walks the menu, then the controls.
    expect(document.activeElement?.textContent).toBe("Resumo");
    expect($("nav").contains(document.activeElement)).toBe(true);

    // Within the top (the mark, the controls, the button) it stays open.
    act(() => $<HTMLAnchorElement>("header a[aria-label]").focus());
    act(() => button.focus());
    expect(button.getAttribute("aria-expanded")).toBe("true");

    // Out of the top, to the page the menu covers: it closes.
    act(() => page.focus());
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(html.hasAttribute("data-n1-menu")).toBe(false);
    expect(document.activeElement).toBe(page);
    page.remove();
  });
});

describe("footer", () => {
  it("reduces the motion and turns it back on, keeping the choice", () => {
    render(<Footer locale="en" labels={LABELS.en} />);
    const button = [...container.querySelectorAll("footer button")].find(
      (element) => element.textContent === en.site.n1.chrome.footer.reduce,
    ) as HTMLButtonElement;
    act(() => button.click());
    expect(html.getAttribute(MOTION_ATTR)).toBe("reduce");
    expect(localStorage.getItem(MOTION_KEY)).toBe("reduce");
    expect(button.textContent).toBe(en.site.n1.chrome.footer.enable);
    act(() => button.click());
    expect(html.hasAttribute(MOTION_ATTR)).toBe(false);
    expect(button.textContent).toBe(en.site.n1.chrome.footer.reduce);
  });

  it("goes back to the top and gives the focus to the page's title", () => {
    const main = document.createElement("main");
    main.id = "content";
    main.innerHTML = '<h1 tabindex="-1">Title</h1>';
    document.body.append(main);
    render(<Footer locale="en" labels={LABELS.en} />);
    const toTop = $<HTMLAnchorElement>("footer a[href='#content']");
    act(() => toTop.click());
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(document.activeElement).toBe(main.querySelector("h1"));
    html.setAttribute(MOTION_ATTR, "reduce");
    act(() => toTop.click());
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "instant" });
    main.remove();
  });
});

describe("Rádio button", () => {
  const radio = <RadioTrigger locale="en" label={LABELS.en.radio.label} assistant={LABELS.en.assistant} />;
  afterEach(() => html.removeAttribute(SCROLLED_ATTR));

  it("does not exist before the page answers, and opens a window once it does, in either form", () => {
    expect(renderToString(radio)).toBe("");
    render(radio);
    const buttons = $$("button");
    expect(buttons.map((button) => button.dataset.radio)).toEqual(["full", "compact"]);
    for (const button of buttons) {
      expect(button.getAttribute("aria-label")).toBe(LABELS.en.radio.label);
      expect(button.getAttribute("aria-haspopup")).toBe("dialog");
      expect(button.getAttribute("aria-expanded")).toBe("false");
    }
    // Each form keeps its own name while the page passes: one name per element.
    expect(buttons.map((button) => button.style.viewTransitionName)).toEqual(["n1-radio", "n1-radio-compact"]);
  });

  it("takes the focus along when the top scrolls and the other form shows", async () => {
    render(radio);
    const [full, compact] = [$("[data-radio=full]"), $("[data-radio=compact]")];
    act(() => full.focus());
    await act(async () => html.setAttribute(SCROLLED_ATTR, ""));
    expect(document.activeElement).toBe(compact);
    await act(async () => html.removeAttribute(SCROLLED_ATTR));
    expect(document.activeElement).toBe(full);

    // A focus elsewhere stays where it is.
    const other = document.createElement("button");
    document.body.append(other);
    act(() => other.focus());
    await act(async () => html.setAttribute(SCROLLED_ATTR, ""));
    expect(document.activeElement).toBe(other);
    other.remove();
  });
});

describe("the browser's bar", () => {
  function Chrome() {
    useN1Bar();
    return null;
  }

  it("is the top of N1 again when the chrome comes back from the CLI version, around an old page too", () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.setAttribute("data-theme-color", "");
    meta.content = CLI_PAGE;
    document.head.append(meta);
    const old = document.createElement("main");
    old.className = "site-root";
    document.body.append(old);
    render(<Chrome />);
    expect(meta.content).toBe(N1_BAR);
    meta.remove();
    old.remove();
  });
});

describe("a part that does not load", () => {
  it("shows a notice that reloads, gives nothing back, and lets the control try again", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    setPartLabels(LABELS.en.failed);
    render(<NoticeOutlet />);
    let part: unknown = "untouched";
    await act(async () => {
      part = await loadPart(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")));
    });
    expect(part).toBeNull();
    expect($("[role=status]").textContent).toContain(LABELS.en.failed.text);
    const action = $<HTMLButtonElement>("[role=status] button");
    expect(action.textContent).toBe(LABELS.en.failed.reload);
    expect(reload).not.toHaveBeenCalled();
    act(() => action.click());
    expect(reload).toHaveBeenCalledTimes(1);

    await act(async () => {
      part = await loadPart(() => Promise.resolve({ ready: true }));
    });
    expect(part).toEqual({ ready: true });
    setPartLabels(null);
  });
});
