import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * No listing of applications carries the file of a sent document. The file is
 * up to 3 MB; a page of 25 applications that loaded it would move 75 MB to draw
 * rows of text. What is inspected here is the QUERY each listing sends, because
 * a listing that loads the file and does not show it looks fine on screen.
 *
 * The dossier (backoffice and `get_application`) does read the sent documents,
 * and so is held to the stricter form: an explicit `select`, without `content`.
 */

type Call = { model: string; method: string; args: unknown };

const held = vi.hoisted(() => ({
  calls: [] as Call[],
  answers: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  // Every model, every method: record the arguments, answer something empty.
  db: new Proxy(
    {},
    {
      get: (_target, model) =>
        new Proxy(
          {},
          {
            get: (_t, method) => async (args: unknown) => {
              held.calls.push({ model: String(model), method: String(method), args });
              return held.answers[`${String(model)}.${String(method)}`] ?? null;
            },
          },
        ),
    },
  ),
}));

/**
 * Does this query load `content` of a sent document? It does when the relation
 * comes as `true`, through `include`, or without a `select` (then Prisma reads
 * every column), or with `content` in the `select`. A `_count` reads no column.
 */
function loadsSentContent(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (key === "_count") continue;
    if (key === "sentDocuments" || key === "sentDocument") {
      if (child === true) return true;
      if (child && typeof child === "object") {
        const spec = child as { select?: Record<string, unknown>; include?: unknown };
        if (spec.include || !spec.select || spec.select.content) return true;
      }
    }
    if (loadsSentContent(child)) return true;
  }
  return false;
}

const applicationQueries = () => held.calls.filter((call) => call.model === "application");

beforeEach(() => {
  held.calls = [];
  held.answers = {
    "application.count": 1,
    "application.findMany": [],
    "application.groupBy": [{ stage: "applied", _count: { _all: 1 } }],
  };
});

describe("loadsSentContent", () => {
  it.each([
    [{ include: { sentDocuments: true } }, true],
    [{ select: { sentDocuments: { orderBy: { sentAt: "desc" } } } }, true],
    [{ select: { sentDocuments: { select: { id: true, content: true } } } }, true],
    [{ select: { sentDocuments: { select: { id: true, fileName: true } } } }, false],
    [{ select: { _count: { select: { sentDocuments: true } } } }, false],
    [{ select: { id: true } }, false],
  ])("%j -> %s", (query, expected) => {
    expect(loadsSentContent(query)).toBe(expected);
  });
});

describe("the listings of applications", () => {
  it("the backoffice list does not load the file", async () => {
    const { listApplications, EMPTY_APPLICATION_FILTERS } = await import("@/lib/applications-query");
    await listApplications({ filters: EMPTY_APPLICATION_FILTERS, page: 1 });
    expect(applicationQueries().map((call) => call.method)).toContain("findMany");
    for (const call of applicationQueries()) expect(loadsSentContent(call.args), call.method).toBe(false);
  });

  it("the backoffice list counts the sent documents, for the delete dialog", async () => {
    const { listApplications, EMPTY_APPLICATION_FILTERS } = await import("@/lib/applications-query");
    await listApplications({ filters: EMPTY_APPLICATION_FILTERS, page: 1 });
    const findMany = applicationQueries().find((call) => call.method === "findMany")!;
    const select = (findMany.args as { select: { _count: { select: Record<string, unknown> } } }).select;
    expect(select._count.select.sentDocuments).toBe(true);
  });

  it("the board does not load the file", async () => {
    const { loadKanbanBoard } = await import("./board/board-data");
    await loadKanbanBoard(await (await import("@/lib/applications-query")).EMPTY_APPLICATION_FILTERS);
    expect(applicationQueries().map((call) => call.method)).toContain("findMany");
    for (const call of applicationQueries()) expect(loadsSentContent(call.args), call.method).toBe(false);
  });

  it("list_applications of the MCP does not load the file", async () => {
    const { MCP_TOOLS_BY_NAME } = await import("@/lib/mcp/tools");
    const tool = MCP_TOOLS_BY_NAME.get("list_applications")!;
    await tool.handler({ orderBy: "recent", limit: 25, offset: 0 }, {} as never);
    expect(applicationQueries().map((call) => call.method)).toContain("findMany");
    for (const call of applicationQueries()) expect(loadsSentContent(call.args), call.method).toBe(false);
  });
});

describe("the dossier", () => {
  it("the backoffice dossier reads the sent documents' metadata, not the file", async () => {
    const { getApplicationDossier } = await import("./[id]/dossier");
    await getApplicationDossier("app_1");
    const [call] = applicationQueries();
    const select = (call.args as { select: { sentDocuments?: { select: Record<string, unknown> } } }).select;
    expect(Object.keys(select.sentDocuments!.select).sort()).toEqual(
      ["createdAt", "fileName", "id", "kind", "sentAt", "sha256", "sizeBytes"],
    );
    expect(loadsSentContent(call.args)).toBe(false);
  });

  it("get_application of the MCP reads the metadata, not the file", async () => {
    held.answers["application.findUnique"] = null;
    const { MCP_TOOLS_BY_NAME } = await import("@/lib/mcp/tools");
    const tool = MCP_TOOLS_BY_NAME.get("get_application")!;
    await tool
      .handler({ folderName: "acme", includeDocumentContent: true, includeEvents: true, maxEvents: 50 }, {} as never)
      .catch(() => {}); // no such application here: only the query matters
    const [call] = applicationQueries();
    expect((call.args as { include: Record<string, unknown> }).include.sentDocuments).toBeDefined();
    expect(loadsSentContent(call.args)).toBe(false);
  });
});
