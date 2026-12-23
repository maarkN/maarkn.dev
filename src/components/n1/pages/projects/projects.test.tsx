// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NoticeOutlet } from "@/components/n1/kit/notice";
import en from "@/dictionaries/en.json";
import { projects as seed } from "@/lib/projects";
import { CopyLink } from "./copy-link";
import { GalleryGrid, GalleryScreen, ProjectGallery } from "./gallery";
import { HIGHLIGHT_MS, ProjectHighlights, type Highlight } from "./highlights";
import { PROJECT_ICONS, ProjectIcon } from "./project-icon";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/projects",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const words = en.site.n1.pages;
const h = words.projects.highlights;
const g = words.project.gallery;

let root: Root;
let container: HTMLDivElement;
const html = document.documentElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const render = (node: ReactNode) => act(() => root.render(node));
const press = (key: string, target: EventTarget = document.activeElement ?? document.body) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

/** Whether the highlights are on the screen: what the observer says. */
let onScreen = true;
const observers = new Set<(entries: { isIntersecting: boolean }[]) => void>();
const scrollAway = (away: boolean) =>
  act(() => {
    onScreen = !away;
    observers.forEach((tell) => tell([{ isIntersecting: onScreen }]));
  });

beforeEach(() => {
  container = document.createElement("div");
  container.className = "n1-root";
  document.body.append(container);
  root = createRoot(container);
  html.removeAttribute("data-motion");
  onScreen = true;
  observers.clear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private tell: (entries: { isIntersecting: boolean }[]) => void) {
        observers.add(tell);
      }
      observe() {
        this.tell([{ isIntersecting: onScreen }]);
      }
      disconnect() {
        observers.delete(this.tell);
      }
    },
  );
  const proto = HTMLDialogElement.prototype;
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  html.removeAttribute("data-motion");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/* ── highlights ──────────────────────────────────────────────────────────── */

const items: Highlight[] = ["one", "two", "three"].map((slug) => ({
  slug,
  name: slug.toUpperCase(),
  href: `/en/projects/${slug}`,
  tagline: `About ${slug}`,
  kind: "Web app",
  icon: <span />,
  stand: <span />,
}));

/** The clock of the highlights: timers and `performance.now`, which keeps what was shown while they hold. */
const clock = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
const shown = () => text($(`[aria-roledescription=${h.slide}]:not([hidden]) h2`));
/** What a screen reader reads on its own when it changes: every live region that speaks. */
const read = () => $$("[aria-live=polite], [aria-live=assertive], [role=status], [role=alert]").map(text).join(" | ");
const picks = () => $$(`ul[aria-label="${h.choose}"] button`);
const rotation = () => $("[data-rotation]");
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const highlights = (list = items) => render(<ProjectHighlights items={list} labels={h} />);
const section = () => $("section");
const point = (on: boolean) =>
  act(() => {
    section().dispatchEvent(new PointerEvent(on ? "pointerover" : "pointerout", { bubbles: true, relatedTarget: document.body }));
  });

