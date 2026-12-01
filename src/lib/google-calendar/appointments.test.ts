import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A compromisso of nobody, from the week: written only in "Entrevistas". Any
 * other calendar is refused before a request reaches Google (ADR 0004).
 */

const api = vi.hoisted(() => ({
  insertEvent: vi.fn(async () => ({ id: "new" })),
  patchEventTime: vi.fn(async () => ({ id: "evt" })),
  deleteEvent: vi.fn(async () => undefined),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/google-calendar/api", () => api);
vi.mock("@/lib/google-calendar/session", () => {
  class CalendarNotReady extends Error {}
  return {
    CalendarNotReady,
    withCalendar: async (fn: (session: unknown) => Promise<unknown>) =>
      fn({ access: { accessToken: "token" }, connection: { interviewsCalendarId: "ent" } }),
  };
});

const { createAppointment, moveAppointment, removeAppointment } = await import("./appointments");

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockClear();
});

describe("a compromisso of nobody", () => {
  it("is created in Entrevistas, with no guests", async () => {
    const start = new Date("2026-12-02T12:00:00Z");
    expect(await createAppointment({ title: "Preparar", start, end: new Date("2026-12-02T13:00:00Z") })).toEqual({ ok: true, eventId: "new" });
    expect(api.insertEvent).toHaveBeenCalledWith(
      { accessToken: "token" },
      { id: "ent" },
      expect.objectContaining({ summary: "Preparar", start, privateProperties: {} }),
    );
  });

  it("is moved and removed in Entrevistas", async () => {
    const time = { start: new Date("2026-12-02T12:00:00Z"), end: new Date("2026-12-02T13:00:00Z") };
    expect(await moveAppointment({ calendarId: "ent", eventId: "evt", ...time })).toEqual({ ok: true, eventId: "evt" });
    expect(api.patchEventTime).toHaveBeenCalledWith({ accessToken: "token" }, { id: "ent" }, "evt", time);
    expect(await removeAppointment({ calendarId: "ent", eventId: "evt" })).toEqual({ ok: true, eventId: null });
  });

  it("is never written in another calendar: refused before any request", async () => {
    const time = { start: new Date("2026-12-02T12:00:00Z"), end: new Date("2026-12-02T13:00:00Z") };
    expect(await moveAppointment({ calendarId: "primary", eventId: "dentist", ...time })).toMatchObject({ ok: false, reason: "refused" });
    expect(await removeAppointment({ calendarId: "primary", eventId: "dentist" })).toMatchObject({ ok: false, reason: "refused" });
    expect(api.patchEventTime).not.toHaveBeenCalled();
    expect(api.deleteEvent).not.toHaveBeenCalled();
  });
});
