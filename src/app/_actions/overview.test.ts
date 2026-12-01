import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * "Tentar de novo" of an appointment Google has not received, from the overview
 * (spec admin-overview, "Compromisso pendente"): the session first (A2), then
 * the send repeated, with the result in the language of the screen (A4).
 */

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({
  session: null as unknown,
  locale: "pt-BR",
  interview: { applicationId: "app_1" } as { applicationId: string } | null,
  sync: vi.fn(),
  revalidated: [] as string[],
}));
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => held.revalidated.push(path) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: held.locale } : undefined) }),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => held.session }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: { interview: { findUnique: async () => held.interview } },
}));
vi.mock("@/lib/google-calendar/interview-sync", () => ({ syncInterviewCalendar: held.sync }));

const { retryCalendarPending } = await import("./overview");

beforeEach(() => {
  held.session = { user: { email: "admin@example.com" } };
  held.locale = "pt-BR";
  held.interview = { applicationId: "app_1" };
  held.sync.mockReset();
  held.revalidated = [];
});

describe("trying an appointment again from the overview", () => {
  it("sends to the login without a session, before sending anything", async () => {
    held.session = null;
    await expect(retryCalendarPending("int_1")).rejects.toThrow("redirect:/admin/login");
    expect(held.sync).not.toHaveBeenCalled();
  });

  it("says the appointment is up to date, and refreshes the overview and the dossier", async () => {
    held.sync.mockResolvedValue({ status: "synced", action: "created", eventId: "ev_1" });
    expect(await retryCalendarPending("int_1")).toEqual({ ok: true, message: "Compromisso em dia no Google." });
    expect(held.sync).toHaveBeenCalledWith("int_1");
    expect(held.revalidated).toEqual(["/admin", "/admin/applications/app_1"]);
  });

  it("says Google still has not received it, in the language of the screen", async () => {
    held.locale = "en";
    held.sync.mockResolvedValue({ status: "pending", action: "create", message: "O Google recusou.", retryable: true });
    expect(await retryCalendarPending("int_1")).toEqual({
      ok: false,
      message: "Google still has not received the appointment. The reason stays in the list.",
    });
  });

  it("refuses an interview that is gone, and an id that is not one", async () => {
    held.interview = null;
    expect(await retryCalendarPending("int_1")).toMatchObject({ ok: false, message: "Esta entrevista não existe mais." });
    expect(await retryCalendarPending("x".repeat(65))).toMatchObject({ ok: false });
    expect(held.sync).not.toHaveBeenCalled();
  });

  it("says the send failed, without the details, when it throws", async () => {
    held.sync.mockRejectedValue(new Error("socket hang up with secret"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await retryCalendarPending("int_1")).toEqual({
      ok: false,
      message: "Não foi possível repetir o envio ao Google. A entrevista continua salva.",
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain("secret");
    error.mockRestore();
  });
});
