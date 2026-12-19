// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { ANCHORED_ATTR } from "@/lib/n1/anchored";
import { MOTION_ATTR } from "@/lib/n1/motion-preference";
import type { N1Words } from "../types";
import { Race } from "./race";
import { STILL_MS } from "./race-stage";

/**
 * The race as the server sends it (both languages, readable without
 * JavaScript) and as it answers once hydrated: the still frame with reduced
 * motion, the wind tunnel and the benchmark. The scene's arithmetic is
 * src/lib/n1/scenes/race.test.ts; the page in a browser, scripts/e2e-n1-race.mjs.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sound = vi.hoisted(() => ({ launch: vi.fn() }));
vi.mock("@/components/n1/sound/sound", async (original) => ({
  ...(await original<typeof import("@/components/n1/sound/sound")>()),
  launchSound: sound.launch,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/en",
  useSearchParams: () => new URLSearchParams(),
}));

const WORDS = { en: en.site.n1 as N1Words, "pt-BR": ptBR.site.n1 as N1Words };
const html = document.documentElement;
const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The server's HTML, in a document of its own (nothing hydrated). */
function serverDoc(locale: "en" | "pt-BR") {
  const doc = document.implementation.createHTMLDocument();
  doc.body.innerHTML = renderToString(<Race t={WORDS[locale]} locale={locale} />);
  return doc;
}

