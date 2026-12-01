import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { createFakeGoogle, type FakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * An interview and its compromisso in "Entrevistas", on the in-memory database
 * and the fake Google: what marking sends (inspected request by request), how
 * the interview follows the compromisso on the next read, and what a Google
 * failure leaves behind.
 */

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({ db: {} as Record<string, unknown>, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => held.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
// `deleteApplication` writes its message in the language of the request (A4).
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined) }),
  headers: async () => new Headers(),
}));

const { syncInterviewCalendar, reconcileApplication, markCalendarStale } = await import("@/lib/google-calendar/interview-sync");
const { getApplicationDossier } = await import("@/app/admin/applications/[id]/dossier");
const { retryInterviewCalendar } = await import("@/app/admin/applications/[id]/actions");
const { deleteApplication } = await import("@/app/_actions/applications");
const { configure, connect, ORIGIN } = await import("@/lib/google-calendar/test/harness");
const { disconnect, forgetAccessToken } = await import("@/lib/google-calendar/session");
const { settingsCalendars } = await import("@/lib/google-calendar/agenda");

const ENTREVISTAS = "c_entrevistas@group.calendar.google.com";

let db: FakeDb;
let google: FakeGoogle;
let appId: string;
let interviewId: string;

const at = (iso: string) => new Date(iso);

async function setDate(scheduledAt: Date | null, status = scheduledAt ? "scheduled" : "planned") {
  await db.interview.update({ where: { id: interviewId }, data: { scheduledAt, status } });
}
const interview = () => db.rows.interview().find((row) => row.id === interviewId)!;
const link = () => db.rows.interviewCalendarLink().find((row) => row.interviewId === interviewId);
const history = () => db.rows.applicationEvent().filter((row) => row.applicationId === appId);

beforeEach(async () => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  held.session = { user: { email: "admin@example.com" } };
  google = createFakeGoogle({
    calendars: [{ id: "marco@example.com", summary: "marco@example.com", accessRole: "owner", primary: true }],
    // Connecting creates "Entrevistas": the one calendar the app may write in.
    appCalendarIds: [ENTREVISTAS],
  });
  const key = configure();
  vi.stubGlobal("fetch", google.fetch);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await connect(google, key)).toBe("connected");
  expect(google.createdByApp(ENTREVISTAS)).toBe(true);
  google.clearRequests();

  const company = await db.company.create({ data: { folderName: "acme", name: "Acme" } });
  const job = await db.job.create({ data: { sourceUrl: "https://jobs.example/1", title: "Engineer" } });
  const app = await db.application.create({ data: { folderName: "acme--engineer", companyId: company.id, jobId: job.id } });
  appId = app.id;
  const row = await db.interview.create({
    data: { applicationId: app.id, kind: "technical", round: 2, sourceKey: "acme#interview#1", notesMd: "Perguntaram de filas." },
  });
  interviewId = row.id;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("marking an interview", () => {
  it("creates the compromisso in Entrevistas with company, job, stage and the dossier, with no attendees and no notification", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    const outcome = await syncInterviewCalendar(interviewId);
    expect(outcome).toMatchObject({ status: "synced", action: "created" });

    const insert = google.writes().find((request) => request.method === "POST")!;
    expect(decodeURIComponent(insert.url.pathname)).toBe(`/calendar/v3/calendars/${ENTREVISTAS}/events`);
    expect(insert.url.searchParams.get("sendUpdates")).toBe("none");
    expect(insert.body).not.toHaveProperty("attendees");
    expect(insert.body).not.toHaveProperty("conferenceData");
    expect(insert.body).toMatchObject({
      summary: "Entrevista: Acme (Técnica, rodada 2)",
      start: { dateTime: "2026-12-03T17:00:00.000Z" },
      end: { dateTime: "2026-12-03T18:00:00.000Z" },
      guestsCanInviteOthers: false,
      extendedProperties: { private: { maarknInterviewId: interviewId } },
    });
    const description = String(insert.body!.description);
    expect(description).toContain("Empresa: Acme");
    expect(description).toContain("Vaga: Engineer");
    expect(description).toContain("Etapa: Técnica, rodada 2");
    expect(description).toContain(`Dossiê: ${ORIGIN}/admin/applications/${appId}`);

    expect(link()).toMatchObject({ calendarId: ENTREVISTAS, pending: null, eventStart: at("2026-12-03T17:00:00Z") });
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
    expect(google.eventsOf("marco@example.com")).toHaveLength(0);
  });

  it("twice with the same time: one compromisso and no second write", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    const writes = google.writes().length;
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "unchanged" });
    expect(google.writes()).toHaveLength(writes);
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
  });

  it("moved: patches the same compromisso, still without notifying", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await setDate(at("2026-12-04T13:00:00Z"));
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "updated" });
    const patch = google.writes().find((request) => request.method === "PATCH")!;
    expect(patch.url.searchParams.get("sendUpdates")).toBe("none");
    expect(patch.body).toMatchObject({ start: { dateTime: "2026-12-04T13:00:00.000Z" } });
    expect(patch.body).not.toHaveProperty("attendees");
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
  });

  it("unmarked: removes the compromisso and the link forgets it; the interview stays", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await setDate(null);
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "deleted" });
    const del = google.writes().find((request) => request.method === "DELETE")!;
    expect(del.url.searchParams.get("sendUpdates")).toBe("none");
    expect(link()).toMatchObject({ eventId: null, pending: null });
    expect(interview()).toMatchObject({ status: "planned", notesMd: "Perguntaram de filas." });
  });

  it("without a connection: nothing in Google and no pending", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "");
    await setDate(at("2026-12-03T17:00:00Z"));
    expect((await syncInterviewCalendar(interviewId)).status).toBe("none");
    expect(link()).toBeUndefined();
  });
});

