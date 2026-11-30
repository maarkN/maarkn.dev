import { describe, expect, it } from "vitest";
import { buildSprite, checkLogoSvg } from "./logo-svg";

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const logo = (inside: string, root = `${NS} viewBox="0 0 24 24"`) => `<svg ${root}>${inside}</svg>\n`;
const PATH = '<path d="M0 0h24v24H0z"/>';

describe("the shape of a logo", () => {
  it("is one svg in the 24 box with paths and groups that carry no colour", () => {
    expect(checkLogoSvg(logo(PATH))).toEqual([]);
    expect(checkLogoSvg(logo(`<g transform="translate(0 1.64063) scale(0.09375)">${PATH}<path fill-rule="evenodd" d="m1 1 2 2z"/></g>`))).toEqual([]);
  });

  it.each([
    ["a script", logo(`${PATH}<script>alert(1)</script>`), "element not allowed: <script>"],
    ["a style element", logo(`<style>path{fill:red}</style>${PATH}`), "element not allowed: <style>"],
    ["a style attribute", logo('<path style="fill:red" d="M0 0z"/>'), "attribute not allowed: <path style>"],
    ["an event handler", logo(PATH, `${NS} viewBox="0 0 24 24" onload="alert(1)"`), "attribute not allowed: <svg onload>"],
    ["a colour of its own", logo('<path fill="#ff0000" d="M0 0z"/>'), "attribute not allowed: <path fill>"],
    ["a class", logo('<path class="a" d="M0 0z"/>'), "attribute not allowed: <path class>"],
    ["a link to something else", logo('<use href="https://example.com/a.svg#x"/>'), "element not allowed: <use>"],
    ["an image", logo('<image href="a.png"/>'), "element not allowed: <image>"],
    ["foreign content", logo("<foreignObject></foreignObject>"), "element not allowed: <foreignObject>"],
    ["a title, which is text", logo(`<title>Logo</title>${PATH}`), "element not allowed: <title>"],
    ["a script in the path data", logo('<path d="javascript:alert(1)"/>'), '<path d="javascript:alert(1)"> is not allowed'],
    ["a transform that is not a number", logo(`<g transform="url(#x)">${PATH}</g>`), '<g transform="url(#x)"> is not allowed'],
    ["another box", logo(PATH, `${NS} viewBox="0 0 256 256"`), '<svg viewBox="0 0 256 256"> is not allowed'],
    ["a size", logo(PATH, `${NS} viewBox="0 0 24 24" width="24"`), "attribute not allowed: <svg width>"],
  ])("refuses %s", (_, source, problem) => {
    expect(checkLogoSvg(source)).toContain(problem);
  });

  it.each([
    ["a comment", logo(`<!-- hi -->${PATH}`)],
    ["a declaration", `<?xml version="1.0"?>${logo(PATH)}`],
    ["an entity", logo('<path d="M0 0&#x7a;"/>')],
    ["text", logo(`hello${PATH}`)],
    ["a quote left open", logo('<path d="M0 0z/>')],
  ])("refuses %s, failing closed", (_, source) => {
    expect(checkLogoSvg(source).length).toBeGreaterThan(0);
  });

  it("refuses what is not one closed svg with a path", () => {
    expect(checkLogoSvg(`<g>${PATH}</g>`)).toContain("the root is <g>, not <svg>");
    expect(checkLogoSvg(logo(PATH) + logo(PATH))).toContain("2 roots, expected one <svg>");
    expect(checkLogoSvg(logo(""))).toContain("no <path>");
    expect(checkLogoSvg(`<svg ${NS} viewBox="0 0 24 24"><g>${PATH}</svg>`).length).toBeGreaterThan(0);
    expect(checkLogoSvg(logo(logo(PATH)))).toContain("an <svg> inside the logo");
    expect(checkLogoSvg(logo(PATH, 'viewBox="0 0 24 24"'))).toContain("<svg> without xmlns");
  });
});

describe("the sprite", () => {
  it("has each logo as a symbol named by its slug, in slug order, whatever order they come in", () => {
    const a = { slug: "react", source: logo('<path d="M1 1z"/>') };
    const b = { slug: "go", source: logo('<path d="M2 2z"/>') };
    const sprite = buildSprite([a, b]);
    expect(sprite).toBe(buildSprite([b, a]));
    expect(sprite).toBe(
      [
        `<svg ${NS} viewBox="0 0 24 24">`,
        '<symbol id="go" viewBox="0 0 24 24"><path d="M2 2z"/></symbol>',
        '<symbol id="react" viewBox="0 0 24 24"><path d="M1 1z"/></symbol>',
        "</svg>",
        "",
      ].join("\n"),
    );
  });
});
