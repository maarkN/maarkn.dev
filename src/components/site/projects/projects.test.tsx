// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const d = en.projects.detail;

let root: Root;
let container: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
const $$ = (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)];
const text = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
const render = (node: ReactNode) => act(() => root.render(node));
const press = (key: string, target: EventTarget = document.activeElement ?? document.body) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

let reduced = false;
beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  reduced = false;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce") && reduced,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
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
  vi.useRealTimers();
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
  screen: <span />,
}));

const shown = () => text($("[aria-roledescription=highlight]:not([hidden]) h2"));
/** What a screen reader reads on its own when it changes: every live region that speaks. */
const read = () => $$("[aria-live=polite], [aria-live=assertive], [role=status], [role=alert]").map(text).join(" | ");
const picks = () => $$("ul[aria-label='Choose a highlight'] button");
const rotation = () => $$("section button").at(-1)!;
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("the highlights", () => {
  it("show one at a time, with the list to choose from", () => {
    render(<ProjectHighlights items={items} labels={en.projects.list.highlights} />);
    expect($$("[aria-roledescription=highlight]")).toHaveLength(3);
    expect(shown()).toBe("ONE");
    expect(picks().map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    expect($("[aria-roledescription=highlight]:not([hidden])").getAttribute("aria-label")).toBe("1 of 3");
  });

  it("pass on their own, and around", () => {
    vi.useFakeTimers();
    render(<ProjectHighlights items={items} labels={en.projects.list.highlights} />);
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("TWO");
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("THREE");
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("ONE");
    // What passes on its own is not read: the one live region is there from the
    // start, ready for the visitor's choice, and stays empty; no slide is in it.
    expect($$("[aria-live]").map((el) => el.getAttribute("aria-live"))).toEqual(["polite"]);
    expect(read()).toBe("");
    expect($("[aria-live] [aria-roledescription=highlight]")).toBeNull();
  });

  it("stop when paused, until resumed", () => {
    vi.useFakeTimers();
    render(<ProjectHighlights items={items} labels={en.projects.list.highlights} />);
    expect(text(rotation())).toBe("Pause highlights");
    act(() => rotation().click());
    expect(text(rotation())).toBe("Resume highlights");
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
    vi.useFakeTimers();
    render(<ProjectHighlights items={items} labels={en.projects.list.highlights} />);
    act(() => {
      picks()[2].focus();
      picks()[2].click();
    });
    expect(shown()).toBe("THREE");
    expect(picks()[2].getAttribute("aria-pressed")).toBe("true");
    wait(HIGHLIGHT_MS * 3);
    expect(shown()).toBe("THREE");
    act(() => picks()[2].blur());
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("ONE");
  });

  it("read the one the visitor chooses, even while they pass on their own, and never the one that passes", () => {
    vi.useFakeTimers();
    render(<ProjectHighlights items={items} labels={en.projects.list.highlights} />);
    expect(read()).toBe("");
    // By the keyboard: the focus is on the list.
    act(() => {
      picks()[1].focus();
      picks()[1].click();
    });
    expect(shown()).toBe("TWO");
    expect(read()).toBe("TWO, highlight 2 of 3");
    // By a screen reader that moves neither the focus nor the pointer.
    act(() => picks()[1].blur());
    act(() => picks()[2].click());
    expect(shown()).toBe("THREE");
    expect(read()).toBe("THREE, highlight 3 of 3");
    // What passes on its own is not read, and what was read does not stay behind.
    wait(HIGHLIGHT_MS);
    expect(shown()).toBe("ONE");
    expect(read()).toBe("");
  });

  it("never pass on their own under reduced motion", () => {
    vi.useFakeTimers();
    reduced = true;
    render(<ProjectHighlights items={items} labels={en.projects.list.highlights} />);
    wait(HIGHLIGHT_MS * 4);
    expect(shown()).toBe("ONE");
    // Still, the visitor's choice is read, once: the stage does not read it again.
    act(() => picks()[1].click());
    expect(shown()).toBe("TWO");
    expect(read()).toBe("TWO, highlight 2 of 3");
    expect($$("[aria-live]")).toHaveLength(1);
  });

  it("have no controls for a single one, and nothing for none", () => {
    render(<ProjectHighlights items={items.slice(0, 1)} labels={en.projects.list.highlights} />);
    expect($$("button")).toHaveLength(0);
    expect(shown()).toBe("ONE");
    render(<ProjectHighlights items={[]} labels={en.projects.list.highlights} />);
    expect(container.innerHTML).toBe("");
  });
});

/* ── gallery ─────────────────────────────────────────────────────────────── */

const images = [
  { url: "/uploads/a.webp", alt: "Demo, image 1", caption: "The board" },
  { url: "/uploads/b.webp", alt: "Demo, image 2", caption: "Só em português", captionLang: "pt-BR" },
  { url: "/uploads/c.webp", alt: "Demo, image 3", caption: null },
];

const gallery = () =>
  render(
    <ProjectGallery name="Demo" images={images} labels={d.gallery}>
      <div id="screen">
        <GalleryScreen index={0} heading="h2" />
      </div>
      <GalleryGrid />
    </ProjectGallery>,
  );

const position = () => text($("dialog [aria-live]"));
const enlarged = () => $<HTMLImageElement>("dialog img").getAttribute("alt");

describe("the gallery", () => {
  it("shows every image as a screen, named by its caption or its number, linked to the image", () => {
    gallery();
    expect($$("ul h3 a").map(text)).toEqual(["The board", "Só em português", "Image 3"]);
    expect($$("ul h3 a").map((a) => a.getAttribute("href"))).toEqual(images.map((image) => image.url));
    expect($$("ul h3").map((h) => h.getAttribute("lang"))).toEqual([null, "pt-BR", null]);
    expect($$("ul img").map((img) => img.getAttribute("alt"))).toEqual(["Demo, image 1", "Demo, image 2", "Demo, image 3"]);
    expect($("dialog").hasAttribute("open")).toBe(false);
  });

  it("leaves a click with a modifier to the link: the image opens apart", () => {
    gallery();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, metaKey: true });
    act(() => {
      $$("ul h3 a")[0].dispatchEvent(click);
    });
    expect(click.defaultPrevented).toBe(false);
    expect($("dialog img")).toBeNull();
  });

  it("enlarges the chosen image, whole, and the arrows walk the others both ways", () => {
    gallery();
    act(() => $$("ul h3 a")[1].click());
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
    act(() => $<HTMLButtonElement>(`dialog button[aria-label="${d.gallery.previous}"]`).click());
    expect(position()).toBe("2 of 3");
    act(() => $<HTMLButtonElement>(`dialog button[aria-label="${d.gallery.next}"]`).click());
    expect(position()).toBe("3 of 3");
  });

  it("opens from the screen at the top, and closes with Esc", () => {
    gallery();
    act(() => $("#screen a").click());
    expect(position()).toBe("1 of 3");
    const cancel = new Event("cancel", { cancelable: true });
    act(() => {
      $("dialog").dispatchEvent(cancel);
    });
    expect($<HTMLDialogElement>("dialog").open).toBe(false);
    press("ArrowRight", document.body);
    expect($("dialog img")).toBeNull();
  });

  it("has no arrows for a single image", () => {
    render(
      <ProjectGallery name="Demo" images={images.slice(0, 1)} labels={d.gallery}>
        <GalleryGrid />
      </ProjectGallery>,
    );
    act(() => $("ul h3 a").click());
    expect($$(`dialog button[aria-label="${d.gallery.next}"]`)).toHaveLength(0);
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
    render(<CopyLink labels={d.actions} />);
    await act(async () => $("button").click());
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/en/projects/demo`);
    expect(text($("[role=status]"))).toContain("Link copied.");
  });

  it("when the browser refuses, says how to copy it by hand, with the address selected", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => Promise.reject(new Error("denied")) },
      configurable: true,
    });
    render(<CopyLink labels={d.actions} />);
    await act(async () => $("button").click());
    expect(text($("[role=status]"))).toContain(d.actions.copyFailed);
    const field = $<HTMLInputElement>("[role=status] input");
    expect(field.value).toBe(`${window.location.origin}/en/projects/demo`);
    expect(field.readOnly).toBe(true);
    expect(document.activeElement).toBe(field);
  });

  it("works without a clipboard at all", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<CopyLink labels={d.actions} />);
    await act(async () => $("button").click());
    expect(text($("[role=status]"))).toContain(d.actions.copyFailed);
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
    expect($("[class*=plate]").getAttribute("style")).toContain("--accent-from: #22d3ee");
  });
});