describe("Google failing", () => {
  it("leaves the interview marked, with a visible and repeatable pending", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    google.fail("eventInsert", 503, {}, 1);
    const outcome = await syncInterviewCalendar(interviewId);
    expect(outcome).toMatchObject({ status: "pending", action: "create", retryable: true });
    expect(interview()).toMatchObject({ status: "scheduled", scheduledAt: at("2026-12-03T17:00:00Z") });
    expect(link()).toMatchObject({ pending: "create", attempts: 1 });
    expect(String(link()!.pendingError)).toMatch(/Google/);

    // Visible in the dossier.
    const dossier = await getApplicationDossier(appId);
    expect(dossier.status === "ok" && dossier.application.interviews[0]!.calendarLink).toMatchObject({ pending: "create" });

    // Repeatable: the second try creates it, once.
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced" });
    expect(link()).toMatchObject({ pending: null, pendingError: null, attempts: 0 });
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
  });

  it("a create whose answer was lost is adopted, not made twice", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    // Google creates it, the answer never arrives.
    google.putEvent(ENTREVISTAS, {
      id: "evt-lost",
      start: { dateTime: "2026-12-03T17:00:00Z" },
      end: { dateTime: "2026-12-03T18:00:00Z" },
      extendedProperties: { private: { maarknInterviewId: interviewId } },
    });
    google.fail("eventInsert", 0, {}, 1);
    expect((await syncInterviewCalendar(interviewId)).status).toBe("pending");
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", eventId: "evt-lost" });
    expect(google.eventsOf(ENTREVISTAS).filter((event) => event.status !== "cancelled")).toHaveLength(1);
  });

  it("with the access revoked: pending, and asks to connect again", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    google.revokeFromGoogle();
    const outcome = await syncInterviewCalendar(interviewId);
    expect(outcome).toMatchObject({ status: "pending", action: "create" });
    expect(outcome.status === "pending" && outcome.message).toMatch(/conecte a conta de novo/);
    expect(interview().status).toBe("scheduled");
  });
});

