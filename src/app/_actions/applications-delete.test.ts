import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";

/**
 * `deleteApplication` and the sent document. The database keeps an application
 * that holds one (`ON DELETE RESTRICT`, decided by Marco on 2026-11-29); the
 * backoffice has to say that this is why, not that something failed, in the
 * language of the screen (`getAdminLabels`). The real refusal of Postgres is in
 * `src/lib/sent-documents-db.test.ts`.
 */

const state = vi.hoisted(() => ({
  sentDocuments: [] as number[],
  deleteError: null as Error | null,
  deleted: [] as string[],
  jar: {} as Record<string, string>,
  compromissos: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name in state.jar ? { name, value: state.jar[name] } : undefined),
  }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { email: "admin@example.com" } }) }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: {
    sentDocument: {
      // One answer per call, in order: before the delete, and after it fails.
      count: async () => state.sentDocuments.shift() ?? 0,
    },
    application: {
      delete: async ({ where }: { where: { id: string } }) => {
        if (state.deleteError) throw state.deleteError;
        state.deleted.push(where.id);
        return { folderName: "acme--engineer", company: { name: "Acme" } };
      },
    },
  },
}));

// How many compromissos stay in Google once the application goes (ADR 0004).
vi.mock("@/lib/google-calendar/interview-sync", () => ({ liveCompromissosOf: async () => state.compromissos }));

const { deleteApplication } = await import("./applications");

const BLOCKED =
  "Esta candidatura tem 1 documento enviado e por isso não pode ser excluída: documento enviado não se apaga, nem a candidatura que o guarda.";

beforeEach(() => {
  state.sentDocuments = [];
  state.deleteError = null;
  state.deleted = [];
  state.jar = { "admin-locale": "pt-BR" };
  state.compromissos = 0;
});

describe("deleteApplication", () => {
  it("deletes an application without a sent document", async () => {
    expect(await deleteApplication("app_1")).toEqual({ ok: true, message: "Candidatura “Acme” excluída." });
    expect(state.deleted).toEqual(["app_1"]);
  });

  it("refuses one with a sent document, saying why, and does not try the delete", async () => {
    state.sentDocuments = [1];
    expect(await deleteApplication("app_1")).toEqual({ ok: false, message: BLOCKED });
    expect(state.deleted).toEqual([]);
  });

  it("counts them", async () => {
    state.sentDocuments = [3];
    const result = await deleteApplication("app_1");
    expect(!result.ok && result.message).toContain("tem 3 documentos enviados");
  });

  it("says the same when the document arrives between the check and the delete", async () => {
    state.sentDocuments = [0, 1];
    state.deleteError = new Prisma.PrismaClientKnownRequestError("Foreign key constraint violated", {
      code: "P2003",
      clientVersion: "test",
      meta: { constraint: "SentDocument_applicationId_fkey" },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await deleteApplication("app_1")).toEqual({ ok: false, message: BLOCKED });
  });

  it("keeps the generic message for any other failure", async () => {
    state.deleteError = new Error("connection lost");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await deleteApplication("app_1")).toEqual({ ok: false, message: ptBR.admin.applications.delete.failed });
  });

  it("says which compromissos stay in Google, one or many", async () => {
    state.compromissos = 1;
    expect(await deleteApplication("app_1")).toEqual({
      ok: true,
      message:
        "Candidatura “Acme” excluída. O compromisso de uma entrevista dela continua no calendário “Entrevistas” do Google: apague-o lá se não for mais preciso.",
    });
    state.compromissos = 3;
    const many = await deleteApplication("app_1");
    expect(many.ok && many.message).toBe(
      "Candidatura “Acme” excluída. Os compromissos de 3 entrevistas dela continuam no calendário “Entrevistas” do Google: apague-os lá se não forem mais precisos.",
    );
    state.jar = { "admin-locale": "en" };
    const english = await deleteApplication("app_1");
    expect(english.ok && english.message).toBe(
      `${en.admin.applications.delete.done.replace("{name}", "Acme")} ${en.admin.applications.delete.calendarLeft.many.replace("{count}", "3")}`,
    );
  });

  it("says why in English on an English screen", async () => {
    state.jar = { "admin-locale": "en" };
    state.sentDocuments = [2];
    expect(await deleteApplication("app_1")).toEqual({
      ok: false,
      message: en.admin.applications.delete.blocked.many.replace("{count}", "2"),
    });
    expect(state.deleted).toEqual([]);
  });
});