describe("the highlights", () => {
  it("show one at a time, with the list to choose from", () => {
    highlights();
    expect($$(`[aria-roledescription=${h.slide}]`)).toHaveLength(3);
    expect(shown()).toBe("ONE");
    expect(picks().map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect($(`[aria-roledescription=${h.slide}]:not([hidden])`).getAttribute("aria-label")).toBe("1 of 3");
  });

  it("pass on their own, one every HIGHLIGHT_MS, and around", () => {
    clock();
    highlights();
    wait(HIGHLIGHT_MS - 1);
    expect(shown()).toBe("ONE");
    wait(1);
    expect(shown()).toBe("TWO");
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("THREE");
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("ONE");
    // What passes on its own is not read: the one live region is there from the
    // start, ready for the visitor's choice, and stays empty.
    expect($$("[aria-live]").map((el) => el.getAttribute("aria-live"))).toEqual(["polite"]);
    expect(read()).toBe("");
  });

  it("keep their time by a timer: an animation that ends early moves nothing", () => {
    clock();
    highlights();
    // The system's reduced motion shortens every animation outside N1 (globals.css) to 0.01 ms.
    for (let i = 0; i < 20; i++) act(() => void $("[class*=progress] > span").dispatchEvent(new Event("animationend", { bubbles: true })));
    expect(shown()).toBe("ONE");
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("TWO");
  });

  it("hold while the pointer is on them, keeping what they had shown", () => {
    clock();
    highlights();
    wait(3000);
    point(true);
    expect($("[class*=progress]").hasAttribute("data-held")).toBe(true);
    wait(HIGHLIGHT_MS * 3);
    expect(shown()).toBe("ONE");
    point(false);
    wait(HIGHLIGHT_MS - 3000 - 1);
    expect(shown()).toBe("ONE");
    wait(1);
    expect(shown()).toBe("TWO");
  });

  it("hold while off the screen, and while the tab is hidden", () => {
    clock();
    highlights();
    scrollAway(true);
    wait(HIGHLIGHT_MS * 2);
    expect(shown()).toBe("ONE");
    scrollAway(false);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    wait(HIGHLIGHT_MS * 2);
    expect(shown()).toBe("ONE");
    hidden.mockReturnValue(false);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("TWO");
  });

  it("stop when paused, until resumed", () => {
    clock();
    highlights();
    expect(text(rotation())).toBe(h.pause);
    act(() => rotation().click());
    expect(text(rotation())).toBe(h.play);
    expect($("[class*=progress]").hasAttribute("data-running")).toBe(false);
    // Paused, the visitor's choice is read, once, and nothing else.
    act(() => picks()[1].click());
    expect(read()).toBe("TWO, highlight 2 of 3");
    wait(HIGHLIGHT_MS * 5);
    expect(shown()).toBe("TWO");
    // Resumed by the keyboard: the focus on the control does not hold them, and
    // the one that passes clears what was read.
    act(() => {
      rotation().focus();
      rotation().click();
    });
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("THREE");
    expect(read()).toBe("");
  });

  it("are chosen by the keyboard, and hold while the focus is on them", () => {
    clock();
    highlights();
    act(() => {
      picks()[2].focus();
      picks()[2].click();
    });
    expect(shown()).toBe("THREE");
    expect(picks()[2].getAttribute("aria-pressed")).toBe("true");
    expect(read()).toBe("THREE, highlight 3 of 3");
    wait(HIGHLIGHT_MS * 3);
    expect(shown()).toBe("THREE");
    act(() => picks()[2].blur());
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("ONE");
    expect(read()).toBe("");
  });

  it("never pass on their own under reduced motion, and still read the visitor's choice", () => {
    clock();
    html.setAttribute("data-motion", "reduce");
    highlights();
    expect($("[class*=progress]").hasAttribute("data-running")).toBe(false);
    wait(HIGHLIGHT_MS * 4);
    expect(shown()).toBe("ONE");
    act(() => picks()[1].click());
    expect(shown()).toBe("TWO");
    expect(read()).toBe("TWO, highlight 2 of 3");
    expect($$("[aria-live]")).toHaveLength(1);
  });

  it("have no controls for a single one, and nothing for none", () => {
    highlights(items.slice(0, 1));
    expect($$("button")).toHaveLength(0);
    expect(shown()).toBe("ONE");
    highlights([]);
    expect(container.innerHTML).toBe("");
  });
});

/* ── gallery ─────────────────────────────────────────────────────────────── */

const images = [
  { url: "/uploads/a.webp", alt: "Demo, image 1", caption: "The board" },
  { url: "/uploads/b.webp", alt: "Demo, image 2", caption: "Só em português", captionLang: "pt-BR" },
  { url: "/uploads/c.webp", alt: "Demo, image 3", caption: null },
];

const gallery = (list = images) =>
  render(
    <ProjectGallery name="Demo" images={list} labels={g}>
      <div id="screen">
        <GalleryScreen />
      </div>
      <GalleryGrid />
    </ProjectGallery>,
  );

const position = () => text($("dialog [aria-live]"));
const enlarged = () => $<HTMLImageElement>("dialog img").getAttribute("alt");
const shots = () => $$("ul h3 a");

describe("the gallery", () => {
  it("shows every image, named by its caption or its number, linked to the image", () => {
    gallery();
    expect(shots().map(text)).toEqual(["The board", "Só em português", "Image 3"]);
    expect(shots().map((a) => a.getAttribute("href"))).toEqual(images.map((image) => image.url));
    expect($$("ul h3 [lang]").map((el) => el.getAttribute("lang"))).toEqual(["pt-BR"]);
    expect($$("ul img").map((img) => img.getAttribute("alt"))).toEqual(["Demo, image 1", "Demo, image 2", "Demo, image 3"]);
    expect($("#screen a").getAttribute("aria-label")).toBe("Enlarge Demo, image 1");
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
  });

  it("leaves a click with a modifier to the link: the image opens apart", () => {
    gallery();
    const prevented: boolean[] = [];
    const follow = (event: Event) => {
      prevented.push(event.defaultPrevented);
      event.preventDefault(); // jsdom would follow it
    };
    window.addEventListener("click", follow);
    for (const modifier of ["metaKey", "ctrlKey", "shiftKey"]) {
      act(() => void shots()[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, [modifier]: true })));
    }
    window.removeEventListener("click", follow);
    expect(prevented).toEqual([false, false, false]);
    expect($("dialog img")).toBeNull();
  });

  it("enlarges the chosen image, whole, and the arrows walk the others both ways and around", () => {
    gallery();
    act(() => shots()[1].click());
    expect($<HTMLDialogElement>("dialog").open).toBe(true);
    expect(enlarged()).toBe("Demo, image 2");
    expect(position()).toBe("2 of 3");
    expect($("dialog figcaption [lang]").getAttribute("lang")).toBe("pt-BR");
    press("ArrowRight");
    expect([enlarged(), position()]).toEqual(["Demo, image 3", "3 of 3"]);
    press("ArrowRight");
    expect([enlarged(), position()]).toEqual(["Demo, image 1", "1 of 3"]);
    expect(text($("dialog figcaption"))).toContain("The board");
    press("ArrowLeft");
    expect(position()).toBe("3 of 3");
    act(() => $<HTMLButtonElement>(`dialog button[aria-label="${g.previous}"]`).click());
    expect(position()).toBe("2 of 3");
    act(() => $<HTMLButtonElement>(`dialog button[aria-label="${g.next}"]`).click());
    expect(position()).toBe("3 of 3");
  });

  it("opens from the screen at the top, and closes with Esc, the arrows then doing nothing", () => {
    gallery();
    act(() => $("#screen a").click());
    expect(position()).toBe("1 of 3");
    act(() => void $("dialog").dispatchEvent(new Event("cancel", { cancelable: true })));
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
    press("ArrowRight", document.body);
    expect($("dialog img")).toBeNull();
  });

  it("closes with its button and with a click outside", () => {
    gallery();
    act(() => shots()[0].click());
    act(() => $<HTMLButtonElement>(`dialog button[aria-label="${g.close}"]`).click());
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
    act(() => shots()[0].click());
    const dialog = $("dialog");
    act(() => {
      dialog.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      dialog.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
  });

  it("has no arrows for a single image", () => {
    gallery(images.slice(0, 1));
    act(() => shots()[0].click());
    expect($$(`dialog button[aria-label="${g.next}"]`)).toHaveLength(0);
    press("ArrowRight");
    expect(position()).toBe("1 of 1");
  });
});

/* ── copy the link ───────────────────────────────────────────────────────── */

describe("copying the link", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/en/projects/demo#gallery");
  });

  it("copies the address without its anchor, and says so", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <>
        <NoticeOutlet />
        <CopyLink labels={words.project.actions} />
      </>,
    );
    await act(async () => $("button").click());
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/en/projects/demo`);
    expect(text($("[role=status]"))).toBe(words.project.actions.copied);
  });

  it("when the browser refuses, shows the address itself, to be copied by hand", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => Promise.reject(new Error("denied")) },
      configurable: true,
    });
    document.execCommand = vi.fn(() => false);
    render(
      <>
        <NoticeOutlet />
        <CopyLink labels={words.project.actions} />
      </>,
    );
    await act(async () => $("button").click());
    expect(text($("[role=status]"))).toBe(`${window.location.origin}/en/projects/demo`);
  });
});

/* ── the icon ────────────────────────────────────────────────────────────── */

describe("the icon of a project", () => {
  const accent = { from: "#22d3ee", to: "#a78bfa" };

  it("exists for every project of the seed", () => {
    expect(seed.filter((p) => !PROJECT_ICONS[p.slug]).map((p) => p.slug)).toEqual([]);
  });

  it("is a glyph on a plate, and a project without one shows its monogram", () => {
    render(
      <>
        <ProjectIcon project={{ slug: "remote-harness", monogram: "RH", accent }} />
        <ProjectIcon project={{ slug: "made-in-the-backoffice", monogram: "NB", accent }} />
      </>,
    );
    const [icon, monogram] = $$("[aria-hidden=true][class*=plate]");
    expect(icon.querySelector("svg")).not.toBeNull();
    expect(text(monogram)).toBe("NB");
    expect(monogram.querySelector("svg")).toBeNull();
  });

  it("takes only colours from the database into its style", () => {
    render(<ProjectIcon project={{ slug: "x", monogram: "XX", accent: { from: "red;background:url(/x)", to: "#fff" } }} />);
    expect($("[class*=plate]").getAttribute("style")).toBeNull();
    render(<ProjectIcon project={{ slug: "x", monogram: "XX", accent }} />);
    expect($("[class*=plate]").getAttribute("style")).toContain("--plate-from: #22d3ee");
  });
});