describe("the race, as the server sends it", () => {
  for (const locale of ["pt-BR", "en"] as const) {
    const t = WORDS[locale];

    it(`${locale}: the opening reads without JavaScript, the name its only main title`, () => {
      const doc = serverDoc(locale);
      const h1s = [...doc.querySelectorAll("h1")];
      expect(h1s.map(text)).toEqual([`${t.start.name}.`]);
      expect(h1s[0]!.querySelector("[aria-hidden=true]")?.textContent).toBe(".");
      const start = doc.getElementById("start")!;
      expect(start.getAttribute("aria-labelledby")).toBe("start-title");
      expect(text(start.querySelector("p"))).toBe(t.start.place); // the time waits for the client
      expect(start.textContent).not.toMatch(/\d\d:\d\d/);
      expect(text(start.querySelector("p:nth-of-type(2)"))).toBe(t.start.role);
      expect(text(start.querySelector(".lead, [data-race=lead]"))).toBe(t.start.lead);
      const projects = [...start.querySelectorAll("a")].find((a) => text(a) === t.start.projects)!;
      expect(projects.getAttribute("href")).toBe(`/${locale}#projects`);
      const cv = [...start.querySelectorAll("a")].find((a) => text(a) === t.start.cv)!;
      expect(cv.getAttribute("href")).toBe("/cv/marco-filho.pdf");
      expect(cv.hasAttribute("download")).toBe(true);
      const hint = [...start.querySelectorAll("a")].find((a) => text(a) === t.start.scroll)!;
      expect(hint.getAttribute("href")).toBe(`/${locale}#engineering`);
      // Before JavaScript the Resumo is the link to the summary page.
      const overview = [...start.querySelectorAll("a")].find((a) => text(a) === t.chrome.overview)!;
      expect(overview.getAttribute("href")).toBe(`/${locale}/summary`);
    });

    it(`${locale}: the dial rests at 080 and the replay waits for JavaScript`, () => {
      const doc = serverDoc(locale);
      const speed = doc.querySelector("[data-race=speed]")!;
      expect(text(speed)).toBe("080");
      expect(speed.children).toHaveLength(3);
      const bars = [...doc.querySelectorAll("[data-race=rev] > i")];
      expect(bars).toHaveLength(14);
      expect(bars.filter((bar) => bar.hasAttribute("data-lit"))).toHaveLength(3);
      expect(speed.closest("[aria-hidden=true]")).not.toBeNull();
      const replay = doc.querySelector(`button[aria-label="${t.start.replay}"]`)!;
      expect(replay.hasAttribute("data-js")).toBe(true);
    });

    it(`${locale}: the art is decoration, and the car the one image asked first`, () => {
      const doc = serverDoc(locale);
      const art = doc.querySelector("[data-race=art]")!;
      expect(art.getAttribute("aria-hidden")).toBe("true");
      expect(art.querySelectorAll("a, button, input")).toHaveLength(0);
      const car = art.querySelector("img")!;
      expect(car.getAttribute("alt")).toBe("");
      expect(car.getAttribute("fetchpriority")).toBe("high");
      expect(car.getAttribute("width")).toBe("1024");
      expect(car.getAttribute("height")).toBe("1536");
      expect(art.querySelectorAll("svg path")).toHaveLength(32);
      expect(text(art.querySelector("[data-race=tag]"))).toBe("01 / AERO");
    });

    it(`${locale}: engineering tells the text, and the tunnel starts at 180`, () => {
      const doc = serverDoc(locale);
      const engineering = doc.getElementById("engineering")!;
      expect(text(engineering.querySelector("h2"))).toBe(t.engineering.title);
      expect(text(engineering.querySelector(".body"))).toBe(t.engineering.body);
      const range = engineering.querySelector<HTMLInputElement>("input[type=range]")!;
      expect([range.min, range.max, range.step, range.value]).toEqual(["40", "360", "5", "180"]);
      expect(range.getAttribute("aria-valuetext")).toBe(`180 ${t.engineering.unit}`);
      expect(text(engineering.querySelector(`label[for="${range.id}"]`))).toBe(t.engineering.wind);
      expect(range.closest("[data-js]")).not.toBeNull();
    });

    it(`${locale}: performance has the three operations, the first chosen, in the language's numbers`, () => {
      const doc = serverDoc(locale);
      const performance = doc.getElementById("performance")!;
      const chips = [...performance.querySelectorAll("[role=group] button")];
      expect(chips.map(text)).toEqual([
        t.performance.operations.awaiting,
        t.performance.operations.unread,
        t.performance.operations.wait,
      ]);
      expect(chips.map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
      expect(performance.querySelector("[role=group]")?.getAttribute("aria-label")).toBe(t.performance.operations.label);
      const result = performance.querySelector("[aria-live=polite]")!;
      const numbers = locale === "pt-BR" ? ["2.419 ms", "18,8 ms"] : ["2,419 ms", "18.8 ms"];
      expect(shown(result)).toEqual(numbers);
      // Before the scripts only the chips wait (they would not answer); the result is already there.
      expect(performance.querySelector("[role=group]")!.closest("[data-js]")).not.toBeNull();
      expect(result.closest("[data-js]")).toBeNull();
      // Without JavaScript the list shows all three, each with its before and after.
      const list = [...performance.querySelectorAll("dl > div")].map(
        (row) => `${text(row.querySelector("dt"))} ${text(strip(row.querySelector("dd")!))}`,
      );
      expect(list).toEqual(
        locale === "pt-BR"
          ? ["Sem resposta 2.419 ms 18,8 ms", "Não lidas 3.159 ms 145 ms", "Tempo de espera 3.416 ms 0,2 ms"]
          : ["Awaiting reply 2,419 ms 18.8 ms", "Unread 3,159 ms 145 ms", "Wait time 3,416 ms 0.2 ms"],
      );
      expect(text(performance.querySelector(".fine"))).toBe(t.performance.note);
    });
  }

  it("says the note of the test dataset as the spec does", () => {
    expect(WORDS.en.performance.note).toBe("Benchmark with 200,000 simulated conversations and 2.44 million messages.");
    expect(WORDS["pt-BR"].performance.note).toBe("Teste com 200 mil conversas simuladas e 2,44 milhões de mensagens.");
  });
});

/** The element without what only a screen reader hears. */
function strip(el: Element) {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll(".sr-only").forEach((node) => node.remove());
  return copy;
}

/** What the eye reads in a result: the before and the after, the arrow between them is a drawing. */
const shown = (el: Element) => [...strip(el).children].map(text).filter(Boolean);

/* ── hydrated ──────────────────────────────────────────────────────────── */

let frames: FrameRequestCallback[];
const flush = () =>
  act(() => {
    const due = frames;
    frames = [];
    due.forEach((callback) => callback(performance.now()));
  });
const scrollTo = (y: number) => {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  window.dispatchEvent(new Event("scroll"));
  flush();
};

let root: Root | null = null;
let host: HTMLElement;

async function hydrate(locale: "en" | "pt-BR") {
  host = document.createElement("div");
  host.innerHTML = renderToString(<Race t={WORDS[locale]} locale={locale} />);
  document.body.append(host);
  const projects = document.createElement("section");
  projects.id = "projects";
  document.body.append(projects);
  // The laps, 900 px each, and the projects after them.
  const tops: Record<string, number> = { start: 0, engineering: 900, performance: 1800, projects: 2700 };
  for (const [id, top] of Object.entries(tops)) {
    const element = document.getElementById(id)!;
    element.getBoundingClientRect = () => ({ top: top - window.scrollY, height: 900, bottom: top + 900 - window.scrollY }) as DOMRect;
  }
  await act(async () => {
    root = hydrateRoot(host, <Race t={WORDS[locale]} locale={locale} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
  flush();
}

/** What race.module.css does on the first paint with JavaScript: the car waits at the start of the launch, painted (D28). */
let firstPaint: HTMLStyleElement;

beforeEach(() => {
  firstPaint = document.createElement("style");
  firstPaint.textContent = "[data-race=car] { transform: translateY(103%) }";
  document.head.append(firstPaint);
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  Object.defineProperty(window, "innerWidth", { value: 1440, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 900, configurable: true });
});

afterEach(() => {
  firstPaint.remove();
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  html.removeAttribute(MOTION_ATTR);
  html.removeAttribute(ANCHORED_ATTR);
  vi.unstubAllGlobals();
});

const lane = () => document.querySelector<HTMLElement>("[data-race=lane]")!;
const race = () => lane().closest<HTMLElement>("[data-ready]");

describe("the race, hydrated", () => {
  it("with reduced motion: the still frame at any scroll, no launch, the dial at 080", async () => {
    html.setAttribute(MOTION_ATTR, "reduce");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await hydrate("en");
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(race()).not.toBeNull();
    expect(race()!.getAttribute("data-launch")).toBe("parked");
    const still = "translate3d(calc(-50% + 0px), calc(-50% + 0px), 0) rotate(32deg) scale(1)";
    expect(lane().style.transform).toBe(still);
    for (const y of [450, 1800, 2400]) {
      scrollTo(y);
      expect(lane().style.transform).toBe(still);
      expect(document.querySelector<HTMLElement>("[data-race=flow]")!.style.opacity).toBe("0");
      expect(document.querySelector<HTMLElement>("[data-race=inspection]")!.style.transform).toBe("none");
      expect(text(document.querySelector("[data-race=speed]"))).toBe("080");
    }
    // Nothing asks for another frame once the still frame is painted.
    expect(frames).toHaveLength(0);
  });

  it("launches at the top once the car is decoded, and again on the replay, with the sound", async () => {
    const runs: Keyframe[][] = [];
    const animate = vi.fn(function (this: Element, keyframes: Keyframe[]) {
      runs.push(keyframes);
      return { cancel() {} } as unknown as Animation;
    });
    Element.prototype.animate = animate as unknown as Element["animate"];
    try {
      await hydrate("en");
      await act(async () => {
        await Promise.resolve();
      });
      expect(race()!.getAttribute("data-launch")).toBe("go");
      expect(runs[0]![0]).toMatchObject({ transform: "translateY(103%)" });
      expect(sound.launch).not.toHaveBeenCalled(); // the load is silent
      const replay = document.querySelector<HTMLButtonElement>('button[aria-label="Replay launch"]')!;
      act(() => replay.click());
      expect(runs.filter((r) => r[0]!.transform === "translateY(103%)")).toHaveLength(2);
      expect(sound.launch).toHaveBeenCalledTimes(1);
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });

  it("opened at an anchor: no launch, the dial ignores the anchor's scroll, and the car parks once it stops", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    Element.prototype.animate = vi.fn(() => ({ cancel() {} }) as unknown as Animation) as unknown as Element["animate"];
    window.history.replaceState(null, "", "#engineering");
    // The boot script's mark (src/lib/n1/anchored.ts), which hides the art before `:target` holds.
    html.setAttribute(ANCHORED_ATTR, "");
    try {
      await hydrate("en");
      await act(async () => {
        await Promise.resolve();
      });
      // The browser's smooth scroll to the section, after the scripts: the art waits for it.
      expect(race()!.hasAttribute("data-launch")).toBe(false);
      expect(html.hasAttribute(ANCHORED_ATTR)).toBe(true);
      for (const y of [120, 420, 760, 900]) {
        scrollTo(y);
        act(() => vi.advanceTimersByTime(16));
        expect(text(document.querySelector("[data-race=speed]"))).toBe("080");
      }
      expect(race()!.hasAttribute("data-launch")).toBe(false);
      act(() => vi.advanceTimersByTime(200));
      expect(race()!.getAttribute("data-launch")).toBe("parked");
      // Decided: the mark is spent, and a later visit of the home in this document starts clean.
      expect(html.hasAttribute(ANCHORED_ATTR)).toBe(false);
      expect(Element.prototype.animate).not.toHaveBeenCalled();
      flush();
      // The frame of the section, not the grid's.
      expect(lane().style.transform).not.toMatch(/rotate\(32deg\)/);
      expect(text(document.querySelector("[data-race=speed]"))).toBe("080");
    } finally {
      window.history.replaceState(null, "", "#");
      delete (Element.prototype as { animate?: unknown }).animate;
      vi.useRealTimers();
    }
  });

  it("leaves a car the CSS already launched (scripts later than 5 s) where it is", async () => {
    const late = document.createElement("style");
    // race.module.css after 5 s without `data-ready`: `--race-late` runs on the race.
    late.textContent = "div { --race-late: 1 }";
    document.head.append(late);
    Element.prototype.animate = vi.fn(() => ({ cancel() {} }) as unknown as Animation) as unknown as Element["animate"];
    try {
      await hydrate("en");
      expect(race()!.getAttribute("data-launch")).toBe("late");
      expect(Element.prototype.animate).not.toHaveBeenCalled();
    } finally {
      late.remove();
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });

  it("stops the airflow after a while with no input, and runs it again at the next one", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    try {
      await hydrate("en");
      const flow = document.querySelector<SVGElement>("[data-race=flow]")!;
      act(() => vi.advanceTimersByTime(STILL_MS - 100));
      expect(flow.hasAttribute("data-still")).toBe(false);
      act(() => vi.advanceTimersByTime(200));
      expect(flow.hasAttribute("data-still")).toBe(true);
      window.dispatchEvent(new Event("pointermove"));
      expect(flow.hasAttribute("data-still")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("follows the scroll: 0° and 1.21 past the opening, −14° and 1.49 at engineering", async () => {
    await hydrate("pt-BR");
    scrollTo(846);
    expect(lane().style.transform).toMatch(/rotate\(0deg\) scale\(1\.21\)$/);
    scrollTo(1800);
    expect(lane().style.transform).toMatch(/rotate\(-14deg\) scale\(1\.49\)$/);
  });

  it("the tunnel changes the airflow and says its value", async () => {
    await hydrate("en");
    const range = document.querySelector<HTMLInputElement>("input[type=range]")!;
    const flow = document.querySelector<SVGElement>("[data-race=flow]")!;
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(range, "360");
      range.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(range.getAttribute("aria-valuetext")).toBe("360 km/h");
    expect(text(range.closest("[data-js]")!.querySelector("output"))).toBe("360 km/h");
    expect(flow.style.getPropertyValue("--wind")).toBe("0.62s");
    expect(flow.style.strokeWidth).toBe("1.32");
  });

  it("choosing an operation presses it, says the result, and keeps the same buttons", async () => {
    await hydrate("pt-BR");
    const chips = [...document.querySelectorAll<HTMLButtonElement>("#performance [role=group] button")];
    act(() => chips[2]!.click());
    const again = [...document.querySelectorAll<HTMLButtonElement>("#performance [role=group] button")];
    expect(again).toEqual(chips);
    expect(again.map((chip) => chip.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
    const result = document.querySelector("#performance [aria-live=polite]")!;
    expect(text(result)).toBe("Tempo de espera, antes 3.416 ms depois 0,2 ms");
    expect(shown(result)).toEqual(["3.416 ms", "0,2 ms"]);
  });

  it("brings the result line in again as the bar shrinks, and animates nothing with reduced motion", async () => {
    const targets: Element[] = [];
    Element.prototype.animate = vi.fn(function (this: Element) {
      targets.push(this);
      return { cancel() {} } as unknown as Animation;
    }) as unknown as Element["animate"];
    try {
      await hydrate("en");
      targets.length = 0; // the launch
      const chips = () => [...document.querySelectorAll<HTMLButtonElement>("#performance [role=group] button")];
      act(() => chips()[1]!.click());
      const result = document.querySelector("#performance [aria-live=polite]")!;
      expect(targets).toContain(result);
      expect(targets.some((target) => target.tagName === "I")).toBe(true);
      html.setAttribute(MOTION_ATTR, "reduce");
      targets.length = 0;
      act(() => chips()[2]!.click());
      expect(targets).toEqual([]);
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });
});
