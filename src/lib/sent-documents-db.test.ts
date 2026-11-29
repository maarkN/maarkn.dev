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

    it("and the document is still there, unchanged", async () => {
      await db.sentDocument.update({ where: { id }, data: { fileName: "outro.pdf" } }).catch(() => {});
      const row = await db.sentDocument.findUniqueOrThrow({ where: { id }, select: { fileName: true } });
      expect(row.fileName).toBe("curriculo.pdf");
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
