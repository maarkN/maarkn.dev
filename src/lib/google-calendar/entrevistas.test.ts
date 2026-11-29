import { describe, expect, it } from "vitest";
import { deleteEvent, insertEvent, patchEvent, type WritableCalendar } from "@/lib/google-calendar/api";
import {
  asWritableCalendar,
  CalendarWriteRefused,
  ensureInterviewsCalendar,
  MISSING_INTERVIEWS_CALENDAR,
} from "@/lib/google-calendar/entrevistas";
import { createFakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * "Entrevistas" is found again, or created when Google allows, and it is the
 * only calendar a write can reach.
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

describe("finding Entrevistas", () => {
  it("by the id kept from the last time, even if it was renamed", async () => {
    const google = createFakeGoogle({
      calendars: [{ id: "c_kept", summary: "Interviews (renamed)", accessRole: "owner" }],
    });
    expect(await ensureInterviewsCalendar(await session(google), "c_kept")).toEqual({ status: "found", id: "c_kept" });
    expect(google.writes()).toHaveLength(0);
  });

  it("by name, only one the account can write to", async () => {
    const google = createFakeGoogle({
      calendars: [
        { id: "c_shared", summary: "Entrevistas", accessRole: "reader" },
        { id: "c_mine", summary: "Entrevistas", accessRole: "owner" },
      ],
    });
    expect(await ensureInterviewsCalendar(await session(google), null)).toEqual({ status: "found", id: "c_mine" });
  });

  it("creates it when it is missing and Google allows", async () => {
    const google = createFakeGoogle({
      calendars: [{ id: "marco@example.com", summary: "marco", accessRole: "owner", primary: true, timeZone: "America/Toronto" }],
      canCreateCalendars: true,
    });
    const found = await ensureInterviewsCalendar(await session(google), null);
    expect(found.status).toBe("created");
    const create = google.writes().find((request) => request.url.pathname === "/calendar/v3/calendars")!;
    expect(create.body).toMatchObject({ summary: "Entrevistas", timeZone: "America/Toronto" });
    // And the next time it is found, not created again.
    expect((await ensureInterviewsCalendar(await session(google), null)).status).toBe("found");
  });

  it("with the scopes of the design, Google refuses to create it: says how to fix it", async () => {
    const google = createFakeGoogle({ calendars: [{ id: "marco@example.com", summary: "marco", accessRole: "owner", primary: true }] });
    expect(await ensureInterviewsCalendar(await session(google), null)).toEqual({
      status: "missing",
      message: MISSING_INTERVIEWS_CALENDAR,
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
    const google = createFakeGoogle({
      calendars: [
        { id: "marco@example.com", summary: "marco", accessRole: "owner", primary: true },
        { id: "c_entrevistas", summary: "Entrevistas", accessRole: "owner" },
      ],
    });
    const access = await session(google);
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
    expect(paths.every((path) => path.startsWith("/calendar/v3/calendars/c_entrevistas/"))).toBe(true);
    expect(google.eventsOf("marco@example.com")).toHaveLength(0);
  });
});
