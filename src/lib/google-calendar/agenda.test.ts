import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { createFakeGoogle, type FakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * The week of the backoffice, read live: the calendars Marco chose plus
 * "Entrevistas", a change made on the phone showing on the next read, nothing
 * of the personal calendar written anywhere, and the known interviews still
 * there when Google is not.
 */

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));

const { readAgendaWeek, settingsCalendars } = await import("@/lib/google-calendar/agenda");
const { saveSelectedCalendars } = await import("@/lib/google-calendar/session");
const { MISSING_INTERVIEWS_CALENDAR } = await import("@/lib/google-calendar/entrevistas");
const { configure, connect } = await import("@/lib/google-calendar/test/harness");

const PRIMARY = "marco@example.com";
const PESSOAL = "c_pessoal@group.calendar.google.com";
const TRABALHO = "c_trabalho@group.calendar.google.com";
const ENTREVISTAS = "c_entrevistas@group.calendar.google.com";

let db: FakeDb;
let google: FakeGoogle;

const at = (day: number, hour: number) => `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00-03:00`;

beforeEach(async () => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  google = createFakeGoogle({
    calendars: [
      { id: PRIMARY, summary: PRIMARY, accessRole: "owner", primary: true },
      { id: PESSOAL, summary: "Pessoal", accessRole: "owner" },
      { id: TRABALHO, summary: "Trabalho", accessRole: "owner" },
    ],
    // Connecting creates "Entrevistas".
    appCalendarIds: [ENTREVISTAS],
  });
  const key = configure();
  vi.stubGlobal("fetch", google.fetch);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await connect(google, key)).toBe("connected");

  google.putEvent(PRIMARY, { id: "dentista", summary: "Dentista", start: { dateTime: at(1, 9) }, end: { dateTime: at(1, 10) } });
  google.putEvent(PESSOAL, { id: "academia", summary: "Academia", start: { dateTime: at(2, 7) }, end: { dateTime: at(2, 8) } });
  google.putEvent(TRABALHO, { id: "reuniao", summary: "Reunião", start: { dateTime: at(3, 10) }, end: { dateTime: at(3, 11) } });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the week", () => {
  it("shows the compromissos of the two calendars chosen, and not of the others", async () => {
    await saveSelectedCalendars([PRIMARY, PESSOAL]);
    const week = await readAgendaWeek({ anchor: "2026-12-02" });
    expect(week.google.ok).toBe(true);
    const ids = week.google.ok ? week.google.items.map((item) => item.eventId) : [];
    expect(ids).toEqual(["dentista", "academia"]);
    expect(week.google.ok && week.google.items[1]!.calendarName).toBe("Pessoal");
  });

  it("the settings list the calendars of the account with what is chosen, Entrevistas always", async () => {
    await saveSelectedCalendars([PESSOAL]);
    const listed = await settingsCalendars();
    expect(listed.ok && listed.calendars.map((entry) => [entry.name, entry.selected, entry.isInterviews])).toEqual([
      [PRIMARY, false, false],
      ["Pessoal", true, false],
      ["Trabalho", false, false],
      ["Entrevistas", true, true],
    ]);
  });

  it("showing the settings writes nothing to Google: only [ procurar de novo ] tries to create Entrevistas", async () => {
    google = createFakeGoogle({
      calendars: [
        { id: PRIMARY, summary: PRIMARY, accessRole: "owner", primary: true },
        { id: "c_by_hand", summary: "Entrevistas", accessRole: "owner" },
      ],
      appCalendarIds: [ENTREVISTAS],
    });
    vi.stubGlobal("fetch", google.fetch);
    // Connecting tries to create it (an action of Marco's); Google refuses that time.
    google.fail("calendarInsert", 403, { error: { code: 403, errors: [{ reason: "insufficientPermissions" }] } }, 1);
    expect(await connect(google, configure())).toBe("connected_no_interviews");
    const creates = () =>
      google.requests.filter((request) => request.method === "POST" && request.url.pathname === "/calendar/v3/calendars");
    expect(creates()).toHaveLength(1);

    // Rendering the settings (twice) only reads, and the one made by hand is not taken.
    for (let view = 0; view < 2; view += 1) {
      const shown = await settingsCalendars();
      expect(shown).toMatchObject({ ok: true, interviewsCalendarId: null, interviewsStatus: "missing" });
      expect(shown.ok && shown.interviewsMessage).toBe(MISSING_INTERVIEWS_CALENDAR);
      expect(shown.ok && shown.calendars.find((entry) => entry.id === "c_by_hand")).toMatchObject({ isInterviews: false });
    }
    expect(creates()).toHaveLength(1);
    expect(google.writes()).toHaveLength(1);

    // [ procurar de novo ] is the explicit action that may create it.
    const again = await settingsCalendars({ create: true });
    expect(again).toMatchObject({ ok: true, interviewsCalendarId: ENTREVISTAS, interviewsStatus: "created", interviewsMessage: null });
    expect(creates()).toHaveLength(2);
    // And it is found the next time, not created again.
    expect(await settingsCalendars({ create: true })).toMatchObject({ interviewsCalendarId: ENTREVISTAS, interviewsStatus: "found" });
    expect(creates()).toHaveLength(2);
  });

  it("Entrevistas deleted in Google: the settings say so, and [ procurar de novo ] creates another", async () => {
    google.calendars.delete(ENTREVISTAS);
    const shown = await settingsCalendars();
    expect(shown).toMatchObject({ ok: true, interviewsCalendarId: null, interviewsMessage: MISSING_INTERVIEWS_CALENDAR });
    const again = await settingsCalendars({ create: true });
    expect(again).toMatchObject({ ok: true, interviewsStatus: "created" });
    const replacement = again.ok ? again.interviewsCalendarId! : "";
    expect(replacement).not.toBe(ENTREVISTAS);
    expect(google.createdByApp(replacement)).toBe(true);
    expect(db.rows.googleCalendarConnection()[0]!.interviewsCalendarId).toBe(replacement);
  });

  it("Entrevistas hidden from the list in Google: still the app's, and nothing is created again", async () => {
    google.hideCalendar(ENTREVISTAS);
    google.clearRequests();
    for (const create of [false, true]) {
      const shown = await settingsCalendars({ create });
      expect(shown).toMatchObject({ ok: true, interviewsCalendarId: ENTREVISTAS, interviewsStatus: "found", interviewsMessage: null });
    }
    expect(db.rows.googleCalendarConnection()[0]!.interviewsCalendarId).toBe(ENTREVISTAS);
    expect(google.writes()).toHaveLength(0);
  });

  it("is read live: a compromisso moved on the phone shows at its new time on the next read", async () => {
    await saveSelectedCalendars([PRIMARY]);
    const before = await readAgendaWeek({ anchor: "2026-12-02" });
    expect(before.google.ok && before.google.items[0]!.start.toISOString()).toBe("2026-12-01T12:00:00.000Z");
    google.moveEvent(PRIMARY, "dentista", at(4, 15), at(4, 16));
    const after = await readAgendaWeek({ anchor: "2026-12-02" });
    expect(after.google.ok && after.google.items[0]!.start.toISOString()).toBe("2026-12-04T18:00:00.000Z");
  });

  it("writes nothing of the personal calendar to the database", async () => {
    await saveSelectedCalendars([PRIMARY, PESSOAL, TRABALHO]);
    await readAgendaWeek({ anchor: "2026-12-02" });
    const everything = JSON.stringify(
      [db.rows.company(), db.rows.application(), db.rows.interview(), db.rows.applicationEvent(), db.rows.provenance(), db.rows.googleCalendarConnection(), db.rows.interviewCalendarLink()],
    );
    for (const text of ["Dentista", "Academia", "Reunião", "dentista", "academia", "reuniao"]) {
      expect(everything).not.toContain(text);
    }
  });

  it("with Google not answering, says so with a retry, and lists the known interviews", async () => {
    const app = await db.application.create({ data: { folderName: "acme--engineer" } });
    await db.interview.create({
      data: { applicationId: app.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-03T17:00:00Z") },
    });
    google.fail("calendarList", 503, {}, 10);
    const week = await readAgendaWeek({ anchor: "2026-12-02" });
    expect(week.google).toMatchObject({ ok: false, reason: "unavailable", retryable: true });
    expect(week.interviews.map((item) => item.folderName)).toEqual(["acme--engineer"]);
  });

  it("never connected: says how to connect and still lists the interviews", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "");
    const app = await db.application.create({ data: { folderName: "acme--engineer" } });
    await db.interview.create({
      data: { applicationId: app.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-03T17:00:00Z") },
    });
    const week = await readAgendaWeek({ anchor: "2026-12-02" });
    expect(week.google).toMatchObject({ ok: false, reason: "off" });
    expect(week.interviews).toHaveLength(1);
  });
});
