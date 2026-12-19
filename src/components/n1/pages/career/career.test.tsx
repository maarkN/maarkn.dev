// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import type { Dictionary } from "@/i18n/config";
import { timelineAxis } from "@/lib/site/career";
import { timeline } from "@/lib/timeline";
import { CareerExplorer } from "./explorer";
import { experienceItem } from "./items";
import { CareerList } from "./list";
import { CareerTimeline } from "./timeline";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/en/career",
  useSearchParams: () => new URLSearchParams(),
}));

const dict = en as unknown as Dictionary;
const t = en.site.n1.pages.career;
const items = timeline.map((entry) => experienceItem("en", dict, entry));
const labels = { ...t.detail, ...t.window };
const titles = { list: en.site.pages.career, experience: en.site.meta.experience };
const LIST_TITLE = `${en.site.pages.career} · maarkn.dev`;

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
/** A turn of the event loop and a frame. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 40)));
/** The window's part arrives (slower while every suite runs), then it opens a frame later. */
async function opened() {
  for (let i = 0; i < 100 && !container.querySelector("dialog[open]"); i++) await settle();
}
const title = () => container.querySelector("dialog[open] h2")?.textContent ?? null;
const step = (key: "ArrowLeft" | "ArrowRight") => $<HTMLButtonElement>(`dialog button[aria-keyshortcuts=${key}]`);
const press = (key: string, target: EventTarget = document.body) =>
  act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

function Career() {
  return (
    <CareerExplorer items={items} labels={labels} titles={titles}>
      <CareerTimeline axis={timelineAxis(timeline, new Date("2026-12-18"))} items={items} label={t.timeline} />
      <CareerList items={items} label={t.list} labels={t} />
    </CareerExplorer>
  );
}

const link = (slug: string) => $<HTMLAnchorElement>(`ol[aria-label="${t.list}"] a[href='/en/career/${slug}']`);

async function open(slug: string) {
  const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
  act(() => {
    link(slug).focus();
    link(slug).dispatchEvent(click);
  });
  await opened();
  return click;
}

beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  window.history.replaceState(null, "", "/en/career");
  document.title = LIST_TITLE;
  container = document.createElement("div");
  container.className = "n1-root";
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
  it("opens over the career with the experience's own address, past the router", async () => {
    const push = vi.spyOn(History.prototype, "pushState");
    const click = await open("nectar-crm");
    expect(click.defaultPrevented).toBe(true);
    expect(title()).toBe("Nectar CRM");
    expect(window.location.pathname).toBe("/en/career/nectar-crm");
    expect(push).toHaveBeenCalledOnce();
    expect(push.mock.calls[0][0]).toMatchObject({ careerWindow: true });
    const detail = en.career.details["nectar-crm"];
    for (const line of [detail.tagline, detail.context, detail.outcome, ...detail.achievements]) {
      expect($("dialog").textContent).toContain(line);
    }
  });

  it("names the tab after the experience while open, and gives the career its title back", async () => {
    await open("nectar-crm");
    expect(document.title).toBe(`${en.site.meta.experience.replace("{company}", "Nectar CRM")} · maarkn.dev`);
    press("ArrowRight");
    expect(document.title).toBe(`${en.site.meta.experience.replace("{company}", "Sevencred")} · maarkn.dev`);
    vi.spyOn(window.history, "back").mockImplementation(() => {});
    act(() => void $("dialog").dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(document.title).toBe(LIST_TITLE);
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
    act(() =>
      void link("nectar-crm").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, metaKey: true })),
    );
    expect(prevented).toBe(false);
    expect(container.querySelector("dialog[open]")).toBeNull();
  });

  it("moves to the older and the newer one with the arrows, replacing the address", async () => {
    await open("nectar-crm");
    const replace = vi.spyOn(History.prototype, "replaceState");
    press("ArrowRight");
    expect(title()).toBe("Sevencred");
    expect(window.location.pathname).toBe("/en/career/sevencred");
    expect(replace).toHaveBeenCalledOnce();
    act(() => step("ArrowLeft").click());
    expect(title()).toBe("Nectar CRM");
    expect(window.location.pathname).toBe("/en/career/nectar-crm");
    // The company without the English "· Consulting": its role says it, in the page's language.
    expect(step("ArrowLeft").textContent).toBe(`${t.window.newer}: Maarkn Dev Solutions`);
    expect(step("ArrowRight").textContent).toBe(`${t.window.older}: Sevencred`);
  });

  it("does nothing past either end, where the way on shows switched off", async () => {
    const last = items.at(-1)!;
    await open(last.slug);
    expect(step("ArrowRight").getAttribute("aria-disabled")).toBe("true");
    expect(step("ArrowRight").textContent).toBe(t.window.oldest);
    const replace = vi.spyOn(History.prototype, "replaceState");
    press("ArrowRight");
    act(() => step("ArrowRight").click());
    expect(title()).toBe(last.company);
    expect(replace).not.toHaveBeenCalled();
    expect(step("ArrowLeft").getAttribute("aria-disabled")).toBeNull();
  });

  it("does nothing before the newest either", async () => {
    await open(items[0].slug);
    expect(step("ArrowLeft").getAttribute("aria-disabled")).toBe("true");
    expect(step("ArrowLeft").textContent).toBe(t.window.newest);
    press("ArrowLeft");
    expect(title()).toBe(items[0].company);
  });

  it("leaves the arrows to a field being typed in, and to a key with a modifier", async () => {
    await open("nectar-crm");
    const input = document.createElement("input");
    $("dialog").append(input);
    press("ArrowRight", input);
    expect(title()).toBe("Nectar CRM");
    act(() =>
      void document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true, bubbles: true })),
    );
    expect(title()).toBe("Nectar CRM");
  });

  it("closes with Esc by going back, and the focus returns to the link that opened it", async () => {
    await open("nectar-crm");
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    act(() => void $("dialog").dispatchEvent(new Event("cancel", { cancelable: true })));
    expect(back).toHaveBeenCalledOnce();
    expect(container.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement).toBe(link("nectar-crm"));
  });

  it("closes when the browser goes back, and opens again when it goes forward", async () => {
    await open("nectar-crm");
    window.history.replaceState({ careerWindow: true }, "", "/en/career");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate", { state: null })));
    expect(container.querySelector("dialog[open]")).toBeNull();
    expect(document.title).toBe(LIST_TITLE);

    window.history.replaceState({ careerWindow: true }, "", "/en/career/sevencred");
    act(() => void window.dispatchEvent(new PopStateEvent("popstate", { state: { careerWindow: true } })));
    await opened();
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
    expect($("ol[aria-label] li#sevencred").hasAttribute("data-lit")).toBe(true);
    act(() => void bar.dispatchEvent(new MouseEvent("pointerout", { bubbles: true })));
    expect($("ol[aria-label] li#sevencred").hasAttribute("data-lit")).toBe(false);

    act(() => link("imobitech").focus());
    expect($("[data-timeline] [data-experience=imobitech]").hasAttribute("data-lit")).toBe(true);
  });

  it("names each bar by company, role and period, with no stray space before the role", () => {
    const names = [...container.querySelectorAll("[data-timeline] a")].map((a) => a.getAttribute("aria-label"));
    expect(names).toContain(`Collectgram, ${en.about.timeline.collectgram1.role}, ${items.at(-1)!.period}`);
    for (const name of names) expect(name).not.toMatch(/\s,/);
  });

  it("lets a bar in the later half grow towards the earlier years", () => {
    const end = [...container.querySelectorAll<HTMLElement>("[data-timeline] li")].map((li) => [
      li.dataset.experience,
      li.hasAttribute("data-end"),
    ]);
    expect(Object.fromEntries(end)).toMatchObject({ "collectgram-jr": false, imobitech: true });
  });
});
