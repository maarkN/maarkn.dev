import { resolveRobots } from "next/dist/build/webpack/loaders/metadata/resolve-route-data";
import { describe, expect, it } from "vitest";
import robots, { BLOCKED_CRAWLERS } from "./robots";

/* The file a crawler reads, as Next writes it from `robots()`. */
const text = resolveRobots(robots());
const lines = text.split("\n").filter((line) => line.trim() !== "");

/* The directives of RFC 9309 and the two every crawler of note reads beside
   them: anything else makes Lighthouse call the file invalid. */
const KNOWN = new Set(["user-agent", "allow", "disallow", "sitemap", "host"]);

/** The rules of the group that names `agent`. */
function groupOf(agent: string): string[] {
  const start = lines.findIndex((line) => line === `User-Agent: ${agent}`);
  expect(start, `no group for ${agent}`).toBeGreaterThanOrEqual(0);
  let end = start;
  while (end < lines.length && lines[end].startsWith("User-Agent:")) end++;
  const rules: string[] = [];
  while (end < lines.length && /^(Allow|Disallow):/.test(lines[end])) rules.push(lines[end++]);
  return rules;
}

describe("robots.txt", () => {
  it("holds only directives a parser knows", () => {
    for (const line of lines) {
      const field = line.slice(0, line.indexOf(":")).toLowerCase();
      expect(KNOWN.has(field), line).toBe(true);
    }
  });

  it("lets search engines read the site, and keeps the backoffice, the API and the uploads out", () => {
    expect(groupOf("*")).toEqual(["Allow: /", "Disallow: /admin", "Disallow: /api/", "Disallow: /uploads/"]);
  });

  it("closes the whole site to every crawler on the list, each named once", () => {
    expect(new Set(BLOCKED_CRAWLERS).size).toBe(BLOCKED_CRAWLERS.length);
    for (const agent of BLOCKED_CRAWLERS) {
      expect(groupOf(agent)).toEqual(["Disallow: /"]);
    }
  });

  it("leaves the search engines off the list", () => {
    for (const engine of ["Googlebot", "Bingbot", "DuckDuckBot", "Applebot", "YandexBot"]) {
      expect(BLOCKED_CRAWLERS as readonly string[]).not.toContain(engine);
    }
  });

  it("points at the sitemap", () => {
    expect(lines).toContain("Sitemap: https://maarkn.dev/sitemap.xml");
  });
});
