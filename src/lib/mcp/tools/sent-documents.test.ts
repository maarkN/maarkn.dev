import { beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createHash } from "node:crypto";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { PNG_BYTES, pdfBytes, toBase64 } from "@/lib/mcp/test/pdf";

/**
 * The sent document through the real MCP server: the SDK validates the
 * arguments and `buildMcpServer` applies scope and audit, so what is asserted
 * here is what a key sees, and what the audit keeps of the call.
 */

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  startAudit: vi.fn<(entry: unknown) => Promise<string | null>>(async () => "audit_1"),
  finishAudit: vi.fn<(id: unknown, finish: unknown) => Promise<void>>(async () => {}),
  recordDenied: vi.fn<(entry: unknown) => Promise<void>>(async () => {}),
}));

vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => mocks.db[model as string] }),
}));
vi.mock("@/lib/generator", () => ({ generateApplication: vi.fn() }));
vi.mock("@/lib/mcp/audit", () => ({
  startAudit: mocks.startAudit,
  finishAudit: mocks.finishAudit,
  recordDenied: mocks.recordDenied,
}));
vi.mock("@/lib/mcp/rate-limit", () => ({
  consumeToolCallBudget: async () => ({ ok: true }),
}));

const { buildMcpServer } = await import("@/lib/mcp/server");

const WRITER = ["applications:read", "applications:write"];
const READER = ["applications:read"];

let db: FakeDb;

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.startAudit.mockResolvedValue("audit_1");
  db = createFakeDb();
  mocks.db = db as unknown as Record<string, unknown>;
  await db.application.create({ data: { folderName: "acme--engineer" } });
});

type Json = Record<string, unknown>;
type CallResult = { isError: boolean; text: string; json: Json };

