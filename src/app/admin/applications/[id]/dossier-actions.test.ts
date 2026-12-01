import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { PNG_BYTES, pdfBytes } from "@/lib/mcp/test/pdf";

/**
 * The writes of the dossier (tasks 2.2 to 2.4 of rebrand-11-admin-screens): the
 * company text and how far it reaches, the project context, the closure
 * reason, the interviews (record, reorder, schedule, reschedule, unschedule,
 * with Google's pending) and the sent document, refused when it is not a PDF
 * or passes the limit. On the in-memory database, which holds the CHECKs of
 * the real one; Google is the stub of `syncInterviewCalendar`.
 */

const held = vi.hoisted(() => ({
  db: {} as Record<string, unknown>,
  sync: vi.fn(async (): Promise<unknown> => ({ status: "none" })),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "admin-locale"
        ? { name, value: "pt-BR" }
        : name === "admin-time-zone"
          ? { name, value: "America/Sao_Paulo" }
          : undefined,
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));
vi.mock("@/lib/google-calendar/interview-sync", () => ({ syncInterviewCalendar: held.sync }));

const { saveClosureReason, saveCompanyText, saveProjectContext } = await import("./actions");
const { addInterview, moveInterview, scheduleInterview, unscheduleInterview } = await import("./interview-actions");
const { attachSentDocumentFromDossier } = await import("./document-actions");

let db: FakeDb;

beforeEach(() => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  held.sync.mockReset();
  held.sync.mockResolvedValue({ status: "none" });
});

