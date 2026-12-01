// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import { BaseMenu } from "./base-menu";
import { chromeLabels } from "./labels";
import { SiteRail } from "./rail";
import { readSection, resetRail } from "./rail-state";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pathname = "/en";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

const LABELS = chromeLabels(en.site);
const NAMES = ["About me", "Experience", "Success cases", "What I solve", "The process", "Technologies", "Personal projects", "Contact"];

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const found = () => $$("nav[aria-label='Sections of the home'] li[data-found] a").map((a) => a.textContent);
const rail = () => act(() => root.render(<SiteRail locale="en" labels={LABELS} />));

beforeEach(() => {
  pathname = "/en";
  sessionStorage.clear();
  resetRail();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("the rail", () => {
  it("has the eight sections in the HTML, in order, before anything is found", () => {
    const html = document.createElement("div");
    html.innerHTML = renderToString(<SiteRail locale="en" labels={LABELS} />);
    const links = [...html.querySelectorAll("nav li a")];
    expect(links.map((a) => a.textContent)).toEqual(NAMES);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(
      ["about", "experience", "cases", "solve", "process", "tech", "projects", "contact"].map((id) => `/en#${id}`),
    );
    expect(html.querySelectorAll("li[data-found]")).toHaveLength(0);
    expect(html.querySelector("nav")?.getAttribute("aria-label")).toBe("Sections of the home");
  });

  it("finds what the visitor left behind, and everything before it", () => {
    rail();
    expect(found()).toEqual([]);
    act(() => readSection("about"));
    expect(found()).toEqual([]);
    act(() => readSection("cases"));
    expect(found()).toEqual(NAMES.slice(0, 2));
    // Being read and not found: the tag is in its section, and the item is marked, still a link.
    expect($("[aria-current='location']").textContent).toBe("Success cases");
  });

  it("marks a section already found as the current one when the visitor goes back to it", () => {
    rail();
    act(() => readSection("solve"));
    act(() => readSection("experience"));
    expect($("li[data-found] [aria-current='location']").textContent).toBe("Experience");
  });

  it("does not lose a section when the visitor scrolls back up", () => {
    rail();
    act(() => readSection("solve"));
    act(() => readSection("about"));
    act(() => readSection(null));
    expect(found()).toEqual(NAMES.slice(0, 3));
    expect($$("[aria-current]")).toHaveLength(0);
  });

  it("brings in the sections skipped on the way to the last one, and the last at the end of the page", () => {
    rail();
    act(() => readSection("contact"));
    expect(found()).toEqual(NAMES.slice(0, 7));
    act(() => readSection("contact", true));
    expect(found()).toEqual(NAMES);
    expect($$("nav button")).toHaveLength(0);
  });

  it("shows a section that is not found yet when the focus lands on it", () => {
    rail();
    act(() => $<HTMLAnchorElement>("a[href='/en#process']").focus());
    expect(found()).toEqual(["The process"]);
  });

  it("shows all of them at once, and then the option goes away", () => {
    rail();
    expect($("nav button").textContent).toBe("Show all");
    act(() => $("nav button").click());
    expect(found()).toEqual(NAMES);
    expect($$("nav button")).toHaveLength(0);
    expect(document.activeElement?.textContent).toBe("About me");
  });

  it("keeps what was found on the inner pages, for the session of the tab", () => {
    rail();
    act(() => readSection("cases"));
    act(() => root.unmount());

    resetRail(); // another document of the same tab
    pathname = "/en/projects/remote-harness";
    root = createRoot(container);
    rail();
    expect(found()).toEqual(NAMES.slice(0, 2));
    expect($$("[aria-current]")).toHaveLength(0);
    expect($("a[href='/en#process']")).not.toBeNull();

    sessionStorage.clear(); // a new session
    resetRail();
    act(() => root.unmount());
    root = createRoot(container);
    rail();
    expect(found()).toEqual([]);
  });
});

describe("the menu at the base", () => {
  const menu = () => act(() => root.render(<BaseMenu locale="en" labels={LABELS} />));

  it("says where the visitor is on the home, and how much was found", () => {
    menu();
    expect($("summary").textContent).toContain("Home");
    act(() => readSection("experience"));
    expect($("summary").textContent).toContain("Experience");
    expect($$("summary [data-found]")).toHaveLength(1);
    expect($$("details li[data-found] a").map((a) => a.textContent)).toEqual(["About me"]);
    // Not found yet is still a link, for the keyboard and for a screen reader.
    expect($$("details a[href^='/en#']")).toHaveLength(8);
    expect($("details [aria-current='location']").textContent).toBe("Experience");
  });

  it("shows a section that is not found yet when the focus lands on it", () => {
    menu();
    act(() => void ($("details") as HTMLDetailsElement).setAttribute("open", ""));
    act(() => $<HTMLAnchorElement>("details a[href='/en#tech']").focus());
    expect($$("details li[data-found] a").map((a) => a.textContent)).toEqual(["Technologies"]);
    expect($$("summary [data-found]")).toHaveLength(1);
  });

  it("shows all the sections at once", () => {
    menu();
    act(() => $("details button").click());
    expect($$("details li[data-found]")).toHaveLength(8);
    expect($$("details button")).toHaveLength(0);
  });
});
