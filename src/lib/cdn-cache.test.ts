import { describe, it, expect } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { modifyRouteRegex } from "next/dist/lib/redirect-status";
import nextConfig from "../../next.config";

/**
 * Guards what the CDN may store. Cloudflare caches every public response for as
 * long as the origin allows, and Next allows a year for static pages and serves
 * revalidated ones stale. After a deploy that cached HTML still points at the
 * previous build's scripts, which 404 once they leave the cache (`/en` failed to
 * hydrate for about an hour on 2026-11-26). Only the content-hashed files may stay.
 */

const CDN_HEADER = "cloudflare-cdn-cache-control";

/**
 * The headers `next start` sends for `pathname`: every rule of `headers()` whose
 * `source` matches, compiled the way the router server does
 * (`next/dist/server/lib/router-utils/filesystem.js`), the last one winning.
 */
async function headersFor(pathname: string) {
  const rules = await nextConfig.headers!();
  const sent = new Map<string, string>();
  for (const rule of rules) {
    const match = getPathMatch(rule.source, {
      strict: true,
      removeUnnamedParams: true,
      regexModifier: (regex) => modifyRouteRegex(regex),
    });
    if (!match(pathname)) continue;
    for (const { key, value } of rule.headers) sent.set(key.toLowerCase(), value);
  }
  return sent;
}

const pages = [
  "/",
  "/en",
  "/pt-BR",
  "/en/links",
  "/pt-BR/links",
  "/en/career",
  "/en/career/some-company",
  "/en/blog/some-post",
  "/en/projects",
  "/pt-BR/projects/some-project",
  "/en/links/opengraph-image",
  "/pt-BR/opengraph-image",
  "/sitemap.xml",
  "/robots.txt",
  "/favicon.ico",
  "/uploads/cover.png",
  "/admin",
  "/api/mcp",
];

// Content-hashed files, and optimized images (no script inside, 4 h TTL): DEPLOY.md, "CDN cache".
const keptInCdn = [
  "/_next/static/chunks/0a1b2c3d4e5f.js",
  "/_next/static/css/0a1b2c3d4e5f.css",
  "/_next/static/media/cascadia.0a1b2c3d.woff2",
  "/_next/static/build-id/_buildManifest.js",
  "/_next/image",
];

describe("CDN cache", () => {
  it.each(pages)("tells Cloudflare not to store %s", async (pathname) => {
    expect((await headersFor(pathname)).get(CDN_HEADER)).toBe("no-store");
  });

  it.each(keptInCdn)("lets Cloudflare keep %s", async (pathname) => {
    expect((await headersFor(pathname)).has(CDN_HEADER)).toBe(false);
  });

  it("leaves the browser's Cache-Control to Next", async () => {
    for (const pathname of [...pages, ...keptInCdn]) {
      expect((await headersFor(pathname)).has("cache-control")).toBe(false);
    }
  });

  it("does not use the header every CDN reads, nor Surrogate-Control", async () => {
    // `CDN-Cache-Control` reaches the browser through Cloudflare and any other CDN;
    // `Surrogate-Control` makes Cloudflare ignore Cache-Control altogether.
    for (const pathname of [...pages, ...keptInCdn]) {
      const sent = await headersFor(pathname);
      expect(sent.has("cdn-cache-control")).toBe(false);
      expect(sent.has("surrogate-control")).toBe(false);
    }
  });

  it("keeps the security headers on what Cloudflare keeps too", async () => {
    for (const pathname of keptInCdn) {
      expect((await headersFor(pathname)).get("x-content-type-options")).toBe("nosniff");
    }
  });
});
