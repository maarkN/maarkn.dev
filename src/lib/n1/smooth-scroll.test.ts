// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { themeBootScript } from "../theme-boot";
import { SMOOTH_ATTR, smoothBootScript } from "./smooth-scroll";

const root = () => document.documentElement;
const uncommented = (file: string) => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

afterEach(() => {
  root().removeAttribute(SMOOTH_ATTR);
  vi.restoreAllMocks();
});

describe("smooth scrolling on an N1 page", () => {
  it("starts one frame after the load, never during it: a reload's position and an address's section are instant", () => {
    expect(themeBootScript).toContain(smoothBootScript);
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => frames.push(callback));
    vi.spyOn(document, "readyState", "get").mockReturnValue("interactive");
    (0, eval)(smoothBootScript);
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(false);
    window.dispatchEvent(new Event("load"));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(false);
    frames.forEach((frame) => frame(0));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(true);
  });

  it("starts at the next frame when the script runs after the load", () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => frames.push(callback));
    vi.spyOn(document, "readyState", "get").mockReturnValue("complete");
    (0, eval)(smoothBootScript);
    frames.forEach((frame) => frame(0));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(true);
  });

  it("leaves on going back or forward, so the browser puts the page where it was at once, and returns with the next press", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    vi.spyOn(document, "readyState", "get").mockReturnValue("complete");
    (0, eval)(smoothBootScript);
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(true);
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(false);
    window.dispatchEvent(new Event("scroll"));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(false);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(true);
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.dispatchEvent(new Event("pointerdown"));
    expect(root().hasAttribute(SMOOTH_ATTR)).toBe(true);
  });

  it("is the mark's, and reduced motion's, in the CSS: the document is never smooth from its first frame", () => {
    const n1 = uncommented("src/app/n1.css");
    expect(n1).toMatch(
      /:root\[data-n1-smooth\]:not\(\[data-motion="reduce"\]\):has\(\.n1-root:not\(\.n1-island\)\) \{\s*scroll-behavior: smooth;/,
    );
    // The rule of every other document (the backoffice, the CLI version) leaves an N1 page alone.
    const globals = uncommented("src/app/globals.css");
    const smooth = globals.split("}").filter((rule) => /scroll-behavior: smooth/.test(rule));
    expect(smooth).toHaveLength(1);
    expect(smooth[0]).toMatch(/:where\(html:not\(:has\(\.n1-root:not\(\.n1-island\)\)\)\) \{\s*scroll-behavior: smooth;/);
  });
});
