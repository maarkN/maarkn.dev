import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { experienceLines } from "./listings";

const ITEMS = ["acme", "globex"].map((slug) => ({
  slug,
  period: "2024 to 2025",
  company: slug,
  role: "Engineer",
  summary: "What was done.",
}));
const OPTIONS = { lang: "en", readCase: "read full case" };

describe("experienceLines", () => {
  it("gives no entry an anchor: /career#<slug> is the career's own list", () => {
    expect(renderToStaticMarkup(<>{experienceLines(ITEMS, OPTIONS)}</>)).not.toMatch(/ id="/);
  });

  it("leaves where a scroll to it stops to the page, which knows what is over it", () => {
    expect(renderToStaticMarkup(<>{experienceLines(ITEMS, OPTIONS)}</>)).not.toContain("style=");
  });
});
