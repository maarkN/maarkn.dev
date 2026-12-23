import type { NextConfig } from "next";
import path from "node:path";

/** `YYYY.MM` of this build, shown by the terminal's `neofetch` as the "os" version. */
const buildDate = new Date().toISOString().slice(0, 7).replace("-", ".");

/**
 * The part of the CSP we can enforce today without risking a blank page: it
 * only locks down vectors the app never uses (no plugins, no `<base>` rewrite,
 * no cross-origin form posts) plus `frame-ancestors`, which is the modern
 * replacement for `X-Frame-Options` and is honoured by every browser we target
 * (see `browserslist` in package.json).
 *
 * Deliberately has NO `default-src`: an enforcing `default-src` would need the
 * script/style allowances discussed below, and half a policy that blocks the
 * site is worse than none.
 */
const CSP_ENFORCED = [
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join("; ");

/**
 * The policy we *want*, shipped as `Content-Security-Policy-Report-Only` so the
 * browser reports violations instead of breaking the page.
 *
 * Why it is not enforcing yet — two known blockers, both of which will show up
 * in the violation reports until they are fixed:
 *
 *  1. `script-src 'self'` — `src/app/[lang]/layout.tsx` renders the boot
 *     script (`themeBootScript`: the CLI version's palette, the site's reduced
 *     motion, the browser's bar and the mark of a load at a section) as one
 *     inline `<script>`, so the first
 *     paint is already right; the backoffice's layout does the same with its
 *     theme.
 *     Enforcing this needs a per-request nonce, which in Next means adding a
 *     `middleware.ts` that generates the nonce and rewrites the CSP header on
 *     every request. This repo has no middleware today, so that is a change of
 *     its own — not a drive-by in a headers pass. (The `application/ld+json`
 *     block in the same file is *not* a blocker: CSP does not apply to
 *     non-executable script types.) The alternative, `'unsafe-inline'`, would
 *     make `script-src` decorative, so it is not used here.
 *  2. `style-src 'self'` — every page's CSS is inlined in the HTML as
 *     `<style>` elements (`experimental.inlineCss` below, D29), and Radix UI
 *     (admin) and Sonner (toasts) set inline `style` attributes and inject
 *     `<style>` elements at runtime. The report-only policy reports them all.
 *     Enforcing it needs the same nonce plumbing (Next puts the request's
 *     nonce on the `<style>` elements it inlines), or `'unsafe-inline'`
 *     scoped to styles.
 *
 * `img-src` keeps a broad `https:` on purpose: blog posts are raw Ghost HTML
 * (`src/app/[lang]/(site)/blog/[slug]/page.tsx`) and the Ghost host comes from
 * the runtime `GHOST_URL` env var, while `headers()` is baked into the build
 * manifest at build time — the host simply is not known here.
 *
 * There is no `report-to`/`report-uri` endpoint, so violations land in the
 * browser console only. That is enough to drive the nonce work; wire a
 * collector before relying on it in production.
 */
const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  // The OpenAI call lives in the route handler (src/app/api/chat/route.ts), so
  // the browser only ever talks to this origin.
  "connect-src 'self'",
  "media-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
].join("; ");

/**
 * HSTS lives here rather than at the edge: Cloudflare terminates TLS in
 * production (Traefik on a Docker host), but the header has to reach the
 * browser either way and the app is the only thing served on the domain.
 * Keeping it in code means it is version-controlled and unit-tested instead of
 * hiding in a zone setting or a container label.
 *
 * No `includeSubDomains` and no `preload` on purpose: both are effectively
 * irreversible for the whole apex domain, and any subdomain that is ever served
 * without valid TLS (a staging box, the optional Traefik dashboard) would become
 * unreachable. Add them only after every subdomain is known-good on HTTPS.
 *
 * Only emitted for production builds so `next dev` over http://localhost never
 * pins the loopback origin.
 */
const HSTS = "max-age=31536000";

/**
 * Short links for Claude Remote (https://github.com/maarkN/claude-remote).
 * `curl -fsSL https://maarkn.dev/claude-remote/install.sh | bash` follows the
 * redirect to the installer on the repo's `main`, so the script has a single
 * source of truth. Temporary (307) on purpose: the target can move without
 * clients having cached the old one. `redirects()` runs before `src/proxy.ts`,
 * so `/claude-remote` is never rewritten to a locale. Exported for
 * `src/lib/redirects.test.ts`.
 */
