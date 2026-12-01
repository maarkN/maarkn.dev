import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PNG_BYTES, pdfBytes } from "@/lib/mcp/test/pdf";

/**
 * What only a real Postgres can answer about the sent document: that the
 * migration applies on an empty database, that the database itself refuses to
 * change or delete a sent document (and to keep a file that is not a PDF), and
 * that the same file attached twice at the same time is still one row.
 *
 * Runs when TEST_DATABASE_URL points at a server where a database can be
 * created; CI has none, so there it is skipped. It never touches the database
 * in the URL: it creates its own, migrates it and drops it at the end.
 *
 *   TEST_DATABASE_URL="postgresql://maarkn:maarkn@localhost:5433/maarkn_website" pnpm test
 */
const SERVER = process.env.TEST_DATABASE_URL;

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
// `deleteApplication` writes its message in the language of the request (A4).
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
const held = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_t, model) => (held.db as Record<string | symbol, unknown>)[model] }),
}));

const { attachSentDocument, readSentDocumentFile } = await import("@/lib/sent-documents-store");

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const IMMUTABLE = /sent document is immutable/;

describe.skipIf(!SERVER)("sent documents on a real Postgres", () => {
  const name = `sent_documents_test_${process.pid}_${Date.now().toString(36)}`;
  let admin: PrismaClient;
  let db: PrismaClient;
  let migrateOutput = "";
  let seq = 0;

  const connect = (url: string) => new PrismaClient({ datasources: { db: { url } }, log: [] });

  beforeAll(async () => {
    admin = connect(SERVER!);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
    const url = new URL(SERVER!);
    url.pathname = `/${name}`;
    migrateOutput = execFileSync("node_modules/.bin/prisma", ["migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: url.toString() },
      encoding: "utf8",
      stdio: "pipe",
    });
    db = connect(url.toString());
    held.db = db;
  }, 120_000);

  afterAll(async () => {
    await db?.$disconnect();
    await admin?.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin?.$disconnect();
  }, 60_000);

  let applicationId: string;
  beforeEach(async () => {
    seq += 1;
    applicationId = (await db.application.create({ data: { folderName: `acme-${seq}` } })).id;
  });

  const attach = (bytes: Uint8Array<ArrayBuffer>, extra: Partial<Parameters<typeof attachSentDocument>[0]> = {}) =>
    attachSentDocument({
      applicationId,
      kind: "cv",
      fileName: "curriculo.pdf",
      bytes,
      sentAt: new Date("2026-11-20T00:00:00Z"),
      ...extra,
    });

  /** A raw INSERT, past the app's own check: what the CHECK has to hold. */
  const rawInsert = (bytes: Uint8Array, overrides: { size?: number; sha?: string; fileName?: string } = {}) =>
    db.$executeRaw`
      INSERT INTO "SentDocument" ("id","applicationId","kind","fileName","sizeBytes","sha256","content","sentAt")
      VALUES (${`raw_${seq}_${Math.random()}`}, ${applicationId}, 'cv'::sent_document_kind,
              ${overrides.fileName ?? "x.pdf"}, ${overrides.size ?? bytes.byteLength},
              ${overrides.sha ?? sha(bytes)}, ${Buffer.from(bytes)}, now())`;

  it("the migration applies on an empty database", () => {
    expect(migrateOutput).toContain("20261129100000_sent_documents");
    expect(migrateOutput).toContain("All migrations have been successfully applied");
  });

  it("keeps the exact bytes, and the route reads them back", async () => {
    const pdf = pdfBytes(200 * 1024);
    const result = await attach(pdf);
    expect(result).toMatchObject({ ok: true, created: true, document: { sizeBytes: 200 * 1024, sha256: sha(pdf) } });
    const file = await readSentDocumentFile(applicationId, result.ok ? result.document.id : "");
    expect(file && new Uint8Array(file.content)).toEqual(pdf);
  });

  it("keeps one row when the same file is attached again, also at the same time", async () => {
    const pdf = pdfBytes(4096, 7);
    const results = await Promise.all(Array.from({ length: 6 }, () => attach(pdf)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(results.filter((result) => result.ok && result.created)).toHaveLength(1);
    expect(await db.sentDocument.count({ where: { applicationId } })).toBe(1);
  });

  it("keeps the previous version when another file of the same kind arrives", async () => {
    const first = await attach(pdfBytes(4096, 1), { fileName: "v1.pdf" });
    await attach(pdfBytes(4096, 2), { fileName: "v2.pdf", sentAt: new Date("2026-11-25T00:00:00Z") });
    const rows = await db.sentDocument.findMany({
      where: { applicationId },
      select: { id: true, fileName: true },
      orderBy: { sentAt: "asc" },
    });
    expect(rows.map((row) => row.fileName)).toEqual(["v1.pdf", "v2.pdf"]);
    expect(rows[0].id).toBe(first.ok && first.document.id);
  });

  describe("after it is sent, the database refuses", () => {
    let id: string;
    beforeEach(async () => {
      const result = await attach(pdfBytes(2048, seq));
      if (!result.ok) throw new Error(result.message);
      id = result.document.id;
    });

    it("an update", async () => {
      await expect(db.sentDocument.update({ where: { id }, data: { fileName: "outro.pdf" } })).rejects.toThrow(
        IMMUTABLE,
      );
      await expect(db.$executeRaw`UPDATE "SentDocument" SET "sentAt" = now() WHERE "id" = ${id}`).rejects.toThrow(
        IMMUTABLE,
      );
    });

    it("a delete", async () => {
      await expect(db.sentDocument.delete({ where: { id } })).rejects.toThrow(IMMUTABLE);
      await expect(db.sentDocument.deleteMany({ where: { applicationId } })).rejects.toThrow(IMMUTABLE);
    });

    it("a truncate", async () => {
      await expect(db.$executeRawUnsafe(`TRUNCATE "SentDocument"`)).rejects.toThrow(IMMUTABLE);
    });

    it("deleting the application that holds it", async () => {
      await expect(db.application.delete({ where: { id: applicationId } })).rejects.toThrow();
      expect(await db.sentDocument.count({ where: { id } })).toBe(1);
    });

    it("deleting it in the backoffice, which says why", async () => {
      const { deleteApplication } = await import("@/app/_actions/applications");
      const result = await deleteApplication(applicationId);
      expect(result).toEqual({
        ok: false,
        message:
          "Esta candidatura tem 1 documento enviado e por isso não pode ser excluída: documento enviado não se apaga, nem a candidatura que o guarda.",
      });
      expect(await db.application.count({ where: { id: applicationId } })).toBe(1);
    });

    it("and the document is still there, unchanged", async () => {
      await db.sentDocument.update({ where: { id }, data: { fileName: "outro.pdf" } }).catch(() => {});
      const row = await db.sentDocument.findUniqueOrThrow({ where: { id }, select: { fileName: true } });
      expect(row.fileName).toBe("curriculo.pdf");
    });
  });

  describe("revert_sync_run of a run that created an application, which then received a sent document", () => {
    const CTX = {
      apiKeyId: "",
      apiKeyName: "test",
      keyPrefix: "mk_test_ab12cd34",
      scopes: ["applications:write", "sync:write"],
      keyExpiresAt: null,
      ip: "127.0.0.1",
      auditId: null as string | null,
      tool: "",
    };

    beforeAll(async () => {
      // Provenance and SyncRun reference a real key.
      CTX.apiKeyId = (
        await db.apiKey.create({ data: { name: "test", keyHash: "b".repeat(64), keyPrefix: CTX.keyPrefix, scopes: CTX.scopes } })
      ).id;
    });

    async function run(name: string, args: Record<string, unknown>) {
      const { MCP_TOOLS_BY_NAME } = await import("@/lib/mcp/tools");
      const result = await MCP_TOOLS_BY_NAME.get(name)!.handler(args as never, { ...CTX, tool: name } as never);
      return result.structuredContent as Record<string, unknown>;
    }

    it("fails saying why, undoes nothing and leaves the run as it was", async () => {
      const folderName = `beta-${seq}`;
      const { syncRunId } = await run("open_sync_run", { resume: false });
      await run("upsert_application", { folderName, syncRunId });
      await run("update_application_stage", { folderName, stage: "applied", syncRunId });
      await run("close_sync_run", { syncRunId, status: "ok" });
      const beta = await db.application.findUniqueOrThrow({ where: { folderName } });
      const attached = await attachSentDocument({
        applicationId: beta.id,
        kind: "cv",
        fileName: "cv.pdf",
        bytes: pdfBytes(4096, 8),
        sentAt: new Date("2026-11-20T00:00:00Z"),
      });
      expect(attached.ok).toBe(true);

      await expect(run("revert_sync_run", { syncRunId, confirm: "reverter", dryRun: false })).rejects.toThrow(
        `Rodada nao revertida: ela criou a candidatura '${folderName}', que depois recebeu 1 documento enviado.`,
      );

      expect(await db.syncRun.findUniqueOrThrow({ where: { id: syncRunId as string } })).toMatchObject({
        status: "ok",
        revertedAt: null,
      });
      expect(await db.application.findUniqueOrThrow({ where: { folderName } })).toMatchObject({ stage: "applied" });
      expect(await db.applicationEvent.count({ where: { applicationId: beta.id } })).toBe(1);
      expect(await db.sentDocument.count({ where: { applicationId: beta.id } })).toBe(1);
    });
  });

  describe("at most 10 sent documents per application", () => {
    const CAP = /sent document cap/;
    /** `count` different files on this application, one after the other. */
    const fill = async (count: number) => {
      for (let index = 0; index < count; index += 1) {
        const result = await attach(pdfBytes(2048 + index, index), { fileName: `v${index}.pdf` });
        if (!result.ok) throw new Error(result.message);
      }
    };

    it("refuses the eleventh, saying the cap, and keeps ten", async () => {
      await fill(10);
      const result = await attach(pdfBytes(9000, 3), { fileName: "v11.pdf" });
      expect(result).toMatchObject({ ok: false, reason: "cap" });
      expect(!result.ok && result.message).toContain("já tem 10 documentos enviados");
      expect(await db.sentDocument.count({ where: { applicationId } })).toBe(10);
    });

    it("holds under concurrency: with nine kept, six different files at once leave ten", async () => {
      await fill(9);
      // A barrier on the store's own count: all six see nine before any of
      // them writes, so the app's check lets all six through, and only the
      // database's trigger, which locks the application, can keep it at ten.
      const RACERS = 6;
      let counted = 0;
      let release!: () => void;
      const allCounted = new Promise<void>((resolve) => (release = resolve));
      const racing = {
        findUnique: (args: never) => db.sentDocument.findUnique(args),
        create: (args: never) => db.sentDocument.create(args),
        count: async (args: never) => {
          const value = await db.sentDocument.count(args);
          counted += 1;
          if (counted === RACERS) release();
          await allCounted;
          return value;
        },
      };
      held.db = new Proxy(db, { get: (target, model) => (model === "sentDocument" ? racing : Reflect.get(target, model)) });
      try {
        const results = await Promise.all(
          Array.from({ length: RACERS }, (_, index) =>
            attach(pdfBytes(9000 + index, index), { fileName: `race${index}.pdf` }),
          ),
        );
        expect(counted).toBe(RACERS);
        expect(results.filter((result) => result.ok && result.created)).toHaveLength(1);
        expect(results.filter((result) => !result.ok && result.reason === "cap")).toHaveLength(RACERS - 1);
      } finally {
        held.db = db;
      }
      expect(await db.sentDocument.count({ where: { applicationId } })).toBe(10);
    });

    it("the database refuses the eleventh written by hand", async () => {
      for (let index = 0; index < 10; index += 1) await rawInsert(pdfBytes(1024 + index, index));
      await expect(rawInsert(pdfBytes(4000, 1))).rejects.toThrow(CAP);
      expect(await db.sentDocument.count({ where: { applicationId } })).toBe(10);
    });

    it("and counts per application", async () => {
      await fill(10);
      const other = await db.application.create({ data: { folderName: `other-${seq}` } });
      await expect(
        attach(pdfBytes(9000, 3), { applicationId: other.id, fileName: "v1.pdf" }),
      ).resolves.toMatchObject({ ok: true, created: true });
    });
  });

  describe("the CHECK refuses what the app would refuse, written by hand", () => {
    it("an image under a .pdf name", async () => {
      await expect(rawInsert(PNG_BYTES)).rejects.toThrow(/SentDocument_file/);
    });

    it("a file one byte over 3 MB (3 MiB)", async () => {
      await expect(rawInsert(pdfBytes(3 * 1024 * 1024 + 1))).rejects.toThrow(/SentDocument_file/);
    });

    it("and keeps one of exactly 3 MB", async () => {
      await expect(rawInsert(pdfBytes(3 * 1024 * 1024, 6))).resolves.toBe(1);
    });

    it("a size or a hash that is not the content's", async () => {
      const pdf = pdfBytes(1024, 9);
      await expect(rawInsert(pdf, { size: 10 })).rejects.toThrow(/SentDocument_file/);
      await expect(rawInsert(pdf, { sha: "0".repeat(64) })).rejects.toThrow(/SentDocument_file/);
    });

    it("a name that is not .pdf", async () => {
      await expect(rawInsert(pdfBytes(1024, 4), { fileName: "cv.docx" })).rejects.toThrow(/SentDocument_file/);
    });

    it("and accepts a valid one", async () => {
      await expect(rawInsert(pdfBytes(1024, 5))).resolves.toBe(1);
    });
  });
});