async function call(name: string, args: Json, scopes: string[] = WRITER): Promise<CallResult> {
  const server = buildMcpServer({
    auth: { apiKeyId: "key_1", name: "test", keyPrefix: "mk_test_ab12cd34", scopes, expiresAt: null } as never,
    ip: "127.0.0.1",
    userAgent: null,
  });
  const client = new Client({ name: "test", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    const result = await client.callTool({ name, arguments: args });
    const text = (result.content as { text: string }[]).map((block) => block.text).join("");
    return { isError: result.isError === true, text, json: (result.structuredContent ?? {}) as Json };
  } finally {
    await client.close();
    await server.close();
  }
}

async function ok(name: string, args: Json, scopes?: string[]): Promise<Json> {
  const result = await call(name, args, scopes);
  expect(result.isError, result.text).toBe(false);
  return result.json;
}

async function refused(name: string, args: Json, scopes?: string[]): Promise<string> {
  const result = await call(name, args, scopes);
  expect(result.isError).toBe(true);
  return result.text;
}

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function attach(bytes: Uint8Array, extra: Json = {}): Json {
  return {
    folderName: "acme--engineer",
    kind: "cv",
    fileName: "curriculo-acme.pdf",
    sentAt: "2026-11-20",
    contentBase64: toBase64(bytes),
    ...extra,
  };
}

/** Everything the audit received during the test, as one string. */
function audited(): string {
  return JSON.stringify([
    mocks.startAudit.mock.calls,
    mocks.finishAudit.mock.calls,
    mocks.recordDenied.mock.calls,
  ]);
}

/** A slice of the file's base64 that no metadata could contain by chance. */
const contentProbe = (bytes: Uint8Array) => toBase64(bytes).slice(8, 72);

const sentDocs = () => db.rows.sentDocument();

// ---------------------------------------------------------------------------

describe("attach_sent_document", () => {
  it("attaches a 200 kB PDF, and the dossier lists it with name, kind, size and date", async () => {
    const pdf = pdfBytes(200 * 1024);
    const result = await ok("attach_sent_document", attach(pdf));
    expect(result.documentoEnviado).toMatchObject({
      criado: true,
      kind: "cv",
      fileName: "curriculo-acme.pdf",
      sizeBytes: 200 * 1024,
      sha256: sha(pdf),
      sentAt: "2026-11-20T00:00:00.000Z",
    });

    const dossier = await ok("get_application", { folderName: "acme--engineer" }, READER);
    expect(dossier.documentosEnviados).toEqual([
      expect.objectContaining({
        kind: "cv",
        fileName: "curriculo-acme.pdf",
        sizeBytes: 200 * 1024,
        sentAt: "2026-11-20T00:00:00.000Z",
        atual: true,
        endereco: expect.stringMatching(/^\/admin\/applications\/[^/]+\/sent-documents\/[^/]+$/),
      }),
    ]);
    expect(sentDocs()).toHaveLength(1);
  });

  it("refuses an image renamed to .pdf, explaining why, and writes nothing", async () => {
    const text = await refused("attach_sent_document", attach(PNG_BYTES));
    expect(text).toContain("não é um PDF");
    expect(sentDocs()).toHaveLength(0);
    expect(db.rows.provenance()).toHaveLength(0);
  });

  it("attaches a PDF of exactly 3 MB (3 MiB)", async () => {
    const pdf = pdfBytes(3 * 1024 * 1024);
    const result = await ok("attach_sent_document", attach(pdf));
    expect(result.documentoEnviado).toMatchObject({ criado: true, sizeBytes: 3_145_728, sha256: sha(pdf) });
    expect(sentDocs()).toHaveLength(1);
  });

  it("refuses one byte over 3 MB, saying the limit, and writes nothing", async () => {
    const text = await refused("attach_sent_document", attach(pdfBytes(3 * 1024 * 1024 + 1)));
    expect(text).toContain("o limite de um documento enviado é 3 MB");
    expect(sentDocs()).toHaveLength(0);
  });

  it("refuses content that is not base64", async () => {
    const text = await refused("attach_sent_document", attach(pdfBytes(), { contentBase64: "%PDF-1.7 not base64!" }));
    expect(text).toContain("base64");
    expect(sentDocs()).toHaveLength(0);
  });

  it("refuses a name that is not .pdf, even with PDF content", async () => {
    await refused("attach_sent_document", attach(pdfBytes(), { fileName: "curriculo.docx" }));
    expect(sentDocs()).toHaveLength(0);
  });

  it("refuses an application that does not exist, and never creates one", async () => {
    const text = await refused("attach_sent_document", attach(pdfBytes(), { folderName: "nobody" }));
    expect(text).toContain("upsert_application");
    expect(db.rows.application()).toHaveLength(1);
    expect(sentDocs()).toHaveLength(0);
  });

  it("refuses a key without applications:write, and writes nothing", async () => {
    const text = await refused("attach_sent_document", attach(pdfBytes()), READER);
    expect(text).toContain("applications:write");
    expect(sentDocs()).toHaveLength(0);
    expect(mocks.recordDenied).toHaveBeenCalledWith(expect.objectContaining({ reason: "missing_scope" }));
  });

  it("keeps one document when the same file is attached again", async () => {
    const pdf = pdfBytes(4096);
    const first = await ok("attach_sent_document", attach(pdf));
    const again = await ok("attach_sent_document", attach(pdf));

    expect(sentDocs()).toHaveLength(1);
    expect(again.documentoEnviado).toMatchObject({ criado: false, id: (first.documentoEnviado as Json).id });
    expect(again.aviso).toContain("nada foi gravado");
    // Proof of the one write, and none for the repeat.
    expect(db.rows.provenance()).toHaveLength(1);
  });

  it("does not change the document when the repeat brings other metadata", async () => {
    const pdf = pdfBytes(4096);
    await ok("attach_sent_document", attach(pdf));
    const again = await ok("attach_sent_document", attach(pdf, { kind: "cover_letter", fileName: "carta.pdf" }));

    expect(sentDocs()).toHaveLength(1);
    expect(sentDocs()[0]).toMatchObject({ kind: "cv", fileName: "curriculo-acme.pdf" });
    expect(again.aviso).toContain("kind, fileName");
  });

  it("keeps the previous CV when a second one is attached, and shows the latest as current", async () => {
    const older = pdfBytes(4096, 1);
    const newer = pdfBytes(4096, 2);
    await ok("attach_sent_document", attach(older, { sentAt: "2026-11-10", fileName: "cv-v1.pdf" }));
    await ok("attach_sent_document", attach(newer, { sentAt: "2026-11-20", fileName: "cv-v2.pdf" }));
    await ok("attach_sent_document", attach(pdfBytes(2048, 3), { kind: "cover_letter", fileName: "carta.pdf" }));

    const dossier = await ok("get_application", { folderName: "acme--engineer" }, READER);
    expect(
      (dossier.documentosEnviados as Json[]).map((doc) => [doc.kind, doc.fileName, doc.atual]),
    ).toEqual([
      ["cv", "cv-v2.pdf", true],
      ["cv", "cv-v1.pdf", false],
      ["cover_letter", "carta.pdf", true],
    ]);
    expect(sentDocs()).toHaveLength(3);
  });

  it("records the write in the provenance with metadata only", async () => {
    const pdf = pdfBytes(8192);
    await ok("attach_sent_document", attach(pdf));
    const [fact] = db.rows.provenance();
    expect(fact).toMatchObject({ entityType: "SentDocument", before: null, syncRunId: null });
    expect(fact.after).toEqual({
      applicationId: db.rows.application()[0].id,
      kind: "cv",
      fileName: "curriculo-acme.pdf",
      sizeBytes: 8192,
      sha256: sha(pdf),
      sentAt: "2026-11-20T00:00:00.000Z",
    });
  });
});

describe("the audit of attach_sent_document", () => {
  it("keeps the size and the hash of the file, never its content", async () => {
    const pdf = pdfBytes(64 * 1024);
    await ok("attach_sent_document", attach(pdf));

    expect(mocks.startAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: "attach_sent_document",
        args: expect.objectContaining({ arquivo: { bytes: 64 * 1024, sha256: sha(pdf) } }),
      }),
    );
    expect(audited()).not.toContain(contentProbe(pdf));
    expect(audited()).not.toContain("contentBase64");
  });

  it("keeps no content in the line of a refusal by scope either", async () => {
    const pdf = pdfBytes(64 * 1024);
    await refused("attach_sent_document", attach(pdf), READER);
    expect(mocks.recordDenied).toHaveBeenCalledWith(
      expect.objectContaining({ args: expect.objectContaining({ arquivo: { bytes: 64 * 1024, sha256: sha(pdf) } }) }),
    );
    expect(audited()).not.toContain(contentProbe(pdf));
  });

  it("keeps no content when the file is refused", async () => {
    await refused("attach_sent_document", attach(PNG_BYTES));
    expect(audited()).not.toContain(toBase64(PNG_BYTES));
  });
});