function form(values: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function application(data: Record<string, unknown> = {}) {
  const company = await db.company.create({ data: { folderName: "acme", name: "Acme", aboutMd: "Old." } });
  const row = await db.application.create({ data: { folderName: "acme--engineer", companyId: company.id, ...data } });
  return row.id;
}

describe("the company text", () => {
  it("is saved on the company, and the notice says it reaches its other applications", async () => {
    const id = await application();
    await db.application.create({ data: { folderName: "acme--designer", companyId: "company_1" } });
    const result = await saveCompanyText(id, form({ text: "  Builds rockets.\r\nIn Lisbon.  " }));
    expect(result).toEqual({ ok: true, message: "Texto da empresa salvo nas 2 candidaturas dela." });
    expect(db.rows.company()[0].aboutMd).toBe("Builds rockets.\nIn Lisbon.");
  });

  it("left blank, removes it; with one application, says just saved", async () => {
    const id = await application();
    expect(await saveCompanyText(id, form({ text: "  " }))).toEqual({ ok: true, message: "Texto da empresa salvo." });
    expect(db.rows.company()[0].aboutMd).toBeNull();
  });

  it("is refused over the limit, on the field, and nothing changes", async () => {
    const id = await application();
    const result = await saveCompanyText(id, form({ text: "x".repeat(20_001) }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.fieldErrors?.text).toMatch(/20 mil caracteres/);
    expect(db.rows.company()[0].aboutMd).toBe("Old.");
  });

  it("without a company, says there is none", async () => {
    const row = await db.application.create({ data: { folderName: "lonely" } });
    const result = await saveCompanyText(row.id, form({ text: "x" }));
    expect(result).toEqual({ ok: false, message: expect.stringContaining("não tem empresa ligada") });
  });
});

describe("the project context", () => {
  it("is the application's own", async () => {
    const id = await application();
    expect(await saveProjectContext(id, form({ text: "The propulsion team." }))).toMatchObject({ ok: true });
    expect(db.rows.application()[0].projectInfoMd).toBe("The propulsion team.");
  });
});

describe("the closure reason", () => {
  it("is only for a rejected or withdrawn application", async () => {
    const id = await application({ stage: "interview" });
    const result = await saveClosureReason(id, "salary");
    expect(result).toEqual({ ok: false, message: expect.stringContaining("Mude o estágio antes") });
    expect(db.rows.application()[0].closureReason).toBeNull();
  });

  it("is saved on a rejected one, and `none` removes it", async () => {
    const id = await application({ stage: "rejected" });
    expect(await saveClosureReason(id, "salary")).toEqual({ ok: true, message: "Motivo de encerramento salvo." });
    expect(db.rows.application()[0].closureReason).toBe("salary");
    await saveClosureReason(id, "none");
    expect(db.rows.application()[0].closureReason).toBeNull();
  });

  it("refuses a reason that is not in the list", async () => {
    const id = await application({ stage: "rejected" });
    expect((await saveClosureReason(id, "bored")).ok).toBe(false);
  });
});

describe("the interviews", () => {
  it("are recorded planned without a date, after the last one, with a key an agent can name", async () => {
    const id = await application();
    expect(await addInterview(id, form({ kind: "screening", round: "", scheduledAt: "", durationMin: "60" }))).toEqual({
      ok: true,
      message: "Entrevista registrada.",
    });
    await addInterview(id, form({ kind: "technical", round: "2", scheduledAt: "", durationMin: "" }));
    const rows = db.rows.interview();
    expect(rows.map((row) => [row.kind, row.status, row.orderIndex, row.round])).toEqual([
      ["screening", "planned", 0, null],
      ["technical", "planned", 1, 2],
    ]);
    expect(rows[0].sourceKey).toMatch(/^acme--engineer#interview#admin-[0-9a-f]{8}$/);
    expect(held.sync).not.toHaveBeenCalled();
  });

  it("with a date, are scheduled in the configured zone and sent to Google, with a line of history", async () => {
    const id = await application();
    const result = await addInterview(id, form({ kind: "final", scheduledAt: "2026-12-01T14:30", durationMin: "45" }));
    expect(result).toEqual({ ok: true, message: "Entrevista registrada e marcada." });
    const [row] = db.rows.interview();
    // 14:30 in São Paulo is 17:30 UTC.
    expect(row.scheduledAt).toEqual(new Date("2026-12-01T17:30:00Z"));
    expect(row.status).toBe("scheduled");
    expect(held.sync).toHaveBeenCalledWith(row.id, expect.anything());
    expect(db.rows.applicationEvent().map((event) => event.type)).toEqual(["interview_scheduled"]);
  });

  it("are refused field by field, with the dictionary's sentences", async () => {
    const id = await application();
    const result = await addInterview(id, form({ kind: "Big Talk", round: "0", scheduledAt: "2026-02-30T10:00", durationMin: "2" }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.fieldErrors).toEqual({
      kind: "Escolha o tipo da entrevista.",
      round: "A rodada é um número de 1 a 99.",
      scheduledAt: "Escreva a data e a hora da entrevista.",
      durationMin: "A duração vai de 5 a 1.440 minutos.",
    });
    expect(db.rows.interview()).toHaveLength(0);
  });

  it("move up and down in the order of the process", async () => {
    const id = await application();
    for (const kind of ["screening", "technical", "final"]) await addInterview(id, form({ kind }));
    const [, technical] = db.rows.interview();
    expect(await moveInterview(technical.id, "up")).toEqual({ ok: true, message: "Ordem das entrevistas salva." });
    const order = () =>
      [...db.rows.interview()].sort((a, b) => (a.orderIndex as number) - (b.orderIndex as number)).map((row) => row.kind);
    expect(order()).toEqual(["technical", "screening", "final"]);
    await moveInterview(technical.id, "up");
    expect(order()).toEqual(["technical", "screening", "final"]);
  });

  it("are scheduled, then rescheduled, each with its line of history", async () => {
    const id = await application();
    await addInterview(id, form({ kind: "technical" }));
    const [row] = db.rows.interview();
    expect(await scheduleInterview(row.id, form({ scheduledAt: "2026-12-02T10:00", durationMin: "60" }))).toEqual({
      ok: true,
      message: "Entrevista marcada.",
    });
    expect(
      await scheduleInterview(row.id, form({ scheduledAt: "2026-12-03T11:00", durationMin: "90", mode: "reschedule" })),
    ).toEqual({ ok: true, message: "Entrevista remarcada." });
    expect(db.rows.interview()[0]).toMatchObject({ status: "scheduled", durationMin: 90 });
    expect(db.rows.applicationEvent().map((event) => event.type)).toEqual(["interview_scheduled", "interview_rescheduled"]);
  });

  it("stay scheduled when Google does not answer, and the notice says what is missing", async () => {
    const id = await application();
    await addInterview(id, form({ kind: "technical" }));
    held.sync.mockResolvedValueOnce({ status: "pending", action: "create", message: "O Google não respondeu.", retryable: true });
    const result = await scheduleInterview(db.rows.interview()[0].id, form({ scheduledAt: "2026-12-02T10:00" }));
    expect(result).toEqual({ ok: true, message: "Entrevista marcada. O Google ainda não recebeu: O Google não respondeu." });
    expect(db.rows.interview()[0].status).toBe("scheduled");
  });

  it("are unscheduled back to planned, never deleted; a completed one is refused", async () => {
    const id = await application();
    await addInterview(id, form({ kind: "technical", scheduledAt: "2026-12-02T10:00" }));
    const [row] = db.rows.interview();
    expect(await unscheduleInterview(row.id)).toEqual({ ok: true, message: "Entrevista desmarcada." });
    expect(db.rows.interview()[0]).toMatchObject({ status: "planned", scheduledAt: null });
    await db.interview.update({ where: { id: row.id }, data: { status: "completed", scheduledAt: new Date("2026-11-01T10:00:00Z") } });
    expect(await unscheduleInterview(row.id)).toEqual({
      ok: false,
      message: "Uma entrevista realizada guarda a data: ela não se desmarca.",
    });
    expect(await scheduleInterview(row.id, form({ scheduledAt: "2026-12-04T10:00" }))).toEqual({
      ok: false,
      message: "Uma entrevista realizada ou cancelada não se marca de novo.",
    });
  });
});

describe("the sent document", () => {
  const pdf = (bytes: Uint8Array, name = "curriculo-acme.pdf") =>
    new File([bytes as Uint8Array<ArrayBuffer>], name, { type: "application/pdf" });

  it("is attached as the PDF that was sent, with its date", async () => {
    const id = await application();
    const result = await attachSentDocumentFromDossier(id, form({ file: pdf(pdfBytes(2048)), kind: "cv", sentAt: "2026-11-30" }));
    expect(result).toMatchObject({ ok: true, message: "Documento anexado: curriculo-acme.pdf." });
    expect(db.rows.sentDocument()[0]).toMatchObject({ kind: "cv", sentAt: new Date("2026-11-30T00:00:00Z") });
  });

  it("the same file again writes nothing and says so", async () => {
    const id = await application();
    const file = () => pdf(pdfBytes(2048));
    await attachSentDocumentFromDossier(id, form({ file: file(), kind: "cv", sentAt: "2026-11-30" }));
    const again = await attachSentDocumentFromDossier(id, form({ file: file(), kind: "cv", sentAt: "2026-11-30" }));
    expect(again).toMatchObject({ ok: true, message: expect.stringContaining("já estava anexado") });
    expect(db.rows.sentDocument()).toHaveLength(1);
  });

  it("is refused when it is not a PDF, on the file field, and nothing is written", async () => {
    const id = await application();
    const result = await attachSentDocumentFromDossier(id, form({ file: pdf(PNG_BYTES, "foto.pdf"), kind: "cv", sentAt: "2026-11-30" }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.fieldErrors?.file).toBe("O conteúdo não é um PDF, mesmo com a extensão .pdf. Só PDF é aceito.");
    expect(db.rows.sentDocument()).toHaveLength(0);
  });

  it("is refused over the limit, saying the size and the limit", async () => {
    const id = await application();
    const result = await attachSentDocumentFromDossier(
      id,
      form({ file: pdf(pdfBytes(4 * 1024 * 1024)), kind: "cover_letter", sentAt: "2026-11-30" }),
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toBe("O arquivo tem 4 MB e o limite é 3 MB. Comprima o PDF e anexe de novo.");
    expect(db.rows.sentDocument()).toHaveLength(0);
  });

  it("is refused one byte over the limit in bytes, never as a size the limit seems to hold", async () => {
    const id = await application();
    const result = await attachSentDocumentFromDossier(
      id,
      form({ file: pdf(pdfBytes(3 * 1024 * 1024 + 1)), kind: "cover_letter", sentAt: "2026-11-30" }),
    );
    expect(!result.ok && result.message).toBe(
      "O arquivo tem 3.145.729 bytes e o limite é 3.145.728 bytes. Comprima o PDF e anexe de novo.",
    );
    expect(db.rows.sentDocument()).toHaveLength(0);
  });

  it("asks for the file, the type and the date", async () => {
    const id = await application();
    const result = await attachSentDocumentFromDossier(id, form({ kind: "letter", sentAt: "" }));
    expect(!result.ok && result.fieldErrors).toEqual({
      file: "Escolha o arquivo PDF que foi enviado.",
      kind: "Escolha se é o currículo ou a carta.",
      sentAt: "Escreva a data do envio.",
    });
  });
});
