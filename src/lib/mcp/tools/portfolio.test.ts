import { beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

/**
 * The tools of the public projects through the real MCP server: the SDK
 * validates the arguments and `buildMcpServer` applies scope and audit, so what
 * is asserted here is what a key sees. The drafts themselves (the database,
 * the locks, the revision against the project) are mocked here and run for
 * real in `src/lib/project-drafts-db.test.ts`.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const mocks = vi.hoisted(() => ({
  startAudit: vi.fn<(entry: unknown) => Promise<string | null>>(async () => "audit_1"),
  finishAudit: vi.fn<(id: unknown, finish: unknown) => Promise<void>>(async () => {}),
  recordDenied: vi.fn<(entry: unknown) => Promise<void>>(async () => {}),
  propose: vi.fn(),
  read: vi.fn(),
  publish: vi.fn(),
  list: vi.fn(),
  undoable: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ dbConfigured: true, db: {} }));
vi.mock("@/lib/generator", () => ({ generateApplication: vi.fn() }));
vi.mock("@/lib/mcp/audit", () => ({
  startAudit: mocks.startAudit,
  finishAudit: mocks.finishAudit,
  recordDenied: mocks.recordDenied,
}));
vi.mock("@/lib/mcp/rate-limit", () => ({ consumeToolCallBudget: async () => ({ ok: true }) }));
vi.mock("@/lib/project-drafts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/project-drafts")>()),
  proposeProjectDraft: mocks.propose,
  readProjectDraft: mocks.read,
  publishProjectDraft: mocks.publish,
  listProjectsWithDrafts: mocks.list,
  undoablePublication: mocks.undoable,
}));

const { buildMcpServer } = await import("@/lib/mcp/server");
const { MCP_SCOPES, MCP_SCOPE_LABELS, MCP_WRITE_SCOPES, hasAnyScope, parseScopes } = await import(
  "@/lib/mcp/scopes"
);
const { ProjectDraftError } = await import("@/lib/project-drafts");
const { compareDraft, contentFromColumns } = await import("@/lib/project-draft-content");

type Json = Record<string, unknown>;

const REVISION = `${"a".repeat(32)}.${"b".repeat(32)}`;
const SECRET = "texto do rascunho que a auditoria nao guarda";

const LIVE = contentFromColumns({
  name: "Demo",
  year: "2026",
  category: "web",
  status: "live",
  featured: false,
  monogram: "DM",
  accentFrom: "#4f6ef7",
  accentTo: "#22d3ee",
  stackJson: '["Go"]',
  repoUrl: null,
  demoUrl: null,
  caseUrl: null,
  sourceVisibility: "public",
  tagline: "A summary",
  taglinePt: "Um resumo",
  description: null,
  descriptionPt: null,
  role: null,
  rolePt: null,
  featuresJson: "[]",
  featuresPtJson: "[]",
  caseProblemEn: null,
  caseProblemPt: null,
  caseWorkEn: null,
  caseWorkPt: null,
  caseResultEn: null,
  caseResultPt: null,
});

function draftView(text = SECRET) {
  const content = { text: { "pt-BR": { tagline: text } } };
  return {
    slug: "demo",
    projectId: "p1",
    live: LIVE,
    draft: {
      id: "d1",
      createdBy: "mcp:test (mk_test_ab12cd34)",
      updatedBy: "mcp:test (mk_test_ab12cd34)",
      createdAt: new Date(0),
      updatedAt: new Date(0),
    },
    revision: REVISION,
    comparison: compareDraft(LIVE, content),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.startAudit.mockResolvedValue("audit_1");
  mocks.propose.mockResolvedValue({ ...draftView(), created: true, changed: true });
  mocks.read.mockResolvedValue(draftView());
  mocks.undoable.mockResolvedValue(null);
  mocks.list.mockResolvedValue([
    { slug: "demo", name: "Demo", year: "2026", category: "web", status: "live", featured: false, isNew: false, draftId: "d1" },
  ]);
  mocks.publish.mockResolvedValue({
    publicationId: "pub_1",
    projectId: "p1",
    slug: "demo",
    created: false,
    fields: ["taglinePt"],
  });
});

async function connect(scopes: string[]) {
  const server = buildMcpServer({
    auth: { apiKeyId: "key_1", name: "test", keyPrefix: "mk_test_ab12cd34", scopes, expiresAt: null } as never,
    ip: "127.0.0.1",
    userAgent: null,
  });
  const client = new Client({ name: "test", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

async function call(name: string, args: Json, scopes: string[] = ["portfolio:write"]) {
  const { client, close } = await connect(scopes);
  try {
    const result = await client.callTool({ name, arguments: args });
    return {
      isError: result.isError === true,
      text: (result.content as { text: string }[]).map((block) => block.text).join(""),
      json: (result.structuredContent ?? {}) as Json,
    };
  } finally {
    await close();
  }
}

const ARGS: Record<string, Json> = {
  list_projects: {},
  get_project: { slug: "demo" },
  upsert_project_draft: { slug: "demo", taglinePt: "novo" },
  publish_project_draft: { slug: "demo", revisao: REVISION },
};

describe("the two scopes", () => {
  it("exist, are write scopes, and neither one grants the other", () => {
    expect(MCP_SCOPES).toEqual(expect.arrayContaining(["portfolio:write", "portfolio:publish"]));
    expect(MCP_WRITE_SCOPES).toEqual(expect.arrayContaining(["portfolio:write", "portfolio:publish"]));
    expect(MCP_SCOPE_LABELS["portfolio:publish"]).toMatch(/separada/);
    expect(parseScopes(["portfolio:write", "portfolio:publish", "portfolio:*"])).toEqual([
      "portfolio:write",
      "portfolio:publish",
    ]);
    expect(hasAnyScope(["portfolio:write"], ["portfolio:publish"])).toBe(false);
    expect(hasAnyScope(["portfolio:publish"], ["portfolio:write"])).toBe(false);
  });

  const KEYS: Record<string, string[]> = {
    "portfolio:write": ["portfolio:write"],
    "portfolio:publish": ["portfolio:publish"],
    both: ["portfolio:write", "portfolio:publish"],
    "content:write and content:read": ["content:write", "content:read"],
  };
  const ALLOWED: Record<string, string[]> = {
    list_projects: ["portfolio:write", "both"],
    get_project: ["portfolio:write", "both"],
    upsert_project_draft: ["portfolio:write", "both"],
    publish_project_draft: ["portfolio:publish", "both"],
  };

  for (const [tool, allowed] of Object.entries(ALLOWED)) {
    for (const [key, scopes] of Object.entries(KEYS)) {
      const ok = allowed.includes(key);
      it(`${tool} with a key of ${key}: ${ok ? "runs" : "refused and audited"}`, async () => {
        const result = await call(tool, ARGS[tool], scopes);
        if (ok) {
          expect(result.isError, result.text).toBe(false);
          expect(mocks.recordDenied).not.toHaveBeenCalled();
        } else {
          expect(result.isError).toBe(true);
          expect(result.text).toContain("Escopo insuficiente");
          expect(mocks.recordDenied).toHaveBeenCalledWith(
            expect.objectContaining({ tool, reason: "missing_scope", apiKeyId: "key_1" }),
          );
          expect(mocks.propose).not.toHaveBeenCalled();
          expect(mocks.publish).not.toHaveBeenCalled();
        }
      });
    }
  }

  it("whoami of a daily key lists the three tools of drafts and not the one that publishes", async () => {
    const result = await call("whoami", {}, ["portfolio:write"]);
    expect(result.json.toolsPermitidas).toEqual(["whoami", "list_projects", "get_project", "upsert_project_draft"]);
  });
});

describe("the annotations a client reads", () => {
  it("mark publishing as destructive, and the rest as safe to repeat", async () => {
    const { client, close } = await connect(["portfolio:write"]);
    try {
      const { tools } = await client.listTools();
      const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool.annotations]));
      expect(byName.publish_project_draft).toMatchObject({ destructiveHint: true, readOnlyHint: false });
      expect(byName.upsert_project_draft).toMatchObject({ idempotentHint: true, readOnlyHint: false });
      expect(byName.upsert_project_draft?.destructiveHint).toBeUndefined();
      expect(byName.list_projects).toMatchObject({ readOnlyHint: true });
      expect(byName.get_project).toMatchObject({ readOnlyHint: true });
    } finally {
      await close();
    }
  });
});

describe("upsert_project_draft", () => {
  it("proposes per language, as the key that called", async () => {
    const result = await call("upsert_project_draft", { slug: "demo", taglinePt: " novo ", featuresEn: ["a"] });
    expect(result.isError, result.text).toBe(false);
    expect(mocks.propose).toHaveBeenCalledWith(
      { slug: "demo", isNew: false, proposal: { text: { "pt-BR": { tagline: "novo" }, en: { features: ["a"] } } } },
      { label: "mcp:test (mk_test_ab12cd34)", apiKeyId: "key_1", auditId: "audit_1" },
    );
    expect(result.json).toMatchObject({ revisao: REVISION, temDiferenca: true, alterados: ["taglinePt"] });
    expect(result.json.aviso).toContain("Nada foi publicado");
  });

  it.each([
    ["demoUrl", "javascript:alert(1)"],
    ["repoUrl", "data:text/html,<b>x</b>"],
    ["caseUrl", "ftp://example.com"],
    ["category", "games"],
    ["status", "beta"],
  ])("refuses %s = %s, naming the field", async (field, value) => {
    const result = await call("upsert_project_draft", { slug: "demo", [field]: value });
    expect(result.isError).toBe(true);
    expect(result.text).toContain(field);
    expect(mocks.propose).not.toHaveBeenCalled();
  });

  it("refuses a project that does not exist, with the reason in the audit", async () => {
    mocks.propose.mockRejectedValue(
      new ProjectDraftError("project_not_found", "Nenhum projeto com slug 'ghost'. Para propor um projeto novo, diga que ele é novo."),
    );
    const result = await call("upsert_project_draft", { slug: "ghost", taglinePt: "x" });
    expect(result).toMatchObject({ isError: true, text: expect.stringContaining("Nenhum projeto") });
    expect(mocks.finishAudit).toHaveBeenCalledWith("audit_1", expect.objectContaining({ reason: "invalid_arguments" }));
  });

  it("refuses a proposal without any field", async () => {
    const result = await call("upsert_project_draft", { slug: "demo" });
    expect(result.isError).toBe(true);
    expect(mocks.propose).not.toHaveBeenCalled();
  });
});

describe("publish_project_draft", () => {
  const PUBLISHER = ["portfolio:publish"];

  it.each([
    ["without a revision", { slug: "demo" }],
    ["with something that is not one", { slug: "demo", revisao: "latest" }],
  ])("refuses %s", async (_label, args) => {
    const result = await call("publish_project_draft", args, PUBLISHER);
    expect(result.isError).toBe(true);
    expect(result.text).toContain("revisao");
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("publishes the revision given, and answers with names and addresses only", async () => {
    const result = await call("publish_project_draft", { slug: "demo", revisao: REVISION.toUpperCase() }, PUBLISHER);
    expect(result.isError, result.text).toBe(false);
    expect(mocks.publish).toHaveBeenCalledWith(
      { slug: "demo", revision: REVISION },
      expect.objectContaining({ apiKeyId: "key_1", auditId: "audit_1" }),
    );
    expect(Object.keys(result.json).sort()).toEqual(
      ["camposPublicados", "criado", "desfazer", "enderecos", "publicacaoId", "publicado", "slug"].sort(),
    );
    expect(result.json.enderecos).toEqual(["/pt-BR/projects/demo", "/en/projects/demo"]);
  });

  it.each([
    ["draft_changed", "O rascunho mudou depois desta revisão."],
    ["project_changed", "O projeto no ar mudou depois desta revisão."],
  ] as const)("on %s, shows the redone comparison to the agent and keeps it out of the audit", async (code, message) => {
    mocks.publish.mockRejectedValue(new ProjectDraftError(code, message, [], draftView()));
    const result = await call("publish_project_draft", { slug: "demo", revisao: REVISION }, PUBLISHER);
    expect(result.isError).toBe(true);
    expect(result.text).toContain(message);
    expect(result.text).toContain(SECRET);
    expect(mocks.finishAudit).toHaveBeenCalledWith(
      "audit_1",
      expect.objectContaining({ status: "error", reason: "revision_conflict", result: { mensagem: message } }),
    );
    expect(JSON.stringify([mocks.startAudit.mock.calls, mocks.finishAudit.mock.calls])).not.toContain(SECRET);
  });
});

describe("get_project", () => {
  it("shows the project, its draft side by side and the revision", async () => {
    const result = await call("get_project", { slug: "demo" });
    expect(result.json).toMatchObject({
      slug: "demo",
      novo: false,
      revisao: REVISION,
      temDiferenca: true,
      enderecos: ["/pt-BR/projects/demo", "/en/projects/demo"],
      ultimaPublicacao: null,
    });
    expect((result.json.comparacao as Json[]).find((entry) => entry.chave === "taglineEn")).toMatchObject({
      situacao: "igual",
    });
  });

  it("refuses a slug with neither a project nor a draft", async () => {
    mocks.read.mockResolvedValue(null);
    const result = await call("get_project", { slug: "ghost" });
    expect(result.isError).toBe(true);
  });
});
