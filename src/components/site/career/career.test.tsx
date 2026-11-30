// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import type { Dictionary } from "@/i18n/config";
import { timeline } from "@/lib/timeline";
import { throughRouteWindow } from "@/components/site/route-window";
import { CareerExplorer } from "./career-explorer";
import { experienceItem } from "./items";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/en/career",
  useSearchParams: () => new URLSearchParams(),
}));

const dict = en as unknown as Dictionary;
const items = timeline.map((entry) => experienceItem("en", dict, entry));
const labels = { ...en.career.chrome, stack: en.site.career.stack, ...en.site.career.window };

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
const title = () => container.querySelector("dialog h2")?.textContent ?? null;
const step = (key: "ArrowLeft" | "ArrowRight") => $<HTMLButtonElement>(`dialog button[aria-keyshortcuts=${key}]`);
const press = (key: string) =>
  act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

function Career() {
  return (
    <CareerExplorer items={items} labels={labels}>
      <div data-timeline="">
        {items.map((item) => (
          <span key={item.slug} data-experience={item.slug}>
            <a href={item.href}>{item.company}</a>
          </span>
        ))}
      </div>
      <ol>
        {items.map((item) => (
          <li key={item.slug} id={item.slug} data-experience={item.slug}>
            <a href={item.href}>{item.company}</a>
          </li>
        ))}
      </ol>
    </CareerExplorer>
  );
}

async function open(slug: string) {
  const link = $<HTMLAnchorElement>(`ol a[href='/en/career/${slug}']`);
  const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
  act(() => void link.dispatchEvent(click));
  await act(async () => void (await import("./career-window")));
  await settle();
  return click;
}

beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  window.history.replaceState(null, "", "/en/career");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<Career />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("the window of an experience", () => {
  it("opens over the career with the experience's own address", async () => {
    const push = vi.spyOn(window.history, "pushState");
    const click = await open("nectar-crm");
    expect(click.defaultPrevented).toBe(true);
    expect(title()).toBe("Nectar CRM");
    expect(window.location.pathname).toBe("/en/career/nectar-crm");
    expect(push).toHaveBeenCalledWith({ careerWindow: true }, "", "/en/career/nectar-crm");
    const detail = en.career.details["nectar-crm"];
    for (const line of [detail.tagline, detail.context, detail.outcome, ...detail.achievements]) {
      expect($("dialog").textContent).toContain(line);
    }
    // page-passage.tsx leaves the page where it is.
    expect(throughRouteWindow("/en/career", "/en/career/nectar-crm")).toBe(true);
  });

  it("leaves a click with a modifier to the browser: a new tab, the page", () => {
    let prevented: boolean | null = null;
    window.addEventListener(
      "click",
      (event) => {
        prevented = event.defaultPrevented;
        event.preventDefault(); // jsdom would follow it
      },
      { once: true },
    );
    const link = $<HTMLAnchorElement>("ol a[href='/en/career/nectar-crm']");
    act(() => void link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, metaKey: true })));
    expect(prevented).toBe(false);
    expect(container.querySelector("dialog[open]")).toBeNull();
  });

  it("moves to the older and the newer one with the arrows, replacing the address", async () => {
    await open("nectar-crm");
    const replace = vi.spyOn(window.history, "replaceState");
    press("ArrowRight");
    expect(title()).toBe("Sevencred");
    expect(replace).toHaveBeenLastCalledWith({ careerWindow: true }, "", "/en/career/sevencred");
    act(() => step("ArrowLeft").click());
    expect(title()).toBe("Nectar CRM");
    expect(step("ArrowLeft").textContent).toBe(`${en.site.career.window.newer}: Maarkn Dev Solutions · Consulting`);
    expect(step("ArrowRight").textContent).toBe(`${en.site.career.window.older}: Sevencred`);
  });

  it("does nothing past the oldest, where going on shows switched off", async () => {
    const last = items.at(-1)!;
    await open(last.slug);
    expect(step("ArrowRight").getAttribute("aria-disabled")).toBe("true");
    expect(step("ArrowRight").textContent).toBe(en.site.career.window.oldest);
    const replace = vi.spyOn(window.history, "replaceState");
    press("ArrowRight");
    act(() => step("ArrowRight").click());
    expect(title()).toBe(last.company);
    expect(replace).not.toHaveBeenCalled();
    expect(step("ArrowLeft").getAttribute("aria-disabled")).toBeNull();
  });

  it("leaves the arrows to a field being typed in", async () => {
    await open("nectar-crm");
    const input = document.createElement("input");
    $("dialog").append(input);
    act(() => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(title()).toBe("Nectar CRM");
  });

  it("closes with Esc by going back, which returns to the list's address", async () => {
    await open("nectar-crm");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    act(() => void $("dialog").dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(back).toHaveBeenCalledOnce();
    expect(container.querySelector("dialog[open]")).toBeNull();
    expect(throughRouteWindow("/en/career/nectar-crm", "/en/career")).toBe(true);
  });

  it("closes when the browser goes back, and opens again when it goes forward", async () => {
    await open("nectar-crm");
    window.history.replaceState({ careerWindow: true }, "", "/en/career");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate", { state: null })));
    expect(container.querySelector("dialog[open]")).toBeNull();

    window.history.replaceState({ careerWindow: true }, "", "/en/career/sevencred");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate", { state: { careerWindow: true } })));
    await settle();
    expect(title()).toBe("Sevencred");
  });

  it("is not opened by an entry of the history that was a page", async () => {
    window.history.replaceState(null, "", "/en/career/sevencred");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate", { state: { __NA: true } })));
    await settle();
    expect(container.querySelector("dialog[open]")).toBeNull();
  });
});

describe("the timeline and the list", () => {
  it("light each other when one of them is pointed at or focused", () => {
    const bar = $("[data-timeline] [data-experience=sevencred] a");
    act(() => void bar.dispatchEvent(new MouseEvent("pointerover", { bubbles: true })));
    expect($("ol [data-experience=sevencred]").hasAttribute("data-lit")).toBe(true);
    act(() => void bar.dispatchEvent(new MouseEvent("pointerout", { bubbles: true })));
    expect($("ol [data-experience=sevencred]").hasAttribute("data-lit")).toBe(false);

    act(() => $<HTMLAnchorElement>("ol [data-experience=imobitech] a").focus());
    expect($("[data-timeline] [data-experience=imobitech]").hasAttribute("data-lit")).toBe(true);
  });
});