describe("Entrevistas, the calendar the app created", () => {
  const connection = () => db.rows.googleCalendarConnection()[0]!;
  const createdCalendars = () => google.writes().filter((request) => request.url.pathname === "/calendar/v3/calendars");

  it("deleted in Google as a whole: marking creates another, keeps it, and writes nowhere else", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    // A first try fails, so the next one looks for a compromisso it may have made.
    google.fail("eventInsert", 503, {}, 1);
    expect((await syncInterviewCalendar(interviewId)).status).toBe("pending");
    google.calendars.delete(ENTREVISTAS);
    // A calendar of the same name made by hand is not the app's.
    google.calendars.set("c_by_hand", { id: "c_by_hand", summary: "Entrevistas", accessRole: "owner" });

    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "created" });
    const replacement = String(connection().interviewsCalendarId);
    expect(replacement).not.toBe(ENTREVISTAS);
    expect(replacement).not.toBe("c_by_hand");
    expect(google.createdByApp(replacement)).toBe(true);
    expect(createdCalendars()).toHaveLength(1);
    expect(link()).toMatchObject({ calendarId: replacement, pending: null, attempts: 0 });
    expect(google.eventsOf(replacement)).toHaveLength(1);
    expect(google.eventsOf("c_by_hand")).toHaveLength(0);
    expect(google.eventsOf("marco@example.com")).toHaveLength(0);
  });

  it("hidden from the list in Google: marking still writes in it, and no second one is made", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    google.hideCalendar(ENTREVISTAS);
    // Settings shown in between: they look for it in the list of the account.
    expect(await settingsCalendars()).toMatchObject({ ok: true, interviewsCalendarId: ENTREVISTAS });
    await setDate(at("2026-12-05T17:00:00Z"));
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "updated" });
    expect(connection().interviewsCalendarId).toBe(ENTREVISTAS);
    expect(link()).toMatchObject({ calendarId: ENTREVISTAS, pending: null });
    expect(createdCalendars()).toHaveLength(0);
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
  });

  it("there in the account, a not-found stays the failure: no second calendar", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    google.fail("eventInsert", 404, { error: { code: 404, errors: [{ reason: "notFound" }] } }, 1);
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "pending", action: "create" });
    expect(connection().interviewsCalendarId).toBe(ENTREVISTAS);
    expect(createdCalendars()).toHaveLength(0);
  });

  /**
   * This interview has its compromisso in "Entrevistas", the calendar is
   * deleted in Google as a whole, and another interview is marked: the app
   * creates another "Entrevistas" and keeps it. The link of this one still
   * names the deleted calendar.
   */
  async function replacedWithThisOneInside(read: "before" | "never" = "never") {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    google.calendars.delete(ENTREVISTAS);
    if (read === "before") {
      // The dossier opened before the other is marked: the compromisso went with the calendar.
      expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ interviewId, change: "gone" }] });
      expect(interview()).toMatchObject({ status: "planned", scheduledAt: null });
    }
    const other = await db.interview.create({
      data: { applicationId: appId, kind: "final", round: null, sourceKey: "acme#interview#2" },
    });
    await db.interview.update({ where: { id: other.id }, data: { scheduledAt: at("2026-12-04T17:00:00Z"), status: "scheduled" } });
    expect(await syncInterviewCalendar(other.id)).toMatchObject({ status: "synced", action: "created" });
    const replacement = String(connection().interviewsCalendarId);
    expect(replacement).not.toBe(ENTREVISTAS);
    expect(link()!.calendarId).toBe(ENTREVISTAS);
    google.clearRequests();
    return { replacement, otherId: other.id };
  }
  const inDeleted = () => google.requests.filter((request) => decodeURIComponent(request.url.pathname).includes(ENTREVISTAS));

  it("deleted with compromissos in it: moving one of them once another exists creates it in the new one", async () => {
    const { replacement } = await replacedWithThisOneInside();
    await setDate(at("2026-12-05T17:00:00Z"));
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "created" });
    expect(link()).toMatchObject({ calendarId: replacement, pending: null, pendingError: null, attempts: 0, eventStart: at("2026-12-05T17:00:00Z") });
    expect(google.eventsOf(replacement).filter((event) => event.status !== "cancelled")).toHaveLength(2);
    // One create in the new one: nothing asked of the deleted calendar or of its compromisso.
    expect(google.writes().map((request) => [request.method, decodeURIComponent(request.url.pathname)])).toEqual([
      ["POST", `/calendar/v3/calendars/${replacement}/events`],
    ]);
    expect(createdCalendars()).toHaveLength(0);
    // In line: a second try writes nothing.
    const writes = google.writes().length;
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "unchanged" });
    expect(google.writes()).toHaveLength(writes);
  });

  it("deleted with compromissos in it: unmarking one of them only forgets the link", async () => {
    await replacedWithThisOneInside();
    await setDate(null);
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "deleted" });
    expect(link()).toMatchObject({ eventId: null, pending: null, pendingError: null, attempts: 0 });
    expect(google.writes()).toHaveLength(0);
    expect(interview()).toMatchObject({ status: "planned", notesMd: "Perguntaram de filas." });
  });

  it("deleted with compromissos in it: the next read sends the interview back to planned, and marking it again reaches the new one", async () => {
    const { replacement, otherId } = await replacedWithThisOneInside();
    const read = await reconcileApplication(appId);
    expect(read).toMatchObject({ status: "ok" });
    expect(read.status === "ok" && read.changes).toEqual(
      expect.arrayContaining([
        { interviewId, change: "gone" },
        { interviewId: otherId, change: "unchanged" },
      ]),
    );
    expect(interview()).toMatchObject({ status: "planned", scheduledAt: null, notesMd: "Perguntaram de filas." });
    expect(history().at(-1)).toMatchObject({ type: "interview_unscheduled" });
    expect(google.writes()).toHaveLength(0);

    await setDate(at("2026-12-05T17:00:00Z"));
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "created" });
    expect(link()).toMatchObject({ calendarId: replacement, goneAt: null, pending: null });
    expect(inDeleted().filter((request) => request.method !== "GET")).toHaveLength(0);
  });

  it("deleted with compromissos in it: a completed interview gets no new compromisso from [ tentar de novo ]", async () => {
    const { replacement } = await replacedWithThisOneInside();
    await setDate(at("2026-12-05T17:00:00Z"), "completed");
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "update", tool: null });

    const retried = await retryInterviewCalendar(interviewId);

    expect(retried).toMatchObject({ ok: true, message: expect.stringContaining("nada a enviar") });
    expect(google.writes()).toHaveLength(0);
    // Only the compromisso of the other interview is in the new one.
    expect(google.eventsOf(replacement).filter((event) => event.status !== "cancelled")).toHaveLength(1);
    expect(link()).toMatchObject({ eventId: null, pending: null, pendingError: null, attempts: 0 });
    expect(interview()).toMatchObject({ status: "completed", scheduledAt: at("2026-12-05T17:00:00Z") });
    expect(await markCalendarStale(interviewId)).toBeNull();
  });

  it("deleted with compromissos in it, the dossier read first: marking it again reaches the new one", async () => {
    const { replacement } = await replacedWithThisOneInside("before");
    await setDate(at("2026-12-05T17:00:00Z"));
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "created" });
    expect(link()).toMatchObject({ calendarId: replacement, goneAt: null, pending: null });
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "unchanged" });
  });

  it("deleted with compromissos in it: a date changed outside the calendar tools is sent by [ tentar de novo ] to the new one", async () => {
    const { replacement } = await replacedWithThisOneInside();
    await setDate(at("2026-12-05T17:00:00Z"));
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "update" });
    expect(await retryInterviewCalendar(interviewId)).toMatchObject({ ok: true });
    expect(link()).toMatchObject({ calendarId: replacement, pending: null, eventStart: at("2026-12-05T17:00:00Z") });
  });

  it("deleted in Google, with Configurações shown before the next read: the interview still goes back to planned", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    google.calendars.delete(ENTREVISTAS);
    google.clearRequests();
    // Showing the settings forgets the "Entrevistas" that is not in the account any more.
    expect(await settingsCalendars()).toMatchObject({ ok: true, interviewsCalendarId: null });
    expect(connection().interviewsCalendarId).toBeNull();

    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ interviewId, change: "gone" }] });
    expect(interview()).toMatchObject({ status: "planned", scheduledAt: null, notesMd: "Perguntaram de filas." });
    const dossier = await getApplicationDossier(appId);
    expect(dossier.status === "ok" && dossier.application.interviews[0]!.status).toBe("planned");
    expect(google.writes()).toHaveLength(0);
  });

  it("disconnecting and connecting again finds the same one through its compromissos, and creates none", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await disconnect();
    expect(db.rows.googleCalendarConnection()).toHaveLength(0);
    google.calendars.set("c_by_hand", { id: "c_by_hand", summary: "Entrevistas", accessRole: "owner" });

    expect(await connect(google, configure())).toBe("connected");
    expect(connection().interviewsCalendarId).toBe(ENTREVISTAS);
    expect(createdCalendars()).toHaveLength(0);
  });
});

