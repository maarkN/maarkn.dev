import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { pdfBytes } from "@/lib/mcp/test/pdf";

/**
 * The address where the backoffice opens a sent document: the session first,
 * then the file, never cached by anyone but the browser that asked.
 */

const held = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  session: null as { user: { email: string } } | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth: async () => held.session }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));

const { GET } = await import("./[id]/sent-documents/[documentId]/route");
const { attachSentDocument } = await import("@/lib/sent-documents-store");

let db: FakeDb;
let appId: string;
let docId: string;
const pdf = pdfBytes(10 * 1024);

beforeEach(async () => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  held.session = { user: { email: "admin@example.com" } };
  appId = (await db.application.create({ data: { folderName: "acme" } })).id;
  const result = await attachSentDocument({
    applicationId: appId,
    kind: "cv",
    fileName: "Currículo Acme.pdf",
    bytes: pdf,
    sentAt: new Date("2026-11-20T00:00:00Z"),
  });
  if (!result.ok) throw new Error(result.message);
  docId = result.document.id;
});

const open = (id: string, documentId: string) =>
  GET(new Request(`http://localhost/admin/applications/${id}/sent-documents/${documentId}`), {
    params: Promise.resolve({ id, documentId }),
  });

describe("the sent document address", () => {
  it("does not deliver the content without a session, and does not even look it up", async () => {
    held.session = null;
    const read = vi.spyOn(db.sentDocument, "findUnique");
    const response = await open(appId, docId);

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).not.toContain("pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(read).not.toHaveBeenCalled();
  });

  it("answers the same without a session whether the document exists or not", async () => {
    held.session = null;
    const [real, unknown] = await Promise.all([open(appId, docId), open(appId, "nope")]);
    expect([real.status, await real.text()]).toEqual([unknown.status, await unknown.text()]);
  });

  it("delivers the exact PDF with a session, forbidding shared caches", async () => {
    const response = await open(appId, docId);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-length")).toBe(String(pdf.byteLength));
    expect(response.headers.get("content-disposition")).toBe(
      `inline; filename="Curriculo Acme.pdf"; filename*=UTF-8''Curr%C3%ADculo%20Acme.pdf`,
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pdf);
  });

  it("is 404 for an id that does not exist", async () => {
    const response = await open(appId, "nope");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).not.toContain("pdf");
  });

  it("is 404 for a document of another application", async () => {
    const other = (await db.application.create({ data: { folderName: "other" } })).id;
    const response = await open(other, docId);
    expect(response.status).toBe(404);
  });
});
