// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { themeBootScript } from "../theme-boot";
import { ANCHORED_ATTR, anchoredBootScript, isAnchoredHash } from "./anchored";

const root = () => document.documentElement;

afterEach(() => {
  root().removeAttribute(ANCHORED_ATTR);
  window.history.replaceState(null, "", "/");
});

describe("a load at a section of the home", () => {
  it("is any fragment but the opening's own", () => {
    expect(isAnchoredHash("#engineering")).toBe(true);
    expect(isAnchoredHash("#cases")).toBe(true);
    expect(isAnchoredHash("#start")).toBe(false);
    expect(isAnchoredHash("")).toBe(false);
  });

  it("is marked on <html> by the boot script, before the page's own scripts", () => {
    expect(themeBootScript).toContain(anchoredBootScript);
    for (const [hash, marked] of [
      ["#engineering", true],
      ["#start", false],
      ["", false],
    ] as const) {
      root().removeAttribute(ANCHORED_ATTR);
      window.history.replaceState(null, "", `/pt-BR${hash}`);
      (0, eval)(anchoredBootScript);
      expect(root().hasAttribute(ANCHORED_ATTR), hash || "no hash").toBe(marked);
    }
  });
});