describe("deleting the application in the backoffice", () => {
  it("takes the interviews, writes nothing to Google, and says the compromisso stays in Entrevistas", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    const writes = google.writes().length;

    const result = await deleteApplication(appId);

    expect(result).toMatchObject({ ok: true, message: expect.stringContaining("continua no calendário “Entrevistas” do Google") });
    expect(google.writes()).toHaveLength(writes);
    expect(google.eventsOf(ENTREVISTAS).filter((event) => event.status !== "cancelled")).toHaveLength(1);
  });

  it("without a compromisso, the message is the usual one", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await markCalendarStale(interviewId);
    const result = await deleteApplication(appId);
    expect(result.ok && result.message).not.toContain("Entrevistas");
  });

  it("a compromisso already deleted in Google is not counted", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await db.interviewCalendarLink.update({ where: { interviewId }, data: { goneAt: new Date() } });
    const result = await deleteApplication(appId);
    expect(result.ok && result.message).not.toContain("Entrevistas");
  });
});

describe("a date given outside the calendar tools", () => {
  it("with Google connected: a pending to create, in the dossier, that [ tentar de novo ] sends", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "create" });
    expect(google.writes()).toHaveLength(0);
    expect(link()).toMatchObject({ pending: "create", eventId: null, calendarId: ENTREVISTAS });

    const dossier = await getApplicationDossier(appId);
    expect(dossier.status === "ok" && dossier.application.interviews[0]!.calendarLink).toMatchObject({
      eventId: null,
      pending: "create",
      pendingError: expect.stringContaining("fora da agenda"),
    });

    expect(await retryInterviewCalendar(interviewId)).toMatchObject({ ok: true });
    expect(link()).toMatchObject({ pending: null, eventStart: at("2026-12-03T17:00:00Z") });
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
  });

  it("after the compromisso was removed, a new date is pending again", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await setDate(null);
    await syncInterviewCalendar(interviewId);
    expect(link()).toMatchObject({ eventId: null, pending: null });
    await setDate(at("2026-12-10T17:00:00Z"));
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "create" });
  });

  it("never connected: nothing to send, no link", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "");
    await setDate(at("2026-12-03T17:00:00Z"));
    expect(await markCalendarStale(interviewId)).toBeNull();
    expect(link()).toBeUndefined();
  });
});

