import { describe, expect, it } from "vitest";
import { deleteEvent, insertEvent, patchEvent, type WritableCalendar } from "@/lib/google-calendar/api";
import {
  asWritableCalendar,
  CalendarWriteRefused,
  ensureInterviewsCalendar,
  INTERVIEWS_CALENDAR_REFUSED,
  MISSING_INTERVIEWS_CALENDAR,
} from "@/lib/google-calendar/entrevistas";
import { GoogleApiError } from "@/lib/google-calendar/http";
import { createFakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * "Entrevistas" is the calendar the app created: found again by the id it
 * kept, created again when that one is gone, never adopted by its name. It is
 * the only calendar a write can reach, here and at Google
 * (`calendar.app.created`).
 */

async function session(google: ReturnType<typeof createFakeGoogle>) {
  // A token the fake knows, as after a refresh.
  const res = await google.fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: google.issued.refreshToken }).toString(),
  });
  const { access_token } = (await res.json()) as { access_token: string };
  return { accessToken: access_token, fetch: google.fetch };
}

const PRIMARY = { id: "marco@example.com", summary: "marco", accessRole: "owner", primary: true, timeZone: "America/Toronto" };
const creates = (google: ReturnType<typeof createFakeGoogle>) =>
  google.writes().filter((request) => request.url.pathname === "/calendar/v3/calendars");

describe("finding Entrevistas", () => {
  it("creates it the first time, in the zone of the primary calendar", async () => {
    const google = createFakeGoogle({ calendars: [PRIMARY], appCalendarIds: ["c_app"] });
    expect(await ensureInterviewsCalendar(await session(google), null)).toEqual({ status: "created", id: "c_app" });
    expect(creates(google)[0]!.body).toMatchObject({ summary: "Entrevistas", timeZone: "America/Toronto" });
    expect(google.createdByApp("c_app")).toBe(true);
  });

  it("finds again the one it created, by the id it kept, even renamed: nothing is created", async () => {
    const google = createFakeGoogle({ calendars: [PRIMARY], appCalendarIds: ["c_app"] });
    const access = await session(google);
    await ensureInterviewsCalendar(access, null);
    google.calendars.get("c_app")!.summary = "Entrevistas (renomeado)";
    expect(await ensureInterviewsCalendar(access, "c_app")).toEqual({ status: "found", id: "c_app" });
    // The newest kept id that is still there wins.
    expect(await ensureInterviewsCalendar(access, ["c_gone", null, "c_app"])).toEqual({ status: "found", id: "c_app" });
    expect(creates(google)).toHaveLength(1);
  });

  it("when the one it kept is gone from the account, creates another", async () => {
    const google = createFakeGoogle({ calendars: [PRIMARY], appCalendarIds: ["c_app", "c_app_2"] });
    const access = await session(google);
    await ensureInterviewsCalendar(access, null);
    google.calendars.delete("c_app");
    expect(await ensureInterviewsCalendar(access, "c_app")).toEqual({ status: "created", id: "c_app_2" });
    expect(creates(google)).toHaveLength(2);
  });

  it("never adopts a calendar named Entrevistas it did not create, owned or shared: creates its own", async () => {
    const google = createFakeGoogle({
      calendars: [
        PRIMARY,
        { id: "c_by_hand", summary: "Entrevistas", accessRole: "owner" },
        { id: "c_shared", summary: "Entrevistas", accessRole: "reader" },
      ],
      appCalendarIds: ["c_app"],
    });
    expect(await ensureInterviewsCalendar(await session(google), null)).toEqual({ status: "created", id: "c_app" });
  });

  it("only looking (the settings rendering): says it is missing and writes nothing", async () => {
    const google = createFakeGoogle({ calendars: [PRIMARY, { id: "c_by_hand", summary: "Entrevistas", accessRole: "owner" }] });
    expect(await ensureInterviewsCalendar(await session(google), "c_gone", undefined, { create: false })).toEqual({
      status: "missing",
      message: MISSING_INTERVIEWS_CALENDAR,
    });
    expect(google.writes()).toHaveLength(0);
  });

  it("a grant without calendar.app.created: Google refuses to create it, and the screen says how to fix it", async () => {
    const google = createFakeGoogle({
      calendars: [PRIMARY],
      scope: "https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly",
    });
    expect(await ensureInterviewsCalendar(await session(google), null)).toEqual({
      status: "missing",
      message: INTERVIEWS_CALENDAR_REFUSED,
    });
  });
});

describe("writing", () => {
  it("is refused for any calendar other than Entrevistas, before any request", async () => {
    expect(() => asWritableCalendar("marco@example.com", "c_entrevistas")).toThrow(CalendarWriteRefused);
    expect(() => asWritableCalendar("c_entrevistas", null)).toThrow(CalendarWriteRefused);
    expect(asWritableCalendar("c_entrevistas", "c_entrevistas").id).toBe("c_entrevistas");
  });

  it("reaches only the calendar it was given", async () => {
    const google = createFakeGoogle({ calendars: [PRIMARY], appCalendarIds: ["c_entrevistas"] });
    const access = await session(google);
    await ensureInterviewsCalendar(access, null);
    const calendar: WritableCalendar = asWritableCalendar("c_entrevistas", "c_entrevistas");
    const write = {
      summary: "Entrevista",
      description: "",
      start: new Date("2026-12-01T17:00:00Z"),
      end: new Date("2026-12-01T18:00:00Z"),
      privateProperties: { maarknInterviewId: "i1" },
    };
    const event = await insertEvent(access, calendar, write);
    await patchEvent(access, calendar, event.id, write);
    await deleteEvent(access, calendar, event.id);
    const paths = google.writes().map((request) => decodeURIComponent(request.url.pathname));
    expect(paths.filter((path) => path !== "/calendar/v3/calendars").every((path) => path.startsWith("/calendar/v3/calendars/c_entrevistas/"))).toBe(true);
    expect(google.eventsOf("marco@example.com")).toHaveLength(0);
  });

  it("is refused by Google too in a calendar the app did not create, even one the account owns", async () => {
    const google = createFakeGoogle({ calendars: [PRIMARY, { id: "c_by_hand", summary: "Entrevistas", accessRole: "owner" }] });
    const access = await session(google);
    // Past the server's own check on purpose: what Google answers with these scopes.
    const forced = asWritableCalendar("c_by_hand", "c_by_hand");
    const write = { summary: "x", description: "", start: new Date(), end: new Date(), privateProperties: {} };
    const refused = await insertEvent(access, forced, write).catch((err: unknown) => err);
    expect(refused).toBeInstanceOf(GoogleApiError);
    expect(refused).toMatchObject({ reason: "forbidden", code: "insufficientPermissions" });
    expect(google.eventsOf("c_by_hand")).toHaveLength(0);
  });
});