export const shortLinks = [
  {
    source: "/claude-remote/install.sh",
    destination:
      "https://raw.githubusercontent.com/maarkN/claude-remote/main/install.sh",
    permanent: false,
  },
  {
    source: "/claude-remote/install.ps1",
    destination:
      "https://raw.githubusercontent.com/maarkN/claude-remote/main/install.ps1",
    permanent: false,
  },
  {
    source: "/claude-remote",
    destination: "https://github.com/maarkN/claude-remote",
    permanent: false,
  },
];

type Rewrite = NonNullable<Extract<Awaited<ReturnType<NonNullable<NextConfig["rewrites"]>>>, { beforeFiles?: unknown }>["beforeFiles"]>[number];

/**
 * The dossier opens as a panel from the list and from the board, and from
 * nowhere else (spec application-dossier). The panel is the intercepted route
 * `src/app/admin/applications/@panel/(.)[id]`, and the rewrite Next makes for
 * it takes, on a client navigation from ANY screen of the applications (the
 * `Next-Url` header the router sends), every address one segment below them:
 * `[id]` matches `board` and `new` too, which opened a dossier called "board"
 * or "new" (a 404) over the list, and the way back to a dossier from its own
 * form opened the panel over the form.
 *
 * Next puts its rewrite after these and goes on through every `beforeFiles`
 * rewrite after one matches, so a rewrite to the same address would not stop
 * it. These send the navigations that must not open the panel one segment
 * further, to `…/_page` (never a route: a `_` folder is private), where Next's
 * rewrite does not reach; after the static files, the `afterFiles` one brings
 * them back to their page. Only the path moves: the headers, which Next checks
 * the request's `_rsc` against, stay as the router sent them. A load of the
 * address sends no `Next-Url` and never comes here. Exported for
 * `src/lib/dossier-panel-scope.test.ts`; `admin:caminhos` in
 * `scripts/e2e-admin.mjs` clicks through it.
 */
export const dossierPanelScope: { beforeFiles: Rewrite[]; afterFiles: Rewrite[] } = {
  beforeFiles: [
    {
      // The board and the new application's form are screens, from anywhere.
      source: "/admin/applications/:segment(board|new)",
      has: [{ type: "header", key: "next-url" }],
      destination: "/admin/applications/:segment/_page",
    },
    {
      // A dossier is its page when the navigation starts anywhere else among the applications.
      source: "/admin/applications/:segment",
      has: [{ type: "header", key: "next-url", value: "/admin/applications/.+" }],
      missing: [{ type: "header", key: "next-url", value: "/admin/applications/board" }],
      destination: "/admin/applications/:segment/_page",
    },
  ],
  afterFiles: [{ source: "/admin/applications/:segment/_page", destination: "/admin/applications/:segment" }],
};

/**
 * Sent on every response. Exported for `src/lib/security-headers.test.ts`.
 */
export const securityHeaders: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Redundant with `frame-ancestors 'none'` above, kept for old crawlers/proxies.
  { key: "X-Frame-Options", value: "DENY" },
  // Lean allow-list: the site asks for none of these APIs.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Content-Security-Policy", value: CSP_ENFORCED },
  { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: HSTS }]
    : []),
];

/**
 * `*.dev.tsx` are internal pages (today only `/[lang]/holo`, the hologram
 * reference). They are routes in `next dev` and in a build that asks for them
 * with `HOLO_REFERENCE=1`; in every other build they are not routes at all, so
 * production ships neither the page nor its code. Exported for
 * `src/lib/dev-pages.test.ts`.
 */
export function pageExtensions(env: {
  NODE_ENV?: string;
  HOLO_REFERENCE?: string;
}): string[] {
  const internal = env.NODE_ENV === "development" || env.HOLO_REFERENCE === "1";
  return [...(internal ? ["dev.tsx"] : []), "tsx", "ts", "jsx", "js"];
}

/**
 * Keeps every response out of Cloudflare's cache except the content-hashed files
 * and the optimized images.
 * The zone's cache rule stores whatever the origin allows, and Next allows a year
 * for static pages (`s-maxage=31536000`) and serves revalidated ones stale. After
 * a deploy that HTML, and the `?_rsc=` navigation data, still points at the
 * previous build's scripts, which 404 once they leave the cache.
 *
 * `Cloudflare-CDN-Cache-Control` is read by Cloudflare only and never forwarded,
 * and it wins over `Cache-Control` there, so the browser keeps what Next sends.
 * `/_next/static` is excluded because its names change with their content: without
 * the exclusion every visit would fetch every script from the origin.
 * `/_next/image` is excluded because an optimized image points at no script and
 * expires in 4 h (`minimumCacheTTL`). See DEPLOY.md, "CDN cache"; `src/lib/cdn-cache.test.ts`
 * checks it through `headers()`, as `next start` applies it.
 */
