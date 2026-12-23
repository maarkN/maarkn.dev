// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { observeReveal } from "./reveal";
import { measure, registerScene, requestScene } from "./scene";

/** A requestAnimationFrame that runs only when the test says so. */
let frames: Map<number, FrameRequestCallback>;
let serial: number;
let clock: number;
const flush = () => {
  const due = [...frames.values()];
  frames.clear();
  clock += 16;
  due.forEach((callback) => callback(clock));
  return due.length;
};

/** An IntersectionObserver the test drives. */
type Watcher = { callback: IntersectionObserverCallback; targets: Set<Element> };
let watchers: Watcher[];
const intersect = (target: Element, isIntersecting: boolean) => {
  for (const watcher of watchers) {
    if (watcher.targets.has(target))
      watcher.callback([{ target, isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
  }
};

let hidden = false;
const stops: (() => void)[] = [];
const html = document.documentElement;

beforeEach(() => {
  frames = new Map();
  serial = 0;
  clock = 1000;
  watchers = [];
  hidden = false;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++serial, callback);
    return serial;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      watcher: Watcher;
      constructor(callback: IntersectionObserverCallback) {
        this.watcher = { callback, targets: new Set() };
        watchers.push(this.watcher);
      }
      observe(target: Element) {
        this.watcher.targets.add(target);
      }
      unobserve(target: Element) {
        this.watcher.targets.delete(target);
      }
      disconnect() {
        this.watcher.targets.clear();
      }
    },
  );
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  html.removeAttribute("data-motion");
});

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const scene = (write: () => boolean | void = () => {}, element?: Element) => {
  const log: string[] = [];
  stops.push(
    registerScene({
      element,
      read: () => log.push("read"),
      write: () => {
        log.push("write");
        return write();
      },
    }),
  );
  return log;
};

describe("the scheduler", () => {
  it("paints once when a scene comes, and then nothing until something asks", () => {
    const log = scene();
    expect(flush()).toBe(1);
    expect(log).toEqual(["read", "write"]);
    expect(flush()).toBe(0);
    expect(log).toHaveLength(2);
  });

  it("runs one frame for any number of requests, every read before any write", () => {
    const order: string[] = [];
    for (const name of ["a", "b"]) {
      stops.push(registerScene({ read: () => order.push(`read ${name}`), write: () => void order.push(`write ${name}`) }));
    }
    flush();
    order.length = 0;
    requestScene();
    requestScene();
    window.dispatchEvent(new Event("scroll"));
    expect(frames.size).toBe(1);
    flush();
    expect(order).toEqual(["read a", "read b", "write a", "write b"]);
  });

  it("keeps painting while a scene asks, and stops when it settles", () => {
    let left = 3;
    const log = scene(() => --left > 0);
    let count = 0;
    while (flush()) count++;
    expect(count).toBe(3);
    expect(log.filter((entry) => entry === "write")).toHaveLength(3);
  });

  it("paints the still frame once with reduced motion, whatever the scene asks", () => {
    html.setAttribute("data-motion", "reduce");
    const log = scene(() => true);
    let count = 0;
    while (flush() && count < 10) count++;
    expect(count).toBe(1);
    expect(log).toEqual(["read", "write"]);
  });

  it("does nothing with the tab hidden, and paints again when it comes back", () => {
    const log = scene();
    flush();
    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    requestScene();
    window.dispatchEvent(new Event("scroll"));
    expect(frames.size).toBe(0);
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(flush()).toBe(1);
    expect(log).toEqual(["read", "write", "read", "write"]);
  });

  it("lets a scene with an element join only while it is near the screen", () => {
    const element = document.body.appendChild(document.createElement("section"));
    const log = scene(undefined, element);
    flush();
    expect(log).toEqual([]);
    intersect(element, true);
    expect(element.hasAttribute("data-near")).toBe(true);
    flush();
    expect(log).toEqual(["read", "write"]);
    intersect(element, false);
    expect(element.hasAttribute("data-near")).toBe(false);
    flush();
    expect(log).toHaveLength(2);
  });

  it("reads an element's box once and moves it with the scroll", () => {
    const element = document.body.appendChild(document.createElement("section"));
    const read = vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ top: 500, height: 300 } as DOMRect);
    stops.push(registerScene({ element, write: () => {} }));
    expect(measure(element)).toMatchObject({ top: 500, height: 300, bottom: 800 });
    window.scrollY = 200;
    expect(measure(element)).toMatchObject({ top: 300, height: 300 });
    expect(read).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("resize"));
    measure(element);
    expect(read).toHaveBeenCalledTimes(2);
    window.scrollY = 0;
  });

  it("forgets everything when the last scene leaves", () => {
    const stop = registerScene({ write: () => {} });
    stop();
    expect(frames.size).toBe(0);
    requestScene();
    expect(frames.size).toBe(0);
  });
});

describe("entering on scroll", () => {
  const below = () => {
    const element = document.body.appendChild(document.createElement("div"));
    element.setAttribute("data-enter", "");
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ top: 2000, height: 100 } as DOMRect);
    return element;
  };

  it("waits below the screen and shows once, when it arrives", () => {
    const element = below();
    stops.push(observeReveal(element));
    expect(element.getAttribute("data-enter")).toBe("ready");
    intersect(element, true);
    expect(element.getAttribute("data-enter")).toBe("seen");
    intersect(element, false);
    expect(element.getAttribute("data-enter")).toBe("seen");
  });

  it("shows at once when the keyboard reaches it", () => {
    const element = below();
    const link = element.appendChild(document.createElement("a"));
    link.href = "#x";
    stops.push(observeReveal(element));
    link.focus();
    expect(element.getAttribute("data-enter")).toBe("seen");
  });

  it("leaves alone what is already on screen, and everything with reduced motion", () => {
    const element = document.body.appendChild(document.createElement("div"));
    element.setAttribute("data-enter", "");
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ top: 100, height: 100 } as DOMRect);
    stops.push(observeReveal(element));
    expect(element.getAttribute("data-enter")).toBe("");
    html.setAttribute("data-motion", "reduce");
    const later = below();
    stops.push(observeReveal(later));
    expect(later.getAttribute("data-enter")).toBe("");
  });

  it("never leaves an element hidden when it stops watching", () => {
    const element = below();
    observeReveal(element)();
    expect(element.getAttribute("data-enter")).toBe("");
  });
});

describe("the one switch of reduced motion", () => {
  /** CSS of src/components/n1, without comments, by file. */
  const sheets = () =>
    (readdirSync("src/components/n1", { recursive: true }) as string[])
      .filter((file) => file.endsWith(".css"))
      .map((file) => [file, readFileSync(`src/components/n1/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")]);
  const listens = (css: string) => /prefers-reduced-motion/.test(css);

  it("is n1.css: no stylesheet of N1 reads the system's preference itself", () => {
    expect(sheets().length).toBeGreaterThan(0);
    for (const [file, css] of sheets()) expect(listens(css), file).toBe(false);
  });

  it("catches a stylesheet that would", () => {
    expect(listens("@media (prefers-reduced-motion: reduce) { .x { animation: none } }")).toBe(true);
    expect(listens(":root[data-motion=\"reduce\"] .x { animation: none }")).toBe(false);
  });
});