describe("get_application", () => {
  it("gives an agent the metadata of a sent document, never the content", async () => {
    const pdf = pdfBytes(32 * 1024);
    await ok("attach_sent_document", attach(pdf));

    for (const includeDocumentContent of [false, true]) {
      const result = await call("get_application", { folderName: "acme--engineer", includeDocumentContent }, READER);
      expect(result.isError).toBe(false);
      expect(result.text).not.toContain(contentProbe(pdf));
      const [doc] = result.json.documentosEnviados as Json[];
      expect(Object.keys(doc).sort()).toEqual(
        ["atual", "endereco", "fileName", "id", "kind", "sentAt", "sha256", "sizeBytes"].sort(),
      );
    }
  });

  it("lists no sent document when none was attached", async () => {
    const dossier = await ok("get_application", { folderName: "acme--engineer" }, READER);
    expect(dossier.documentosEnviados).toEqual([]);
  });

  it("asks the database for the metadata only", async () => {
    const spy = vi.spyOn(db.application, "findUnique");
    await ok("get_application", { folderName: "acme--engineer" }, READER);
    const include = (spy.mock.calls[0][0] as { include: Json }).include;
    const sentDocuments = include.sentDocuments as { select: Json };
    expect(sentDocuments.select).toBeDefined();
    expect(sentDocuments.select.content).toBeUndefined();
  });
});

