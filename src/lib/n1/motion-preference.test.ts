// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { motionReduced, setMotionPreference, useReducedMotion } from "@/components/n1/kit/motion-preference";
import { themeBootScript } from "../theme-boot";
import { MOTION_KEY, resolveMotion } from "./motion-preference";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const root = document.documentElement;
let change: (() => void) | null = null;
let reduces = false;

/** The system's preference, and the listener the boot script puts on it. */
function system(reduce: boolean | null) {
  change = null;
  if (reduce === null) {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    return;
  }
  reduces = reduce;
  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return query === "(prefers-reduced-motion: reduce)" && reduces;
    },
    addEventListener: (_: string, listener: () => void) => {
      change = listener;
    },
  })) as unknown as typeof window.matchMedia;
}

/** Runs the boot script the way the parser does, in the global scope. */
function boot() {
  for (const name of root.getAttributeNames()) root.removeAttribute(name);
  (0, eval)(themeBootScript);
}

const reduced = () => root.getAttribute("data-motion") === "reduce";

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.head.innerHTML = "";
  system(false);
});

describe("resolveMotion", () => {
  it("lets a saved choice win over the system both ways, and the system decide otherwise", () => {
    expect(resolveMotion("reduce", false)).toBe("reduce");
    expect(resolveMotion("full", true)).toBe("full");
    for (const saved of [null, undefined, "", "on", "REDUCE", 1]) {
      expect(resolveMotion(saved, true)).toBe("reduce");
      expect(resolveMotion(saved, false)).toBe("full");
    }
  });
});

describe("the boot script's reduced motion", () => {
  it("first visit with the system asking for less motion: reduced at the first paint", () => {
    system(true);
    boot();
    expect(reduced()).toBe(true);
    expect(localStorage.getItem(MOTION_KEY)).toBeNull();
  });

  it("first visit without that: nothing, and the page moves", () => {
    boot();
    expect(root.hasAttribute("data-motion")).toBe(false);
  });

  it("saved `full` wins over a system that reduces, and saved `reduce` over one that does not", () => {
    system(true);
    localStorage.setItem(MOTION_KEY, "full");
    boot();
    expect(reduced()).toBe(false);
    system(false);
    localStorage.setItem(MOTION_KEY, "reduce");
    boot();
    expect(reduced()).toBe(true);
  });

  it("an invalid value: the system, without error and without rewriting it", () => {
    system(true);
    localStorage.setItem(MOTION_KEY, "slow");
    expect(boot).not.toThrow();
    expect(reduced()).toBe(true);
    expect(localStorage.getItem(MOTION_KEY)).toBe("slow");
  });

  it("blocked storage: the system, without error", () => {
    system(true);
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(boot).not.toThrow();
    expect(reduced()).toBe(true);
  });

  it("no matchMedia: the page moves, without error", () => {
    system(null);
    expect(boot).not.toThrow();
    expect(reduced()).toBe(false);
  });

  it("follows a change of the system while nothing was chosen, and stops once something is", () => {
    boot();
    reduces = true;
    change?.();
    expect(reduced()).toBe(true);
    reduces = false;
    change?.();
    expect(reduced()).toBe(false);

    localStorage.setItem(MOTION_KEY, "full");
    reduces = true;
    change?.();
    expect(reduced()).toBe(false);
  });

  it("a theme saved by the old site changes nothing", () => {
    localStorage.setItem("maarkn-site-theme", "light");
    boot();
    expect(root.hasAttribute("data-site-theme")).toBe(false);
    expect(root.hasAttribute("data-motion")).toBe(false);
  });
});

describe("the footer's choice", () => {
  it("applies at once, is kept, and wins over a later change of the system", () => {
    boot();
    setMotionPreference("reduce");
    expect(motionReduced()).toBe(true);
    expect(localStorage.getItem(MOTION_KEY)).toBe("reduce");
    reduces = false;
    change?.();
    expect(motionReduced()).toBe(true);
    setMotionPreference("full");
    expect(motionReduced()).toBe(false);
    expect(localStorage.getItem(MOTION_KEY)).toBe("full");
  });

  it("with blocked storage, lasts the visit: the system no longer moves it", () => {
    boot();
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(() => setMotionPreference("reduce")).not.toThrow();
    expect(motionReduced()).toBe(true);
    reduces = false;
    change?.();
    expect(motionReduced()).toBe(true);
  });

  it("re-renders what reads it, also when the boot script's listener changes the attribute", async () => {
    boot();
    const seen: boolean[] = [];
    function Reader() {
      seen.push(useReducedMotion());
      return null;
    }
    const host = document.createElement("div");
    const view = createRoot(host);
    await act(async () => view.render(createElement(Reader)));
    expect(seen.at(-1)).toBe(false);
    await act(async () => setMotionPreference("reduce"));
    expect(seen.at(-1)).toBe(true);
    localStorage.clear();
    root.removeAttribute("data-motion-choice");
    await act(async () => {
      reduces = false;
      change?.();
    });
    expect(seen.at(-1)).toBe(false);
    await act(async () => view.unmount());
  });
});
