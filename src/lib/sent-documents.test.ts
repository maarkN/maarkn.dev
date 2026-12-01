import { describe, expect, it } from "vitest";
import {
  SENT_DOCUMENT_MAX_BYTES,
  checkSentPdf,
  orderSentDocuments,
  pdfContentDisposition,
  safePdfFileName,
  sentDocumentPath,
} from "@/lib/sent-documents";
import { PNG_BYTES, pdfBytes } from "@/lib/mcp/test/pdf";

const PNG = PNG_BYTES;

describe("checkSentPdf", () => {
  it("accepts a valid PDF and keeps its size", () => {
    expect(checkSentPdf({ fileName: "curriculo-acme.pdf", bytes: pdfBytes(200 * 1024) })).toEqual({
      ok: true,
      fileName: "curriculo-acme.pdf",
      sizeBytes: 200 * 1024,
    });
  });

  it("refuses an image renamed to .pdf, saying it is not a PDF", () => {
    const result = checkSentPdf({ fileName: "curriculo.pdf", bytes: PNG });
    expect(result).toMatchObject({ ok: false, reason: "not_pdf" });
    expect(!result.ok && result.message).toContain("%PDF-");
  });

  it("refuses an empty file", () => {
    expect(checkSentPdf({ fileName: "curriculo.pdf", bytes: new Uint8Array() })).toMatchObject({
      ok: false,
      reason: "empty",
    });
  });

  it("is 3 MB as in MiB, the limit Marco set on 2026-11-29", () => {
    expect(SENT_DOCUMENT_MAX_BYTES).toBe(3 * 1024 * 1024);
    expect(SENT_DOCUMENT_MAX_BYTES).toBe(3_145_728);
  });

  it("refuses one byte over 3 MB, saying the limit and both sizes in bytes", () => {
    const result = checkSentPdf({ fileName: "curriculo.pdf", bytes: pdfBytes(SENT_DOCUMENT_MAX_BYTES + 1) });
    expect(result).toMatchObject({ ok: false, reason: "too_large" });
    // At the edge "3,0 MB" alone would read as within the limit: the bytes say why not.
    expect(!result.ok && result.message).toBe(
      "O arquivo tem 3,0 MB (3.145.729 bytes); o limite de um documento enviado é 3 MB (3.145.728 bytes). Nada foi gravado.",
    );
  });

  it("accepts a file of exactly 3 MB", () => {
    expect(checkSentPdf({ fileName: "a.pdf", bytes: pdfBytes(SENT_DOCUMENT_MAX_BYTES) }).ok).toBe(true);
  });

  it("refuses PDF bytes under a name that is not .pdf", () => {
    expect(checkSentPdf({ fileName: "curriculo.png", bytes: pdfBytes() })).toMatchObject({
      ok: false,
      reason: "bad_name",
    });
  });

  it("checks the size before anything else, so a huge file is not read for its name", () => {
    expect(checkSentPdf({ fileName: "x", bytes: pdfBytes(SENT_DOCUMENT_MAX_BYTES + 1) })).toMatchObject({
      reason: "too_large",
    });
  });
});

describe("safePdfFileName", () => {
  it.each([
    ["curriculo.pdf", "curriculo.pdf"],
    ["Currículo  Marco.PDF", "Currículo Marco.pdf"],
    ["../../etc/passwd.pdf", "passwd.pdf"],
    ["C:\\Users\\m\\carta.pdf", "carta.pdf"],
    ['carta"; filename=evil.pdf', "carta filename=evil.pdf"],
    ["linha\r\nX-Injected: 1.pdf", "linhaX-Injected 1.pdf"],
  ])("%j becomes %j", (raw, safe) => {
    expect(safePdfFileName(raw)).toBe(safe);
  });

  it.each([".pdf", "  .pdf", "curriculo", "curriculo.pdf.exe", "", "/"])("refuses %j", (raw) => {
    expect(safePdfFileName(raw)).toBeNull();
  });

  it("caps the name at 120 characters, extension included", () => {
    const name = safePdfFileName(`${"a".repeat(300)}.pdf`)!;
    expect(name).toHaveLength(120);
    expect(name.endsWith(".pdf")).toBe(true);
  });
});

describe("pdfContentDisposition", () => {
  it("is inline, with an ASCII fallback and the UTF-8 name", () => {
    expect(pdfContentDisposition("Currículo (v2).pdf")).toBe(
      `inline; filename="Curriculo (v2).pdf"; filename*=UTF-8''Curr%C3%ADculo%20%28v2%29.pdf`,
    );
  });
});

describe("sentDocumentPath", () => {
  it("lives under /admin and does not end in .pdf", () => {
    const path = sentDocumentPath("app_1", "doc_1");
    expect(path).toBe("/admin/applications/app_1/sent-documents/doc_1");
    expect(path.endsWith(".pdf")).toBe(false);
  });
});

describe("orderSentDocuments", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 10, day));

  it("puts the latest of each kind first, marks it current and keeps the previous ones", () => {
    const ordered = orderSentDocuments([
      { id: "cv-old", kind: "cv", sentAt: at(1), createdAt: at(1) },
      { id: "letter", kind: "cover_letter", sentAt: at(2), createdAt: at(2) },
      { id: "cv-new", kind: "cv", sentAt: at(5), createdAt: at(5) },
    ]);
    expect(ordered.map((doc) => [doc.id, doc.current])).toEqual([
      ["cv-new", true],
      ["cv-old", false],
      ["letter", true],
    ]);
  });

  it("breaks a tie on the send date by the order they were attached", () => {
    const ordered = orderSentDocuments([
      { id: "first", kind: "cv", sentAt: at(3), createdAt: at(3) },
      { id: "second", kind: "cv", sentAt: at(3), createdAt: at(4) },
    ]);
    expect(ordered.map((doc) => doc.id)).toEqual(["second", "first"]);
  });

  it("is empty when nothing was sent", () => {
    expect(orderSentDocuments([])).toEqual([]);
  });
});
