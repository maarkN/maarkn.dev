import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { describe, expect, it } from "vitest";
import { generateInterceptionRoutesRewrites } from "next/dist/lib/generate-interception-routes-rewrites";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { matchHas, prepareDestination } from "next/dist/shared/lib/router/utils/prepare-destination";
import nextConfig, { dossierPanelScope } from "../../next.config";

/**
 * Where a client navigation inside the applications lands: the dossier's panel
 * or a page (spec application-dossier: the panel opens from the list and from
 * the board). It is decided by rewrites, before any page renders, so this
 * walks them the way the router server does
 * (`next/dist/server/lib/router-utils/resolve-routes.js`): every `beforeFiles`
 * rewrite in order, each one going on from the path the last one left, with
 * Next's rewrite for the intercepted route after the app's
 * (`next/dist/build/index.js`); then the static files; then the first
 * `afterFiles` rewrite that matches.
 */

const APP = new URL("../app/admin/applications/", import.meta.url);
const PANEL = "/admin/applications/(.)[id]";
const LIST = "/admin/applications";
const BOARD = "/admin/applications/board";
const NEW = "/admin/applications/new";
const DOSSIER = "/admin/applications/cmdossier1";
const EDIT = `${DOSSIER}/edit`;
/** Where the panel opens: the path Next's rewrite gives the dossier. */
const IN_PANEL = "/admin/applications/(.)cmdossier1";

/** The static pages among the applications: the ones a path is checked against before `afterFiles`. */
const STATIC = new Set([LIST, BOARD, NEW]);

type Rewrite = (typeof dossierPanelScope.beforeFiles)[number];

const compile = (rewrite: Rewrite) => ({
  ...rewrite,
  match: getPathMatch(rewrite.source, { strict: true, removeUnnamedParams: true }),
});
const interception = generateInterceptionRoutesRewrites([PANEL]).map(compile);

function land(path: string, nextUrl: string | null, rewrites: { beforeFiles: Rewrite[]; afterFiles: Rewrite[] }): string {
  const req = { headers: nextUrl === null ? {} : { "next-url": nextUrl } } as unknown as IncomingMessage;
  let pathname = path;
  const apply = (rewrite: ReturnType<typeof compile>): boolean => {
    const params = rewrite.match(pathname);
    if (!params) return false;
    const has = rewrite.has || rewrite.missing ? matchHas(req, {}, rewrite.has, rewrite.missing) : {};
    if (!has) return false;
    pathname = prepareDestination({ appendParamsToQuery: true, destination: rewrite.destination, params: { ...params, ...has }, query: {} })
      .parsedDestination.pathname!;
    return true;
  };
  for (const rewrite of [...rewrites.beforeFiles.map(compile), ...interception]) apply(rewrite);
  if (STATIC.has(pathname)) return pathname;
  for (const rewrite of rewrites.afterFiles.map(compile)) if (apply(rewrite)) break;
  return pathname;
}

const navigate = (path: string, from: string | null) => land(path, from, dossierPanelScope);

describe("the rewrites this test walks", () => {
  it("are the app's, around the intercepted route of the panel", async () => {
    expect(await nextConfig.rewrites!()).toBe(dossierPanelScope);
    expect(existsSync(new URL("@panel/(.)[id]/page.tsx", APP))).toBe(true);
    expect(["board/page.tsx", "new/page.tsx", "[id]/page.tsx"].every((page) => existsSync(new URL(page, APP)))).toBe(true);
    expect(interception.map(({ destination }) => destination)).toEqual(["/admin/applications/(.):nxtIid"]);
  });

  it("left out, let Next's rewrite open the board, the new form and a dossier from its form as the panel", () => {
    const alone = { beforeFiles: [], afterFiles: [] };
    expect(land(BOARD, LIST, alone)).toBe("/admin/applications/(.)board");
    expect(land(NEW, BOARD, alone)).toBe("/admin/applications/(.)new");
    expect(land(DOSSIER, EDIT, alone)).toBe(IN_PANEL);
  });
});

describe("a client navigation to a dossier", () => {
  it("opens the panel from the list and from the board", () => {
    expect(navigate(DOSSIER, LIST)).toBe(IN_PANEL);
    expect(navigate(DOSSIER, BOARD)).toBe(IN_PANEL);
  });

  it("opens the page from its form, the new form, another dossier and the rest of the backoffice", () => {
    for (const from of [EDIT, NEW, "/admin/applications/cmother", `${DOSSIER}/sent-documents/doc1`, "/admin", "/admin/agenda"]) {
      expect(navigate(DOSSIER, from), from).toBe(DOSSIER);
    }
  });

  it("is the page when the address is loaded", () => {
    expect(navigate(DOSSIER, null)).toBe(DOSSIER);
  });
});

describe("the board and the new application's form", () => {
  it("are those screens from anywhere, never a dossier called board or new", () => {
    for (const from of [LIST, BOARD, NEW, EDIT, DOSSIER, "/admin", null]) {
      expect(navigate(BOARD, from), String(from)).toBe(BOARD);
      expect(navigate(NEW, from), String(from)).toBe(NEW);
    }
  });
});

describe("the other addresses of the applications", () => {
  it("are left as they were", () => {
    for (const from of [LIST, BOARD, EDIT, null]) {
      expect(navigate(LIST, from)).toBe(LIST);
      expect(navigate(EDIT, from)).toBe(EDIT);
      expect(navigate(`${DOSSIER}/sent-documents/doc1`, from)).toBe(`${DOSSIER}/sent-documents/doc1`);
    }
  });
});