/**
 * A completed interview keeps the compromisso it has in Google, at the time it
 * happened, and gets none when it has none. Both calendar tools refuse a
 * completed interview, so only [ tentar de novo ] sends what is left.
 */
describe("an interview completed with something pending in Google", () => {
  const dossierLink = async () => {
    const dossier = await getApplicationDossier(appId);
    return dossier.status === "ok" ? dossier.application.interviews[0]!.calendarLink : undefined;
  };

  it("never created: the pending to create goes, and [ tentar de novo ] says there is nothing to send", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "create" });
    // Completed by a path that did not look at the link: the retry clears it.
    await setDate(at("2026-12-03T17:00:00Z"), "completed");

    const retried = await retryInterviewCalendar(interviewId);

    expect(retried).toMatchObject({ ok: true, message: expect.stringContaining("nada a enviar") });
    expect(retried.message).not.toContain("em dia");
    expect(link()).toMatchObject({ pending: null, pendingError: null, eventId: null });
    expect(await dossierLink()).toMatchObject({ pending: null });
    expect(google.writes()).toHaveLength(0);
  });

  it("never created: marking it stale on completion drops the pending to create", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await markCalendarStale(interviewId);
    await setDate(at("2026-12-03T17:00:00Z"), "completed");
    expect(await markCalendarStale(interviewId)).toBeNull();
    expect(link()).toMatchObject({ pending: null, pendingError: null });
  });

  it("moved before it happened: [ tentar de novo ] moves the compromisso to when it happened", async () => {
    await setDate(at("2026-12-04T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    const eventId = link()!.eventId;
    await setDate(at("2026-12-05T17:00:00Z"));
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "update" });
    await setDate(at("2026-12-05T17:00:00Z"), "completed");
    const pending = await markCalendarStale(interviewId);
    expect(pending).toMatchObject({ action: "update", tool: null });
    expect(String(pending!.message)).not.toContain("schedule_interview");

    expect(await retryInterviewCalendar(interviewId)).toMatchObject({ ok: true, message: "Compromisso em dia no Google." });

    expect(link()).toMatchObject({ pending: null, eventId, eventStart: at("2026-12-05T17:00:00Z") });
    const event = google.eventsOf(ENTREVISTAS).find((row) => row.id === eventId)!;
    expect(event).toMatchObject({ status: "confirmed", start: { dateTime: "2026-12-05T17:00:00.000Z" } });
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
    expect(interview()).toMatchObject({ status: "completed" });
  });

  it("emptied from Google's trash: [ tentar de novo ] makes no new compromisso", async () => {
    await setDate(at("2026-12-04T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await setDate(at("2026-12-05T17:00:00Z"));
    await markCalendarStale(interviewId);
    await setDate(at("2026-12-05T17:00:00Z"), "completed");
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "update", tool: null });
    google.fail("eventPatch", 404, { error: { code: 404, errors: [{ reason: "notFound" }] } }, 1);
    google.clearRequests();

    const retried = await retryInterviewCalendar(interviewId);

    expect(retried).toMatchObject({ ok: true, message: expect.stringContaining("nada a enviar") });
    expect(google.writes().filter((request) => request.method === "POST")).toHaveLength(0);
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
    expect(link()).toMatchObject({ eventId: null, pending: null, pendingError: null });
    expect(interview()).toMatchObject({ status: "completed", scheduledAt: at("2026-12-05T17:00:00Z") });
  });

  it("deleted in Google before [ tentar de novo ]: the compromisso stays in the trash, and the link forgets it", async () => {
    await setDate(at("2026-12-04T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    const eventId = link()!.eventId as string;
    await setDate(at("2026-12-05T17:00:00Z"));
    await markCalendarStale(interviewId);
    await setDate(at("2026-12-05T17:00:00Z"), "completed");
    await markCalendarStale(interviewId);
    google.deleteEvent(ENTREVISTAS, eventId);
    google.clearRequests();

    const retried = await retryInterviewCalendar(interviewId);

    expect(retried).toMatchObject({ ok: true, message: expect.stringContaining("nada a enviar") });
    const patch = google.writes().find((request) => request.method === "PATCH")!;
    expect(patch.body).not.toHaveProperty("status");
    expect(google.writes().filter((request) => request.method === "POST")).toHaveLength(0);
    expect(google.eventsOf(ENTREVISTAS).find((row) => row.id === eventId)).toMatchObject({ status: "cancelled" });
    expect(link()).toMatchObject({ eventId: null, pending: null });
    expect(interview()).toMatchObject({ status: "completed", scheduledAt: at("2026-12-05T17:00:00Z") });
  });

  it("completed at the time of its compromisso: a removal left pending no longer applies, and the compromisso stays", async () => {
    await setDate(at("2026-12-04T17:00:00Z"));
    await syncInterviewCalendar(interviewId);
    await setDate(null);
    expect(await markCalendarStale(interviewId)).toMatchObject({ action: "delete" });
    await setDate(at("2026-12-04T17:00:00Z"), "completed");

    expect(await markCalendarStale(interviewId)).toBeNull();

    expect(link()).toMatchObject({ pending: null, eventId: expect.any(String) });
    expect(google.writes().filter((request) => request.method === "DELETE")).toHaveLength(0);
    expect(google.eventsOf(ENTREVISTAS).filter((event) => event.status !== "cancelled")).toHaveLength(1);
  });

  it("[ tentar de novo ] without the backoffice session sends to the login and touches nothing", async () => {
    await setDate(at("2026-12-03T17:00:00Z"));
    await markCalendarStale(interviewId);
    held.session = null;
    await expect(retryInterviewCalendar(interviewId)).rejects.toThrow("redirect:/admin/login");
    expect(google.writes()).toHaveLength(0);
    expect(link()).toMatchObject({ pending: "create", attempts: 0 });
  });
});