describe("revert_sync_run over an application that received a sent document", () => {
  const SYNC = [...WRITER, "sync:write"];

  /** A closed run that created `beta--engineer` and one event of it; then a CV arrives, outside the run. */
  async function runThatCreatedTheApplication(): Promise<string> {
    const { syncRunId } = (await ok("open_sync_run", { resume: false }, SYNC)) as { syncRunId: string };
    await ok("upsert_application", { folderName: "beta--engineer", syncRunId });
    await ok("update_application_stage", { folderName: "beta--engineer", stage: "applied", syncRunId });
    await ok("close_sync_run", { syncRunId, status: "ok" }, SYNC);
    await ok("attach_sent_document", attach(pdfBytes(4096), { folderName: "beta--engineer" }));
    return syncRunId;
  }

  const run = (id: string) => db.rows.syncRun().find((row) => row.id === id)!;

  it("fails, saying the application has a sent document, and undoes nothing", async () => {
    const syncRunId = await runThatCreatedTheApplication();
    const before = JSON.stringify([db.rows.application(), db.rows.applicationEvent(), sentDocs()]);

    const text = await refused("revert_sync_run", { syncRunId, confirm: "reverter" }, SYNC);

    expect(text).toContain("'beta--engineer'");
    expect(text).toContain("1 documento enviado");
    expect(text).toContain("Nada foi desfeito");
    expect(JSON.stringify([db.rows.application(), db.rows.applicationEvent(), sentDocs()])).toBe(before);
  });

  it("does not mark the run as reverted, so it is not taken for undone", async () => {
    const syncRunId = await runThatCreatedTheApplication();
    await refused("revert_sync_run", { syncRunId, confirm: "reverter" }, SYNC);

    expect(run(syncRunId).status).toBe("ok");
    expect(run(syncRunId).revertedAt ?? null).toBeNull();
    // Asked again, it answers the same reason, not "already reverted".
    expect(await refused("revert_sync_run", { syncRunId, confirm: "reverter" }, SYNC)).toContain("documento enviado");
  });

  it("says so in the dry run too", async () => {
    const syncRunId = await runThatCreatedTheApplication();
    const plan = await ok("revert_sync_run", { syncRunId, confirm: "reverter", dryRun: true }, SYNC);

    expect((plan.plano as Json).bloqueios).toEqual([
      { folderName: "beta--engineer", applicationId: expect.any(String), documentosEnviados: 1 },
    ]);
    expect(plan.instrucao).toContain("documento enviado");
  });

  it("when the document arrives during the revert, the run is not marked as reverted either", async () => {
    const syncRunId = await runThatCreatedTheApplication();
    // The check before the revert sees no document; the delete then meets one.
    vi.spyOn(db.sentDocument, "findMany").mockImplementationOnce(async () => []);

    const result = await ok("revert_sync_run", { syncRunId, confirm: "reverter" }, SYNC);

    expect(result.falhas).toEqual([
      expect.objectContaining({ entityType: "Application", erro: expect.stringContaining("documento enviado") }),
    ]);
    expect(result.instrucao).toContain("nao foi marcada como revertida");
    expect(run(syncRunId).status).toBe("ok");
    expect(db.rows.application().map((row) => row.folderName)).toContain("beta--engineer");
  });

  it("still reverts a run whose applications hold no sent document", async () => {
    const { syncRunId } = (await ok("open_sync_run", { resume: false }, SYNC)) as { syncRunId: string };
    await ok("upsert_application", { folderName: "gamma--engineer", syncRunId });
    await ok("close_sync_run", { syncRunId, status: "ok" }, SYNC);
    await ok("attach_sent_document", attach(pdfBytes(4096)));

    const result = await ok("revert_sync_run", { syncRunId, confirm: "reverter" }, SYNC);

    expect(result).toMatchObject({ apagados: 1, falhas: [] });
    expect(run(syncRunId).status).toBe("reverted");
    expect(db.rows.application().map((row) => row.folderName)).toEqual(["acme--engineer"]);
  });
});

describe("the cap of sent documents per application", () => {
  /** Ten different files on `acme--engineer`, CV and letter mixed. */
  async function fill(count = 10): Promise<Uint8Array[]> {
    const files = Array.from({ length: count }, (_, index) => pdfBytes(2048 + index, index));
    for (const [index, file] of files.entries()) {
      await ok(
        "attach_sent_document",
        attach(file, { kind: index % 2 ? "cover_letter" : "cv", fileName: `v${index}.pdf` }),
      );
    }
    return files;
  }

  it("refuses the eleventh document of one application, saying the cap, and keeps ten", async () => {
    await fill();
    const text = await refused("attach_sent_document", attach(pdfBytes(9000, 3), { fileName: "v11.pdf" }));

    expect(text).toContain("A candidatura 'acme--engineer' já tem 10 documentos enviados");
    expect(text).toContain("Nada foi gravado");
    expect(sentDocs()).toHaveLength(10);
    expect(db.rows.provenance()).toHaveLength(10);
  });

  it("at the cap, the same file again is still the document already there", async () => {
    const [first] = await fill();
    const again = await ok("attach_sent_document", attach(first, { fileName: "v0.pdf" }));
    expect(again.documentoEnviado).toMatchObject({ criado: false });
    expect(sentDocs()).toHaveLength(10);
  });

  it("is per application: another one still takes documents", async () => {
    await fill();
    await db.application.create({ data: { folderName: "beta--engineer" } });
    await ok("attach_sent_document", attach(pdfBytes(9000, 3), { folderName: "beta--engineer" }));
    expect(sentDocs()).toHaveLength(11);
  });

  it("says the cap in the description of the tool", async () => {
    const { MCP_TOOLS_BY_NAME } = await import("@/lib/mcp/tools");
    expect(MCP_TOOLS_BY_NAME.get("attach_sent_document")!.description).toContain("At most 10 sent documents per application");
  });
});