const cdnCacheRule = {
  source: "/((?!_next/static|_next/image).*)",
  headers: [{ key: "Cloudflare-CDN-Cache-Control", value: "no-store" }],
};

const nextConfig: NextConfig = {
  pageExtensions: pageExtensions(process.env),
  // Self-host build: emit a standalone server bundle for the Docker image.
  output: "standalone",
  // Don't advertise the framework (and, via package.json, its exact version).
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_BUILD_DATE: buildDate,
  },
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
  images: {
    remotePatterns: [],
  },
  typescript: {
    // The Docker build sets SKIP_TYPECHECK=1 (see Dockerfile). The type check is
    // not skipped, it is MOVED: the `ci` job in .github/workflows/deploy.yml runs
    // this same `next build` with the check on, and `deploy` has `needs: ci`, so
    // no image reaches production without passing it. Running it twice is what
    // broke the deploy of 2026-09-20, when the droplet built the images: there
    // the check took 2.9 min before the backoffice landed, and after it the
    // process was OOM-killed 22 min in (`failed to execute bake: signal:
    // killed`), while the GitHub runner does the same check in ~6 s.
    // Never set SKIP_TYPECHECK anywhere a type check has not already run.
    ignoreBuildErrors: process.env.SKIP_TYPECHECK === "1",
  },
  experimental: {
    // Tree-shake barrel imports from these heavy packages (smaller client JS).
    optimizePackageImports: ["lucide-react"],
    // CSS by route, not one sheet for everything. With the default merging,
    // a CSS module that the backoffice and the site both import (N1's card in
    // the project preview, the technology logos) pulled the backoffice's
    // sheet, the old holo primitives included, into every page of the site:
    // 186 kB of render-blocking CSS on the home, against 117 kB with `graph`,
    // and with `inlineCss` (below) that CSS would go in every page's HTML.
    // `node scripts/e2e-site.mjs --only "n1-páginas:sem holograma"` checks it.
    cssChunking: "graph",
    // The CSS goes in the HTML as `<style>` elements, with no stylesheet to
    // wait for: the home's first paint, the launch car its LCP, no longer
    // waits for 8 render-blocking requests (D29, with `display: "block"` in
    // n1-fonts.ts; the measures are in openspec/changes/n1-redesign/design.md,
    // "LCP da home"). Global: the backoffice and the CLI version get it too,
    // and only a production build does it (`next dev` keeps the links). The
    // cost: the CSS is sent again with every HTML, never cached apart, and on
    // a first load it goes twice, in the `<style>` elements and in the RSC
    // payload. A client navigation brings the CSS the next page lacks, in
    // `<style>` elements from the RSC payload (prefetched or not) or, for some
    // routes, as stylesheets. `node scripts/e2e-site.mjs --only "n1:css em
    // linha"` checks it.
    inlineCss: true,
    // With the CSS inlined, a segment's prefetch data carries the text of its
    // CSS too. The `[slug]` segment of an experience (its not-found, with the
    // inner pages' cover) is about 2.06 kB gzip, and the slug alone put it on
    // either side of the default 2,048 bytes up to which Next folds a segment
    // into its child's prefetch. Next decides per page, the router reuses the
    // decision it learned from one experience for all of them, and the
    // career's prefetches asked for files that did not exist (404 in the
    // console). At 4,096 every experience folds it the same way; the parent
    // segments of the site are under 0.5 kB or over 5.9 kB. Not `false`:
    // without inlining, the route the first load learned keeps its `#hash`,
    // and a link back to that page writes it into the address again
    // (`career-anchor:`).
    prefetchInlining: { maxSize: 4096 },
    serverActions: {
      // The sent document (a PDF of up to 3 MB, `SENT_DOCUMENT_MAX_BYTES`) is
      // attached from the dossier by a Server Action, and the multipart body
      // adds its boundaries to the file. The default is 1 MB; the screen
      // refuses a file over 3 MB before sending it. The limit is every Server
      // Action's, the ones without a session too (the site's contact form,
      // the sign-in): they read up to 4 MB before refusing.
      bodySizeLimit: "4mb",
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }, cdnCacheRule];
  },
  async redirects() {
    return shortLinks;
  },
  async rewrites() {
    return dossierPanelScope;
  },
};

export default nextConfig;