describe("the next read follows the compromisso", () => {
  async function marked(iso = "2026-12-03T17:00:00Z") {
    await setDate(at(iso));
    await syncInterviewCalendar(interviewId);
    return link()!.eventId as string;
  }

  it("unchanged: one conditional read, nothing rewritten", async () => {
    await marked();
    const before = { ...interview() };
    const events = history().length;
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "unchanged" }] });
    const get = google.requests.filter((request) => request.method === "GET" && request.url.pathname.includes("/events/")).at(-1)!;
    expect(get.headers["if-none-match"]).toBe(link()!.etag);
    expect(interview()).toEqual(before);
    expect(history()).toHaveLength(events);
  });

  it("moved on the phone: the interview takes the new day and the history says so", async () => {
    const eventId = await marked();
    google.moveEvent(ENTREVISTAS, eventId, "2026-12-05T13:00:00-03:00", "2026-12-05T14:30:00-03:00");
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "moved" }] });
    expect(interview()).toMatchObject({ status: "scheduled", scheduledAt: at("2026-12-05T16:00:00Z"), durationMin: 90 });
    const moved = history().at(-1)!;
    expect(moved).toMatchObject({ type: "interview_rescheduled", subject: "Entrevista remarcada no Google Calendar" });
    expect(String(moved.bodyMd)).toContain("05/12/2026");
    // A second read does not repeat it.
    await reconcileApplication(appId);
    expect(history().filter((row) => row.type === "interview_rescheduled")).toHaveLength(1);
  });

  it("deleted in Google: the interview goes back to planned, with its notes, and is not deleted", async () => {
    const eventId = await marked();
    google.deleteEvent(ENTREVISTAS, eventId);
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "gone" }] });
    expect(interview()).toMatchObject({ status: "planned", scheduledAt: null, notesMd: "Perguntaram de filas." });
    expect(db.rows.interview()).toHaveLength(1);
    expect(history().at(-1)).toMatchObject({ type: "interview_unscheduled" });
    expect(link()!.goneAt).toBeInstanceOf(Date);
  });

  it("restored from Google's trash: marked again at its time", async () => {
    const eventId = await marked();
    google.deleteEvent(ENTREVISTAS, eventId);
    await reconcileApplication(appId);
    google.restoreEvent(ENTREVISTAS, eventId);
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "restored" }] });
    expect(interview()).toMatchObject({ status: "scheduled", scheduledAt: at("2026-12-03T17:00:00Z") });
    expect(link()!.goneAt).toBeNull();
  });

  it("a completed interview does not follow its compromisso moved in Google", async () => {
    const eventId = await marked();
    await db.interview.update({ where: { id: interviewId }, data: { status: "completed" } });
    google.moveEvent(ENTREVISTAS, eventId, "2026-12-05T13:00:00-03:00", "2026-12-05T14:00:00-03:00");
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "skipped" }] });
    expect(interview()).toMatchObject({ status: "completed", scheduledAt: at("2026-12-03T17:00:00Z") });
    expect(history().some((row) => row.type === "interview_rescheduled")).toBe(false);
  });

  it("a completed interview does not change when its compromisso is deleted", async () => {
    const eventId = await marked();
    await db.interview.update({ where: { id: interviewId }, data: { status: "completed" } });
    google.deleteEvent(ENTREVISTAS, eventId);
    await reconcileApplication(appId);
    expect(interview()).toMatchObject({ status: "completed", scheduledAt: at("2026-12-03T17:00:00Z") });
    expect(history().some((row) => row.type === "interview_unscheduled")).toBe(false);
  });

  /**
   * `upsert_interview` gave the interview a new stage: only the text of its
   * compromisso is owed, never its time, so the read still follows what
   * Marco does on the phone, and sending the text never undoes it.
   */
  async function newStage() {
    await db.interview.update({ where: { id: interviewId }, data: { kind: "final" } });
    expect(await markCalendarStale(interviewId, { time: false, text: true })).toMatchObject({ action: "update" });
  }
  const eventOf = (eventId: string) => google.eventsOf(ENTREVISTAS).find((row) => row.id === eventId)!;
  const textPatch = () => {
    const patch = google.writes().find((request) => request.method === "PATCH")!;
    expect(patch.body).toMatchObject({ summary: "Entrevista: Acme (Final, rodada 2)" });
    expect(String(patch.body!.description)).toContain("Etapa: Final, rodada 2");
    expect(patch.body).not.toHaveProperty("start");
    expect(patch.body).not.toHaveProperty("end");
    expect(patch.body).not.toHaveProperty("status");
  };

  it("moved on the phone with a new stage pending: the read follows it, and [ tentar de novo ] sends only the text", async () => {
    const eventId = await marked();
    await newStage();
    google.moveEvent(ENTREVISTAS, eventId, "2026-12-05T13:00:00-03:00", "2026-12-05T14:00:00-03:00");

    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "moved" }] });
    expect(interview()).toMatchObject({ status: "scheduled", scheduledAt: at("2026-12-05T16:00:00Z") });
    expect(history().at(-1)).toMatchObject({ type: "interview_rescheduled" });
    // The new text is still owed.
    expect(link()).toMatchObject({ pending: "update", eventStart: at("2026-12-05T16:00:00Z") });

    google.clearRequests();
    expect(await retryInterviewCalendar(interviewId)).toMatchObject({ ok: true });
    textPatch();
    expect(eventOf(eventId)).toMatchObject({
      summary: "Entrevista: Acme (Final, rodada 2)",
      start: { dateTime: "2026-12-05T13:00:00-03:00" },
    });
    expect(link()).toMatchObject({ pending: null, eventStart: at("2026-12-05T16:00:00Z") });
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "unchanged" }] });
    expect(interview().scheduledAt).toEqual(at("2026-12-05T16:00:00Z"));
  });

  it("moved on the phone after the last read, with a new stage pending: [ tentar de novo ] leaves it there, and the next read follows it", async () => {
    const eventId = await marked();
    await newStage();
    google.moveEvent(ENTREVISTAS, eventId, "2026-12-05T13:00:00-03:00", "2026-12-05T14:00:00-03:00");
    google.clearRequests();

    expect(await retryInterviewCalendar(interviewId)).toMatchObject({ ok: true });

    textPatch();
    expect(eventOf(eventId)).toMatchObject({
      summary: "Entrevista: Acme (Final, rodada 2)",
      start: { dateTime: "2026-12-05T13:00:00-03:00" },
    });
    expect(link()).toMatchObject({ pending: null });
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "moved" }] });
    expect(interview()).toMatchObject({ status: "scheduled", scheduledAt: at("2026-12-05T16:00:00Z") });
    expect(history().filter((row) => row.type === "interview_rescheduled")).toHaveLength(1);
    // In line: nothing more to send, and the compromisso stays where Marco put it.
    const writes = google.writes().length;
    expect(await syncInterviewCalendar(interviewId)).toMatchObject({ status: "synced", action: "unchanged" });
    expect(google.writes()).toHaveLength(writes);
    expect(eventOf(eventId)).toMatchObject({ start: { dateTime: "2026-12-05T13:00:00-03:00" } });
  });

  it("deleted on the phone with a new stage pending: the interview goes back to planned, and the pending goes", async () => {
    const eventId = await marked();
    await newStage();
    google.deleteEvent(ENTREVISTAS, eventId);

    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "gone" }] });

    expect(interview()).toMatchObject({ status: "planned", scheduledAt: null, notesMd: "Perguntaram de filas." });
    expect(history().at(-1)).toMatchObject({ type: "interview_unscheduled" });
    expect(link()).toMatchObject({ pending: null, pendingError: null, goneAt: expect.any(Date) });
  });

  it("deleted on the phone after the last read, with a new stage pending: [ tentar de novo ] does not bring it back", async () => {
    const eventId = await marked();
    await newStage();
    google.deleteEvent(ENTREVISTAS, eventId);
    google.clearRequests();

    const retried = await retryInterviewCalendar(interviewId);

    expect(retried).toMatchObject({ ok: true, message: expect.stringContaining("apagado no Google") });
    expect(google.writes().filter((request) => request.method === "POST")).toHaveLength(0);
    expect(eventOf(eventId)).toMatchObject({ status: "cancelled" });
    expect(link()).toMatchObject({ pending: null });
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "gone" }] });
    expect(interview()).toMatchObject({ status: "planned", scheduledAt: null });
  });

  it("emptied from Google's trash, with a new stage pending: [ tentar de novo ] makes no new one, and the next read sends the interview back to planned", async () => {
    await marked();
    await newStage();
    google.fail("eventPatch", 410, { error: { code: 410, errors: [{ reason: "deleted" }] } }, 1);
    google.fail("eventGet", 404, { error: { code: 404, errors: [{ reason: "notFound" }] } }, 1);
    google.clearRequests();

    const retried = await retryInterviewCalendar(interviewId);

    expect(retried).toMatchObject({ ok: true, message: expect.stringContaining("apagado no Google") });
    expect(google.writes().filter((request) => request.method === "POST")).toHaveLength(0);
    expect(google.eventsOf(ENTREVISTAS)).toHaveLength(1);
    expect(link()).toMatchObject({ pending: null });
    expect(await reconcileApplication(appId)).toMatchObject({ status: "ok", changes: [{ change: "gone" }] });
    expect(interview()).toMatchObject({ status: "planned", scheduledAt: null });
  });

  it("a pending change made here is not overwritten by the read", async () => {
    const eventId = await marked();
    google.fail("eventPatch", 503, {}, 3);
    await setDate(at("2026-12-10T17:00:00Z"));
    expect((await syncInterviewCalendar(interviewId)).status).toBe("pending");
    google.moveEvent(ENTREVISTAS, eventId, "2026-12-05T13:00:00-03:00", "2026-12-05T14:00:00-03:00");
    await reconcileApplication(appId);
    expect(interview().scheduledAt).toEqual(at("2026-12-10T17:00:00Z"));
  });

  it("the dossier waits one short try, also for a new access token", async () => {
    await marked();
    forgetAccessToken();
    let tokenCalls = 0;
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
      if (String(input).startsWith("https://oauth2.googleapis.com/token")) {
        tokenCalls += 1;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      }
      return google.fetch(input, init);
    });
    // Every request says how long it may take; the test makes the wait short.
    const asked: number[] = [];
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
      asked.push(ms);
      return timeout(Math.min(ms, 20));
    });
    expect(await reconcileApplication(appId)).toMatchObject({ status: "unavailable", retryable: true });
    expect(tokenCalls).toBe(1);
    expect(asked).toEqual([2_500]);
    expect(interview().scheduledAt).toEqual(at("2026-12-03T17:00:00Z"));
  }, 30_000);

  it("Google down: the interviews stay as they are and the read says why", async () => {
    await marked();
    google.fail("eventGet", 503, {}, 5);
    const result = await reconcileApplication(appId);
    expect(result).toMatchObject({ status: "unavailable", retryable: true });
    expect(interview().scheduledAt).toEqual(at("2026-12-03T17:00:00Z"));
  });
});
