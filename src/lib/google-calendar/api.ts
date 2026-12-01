import { GOOGLE_CALENDAR_API } from "@/lib/google-calendar/config";
import { googleRequest, type FetchLike, type RequestOptions } from "@/lib/google-calendar/http";
import {
  calendarListSchema,
  calendarSchema,
  emptySchema,
  eventListSchema,
  eventSchema,
  type CalendarListEntry,
  type GoogleEvent,
} from "@/lib/google-calendar/schemas";

/**
 * The calls this app makes to the Calendar API, given an access token. Nothing
 * here knows about the database or the session (`./session.ts` does): every
 * function receives what it needs, which is what lets the tests replay
 * recorded responses.
 *
 * Writes always go out with `sendUpdates=none` and never carry attendees
 * (ADR 0004): marking an interview must never e-mail the recruiter.
 */

/**
 * A calendar the backoffice may write to. Only `asWritableCalendar` in
 * `./entrevistas.ts` makes one, after checking it is "Entrevistas": every write
 * below takes this instead of a bare id, so a write elsewhere does not compile,
 * and the runtime check refuses it before any request.
 */
declare const writable: unique symbol;
export type WritableCalendar = { readonly id: string; readonly [writable]: true };

export type CalendarAccess = {
  accessToken: string;
  fetch?: FetchLike;
  timeoutMs?: number;
  retries?: number;
};

const enc = encodeURIComponent;

/** Pages of a list are capped: a week never needs more, and a bug must not loop. */
const MAX_PAGES = 10;

function base(access: CalendarAccess): Pick<RequestOptions<unknown>, "accessToken" | "fetch" | "timeoutMs" | "retries"> {
  return {
    accessToken: access.accessToken,
    fetch: access.fetch,
    timeoutMs: access.timeoutMs,
    retries: access.retries,
  };
}

/**
 * Every calendar of the account, the hidden ones too (`showHidden`): one
 * hidden from the list in Google Calendar still exists with its compromissos,
 * and an "Entrevistas" left out would look deleted and be made again.
 */
export async function listCalendars(access: CalendarAccess): Promise<CalendarListEntry[]> {
  const out: CalendarListEntry[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await googleRequest({
      ...base(access),
      url: `${GOOGLE_CALENDAR_API}/users/me/calendarList`,
      query: { maxResults: 250, showHidden: true, pageToken },
      schema: calendarListSchema,
    });
    if (result.notModified) break;
    out.push(...result.data.items.filter((item) => !item.deleted));
    pageToken = result.data.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

/**
 * Creates a secondary calendar ("Entrevistas", `calendar.app.created`): the
 * only calendars this app may write in are the ones it made here. Without that
 * scope Google answers 403.
 */
export async function insertCalendar(
  access: CalendarAccess,
  body: { summary: string; description: string; timeZone: string },
): Promise<{ id: string; summary: string }> {
  const result = await googleRequest({
    ...base(access),
    method: "POST",
    url: `${GOOGLE_CALENDAR_API}/calendars`,
    json: body,
    schema: calendarSchema,
    // Not idempotent: a lost answer retried would make two calendars.
    retries: 0,
  });
  if (result.notModified) throw new Error("unreachable");
  return result.data;
}

export type ListEventsQuery = {
  calendarId: string;
  timeMin: Date;
  timeMax: Date;
  timeZone: string;
};

/**
 * The compromissos of one calendar in a window, with recurring ones expanded
 * into their instances (`singleEvents`) and in order of start. Cancelled
 * instances are left out by Google (`showDeleted` false).
 */
export async function listEvents(access: CalendarAccess, query: ListEventsQuery): Promise<GoogleEvent[]> {
  const out: GoogleEvent[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await googleRequest({
      ...base(access),
      url: `${GOOGLE_CALENDAR_API}/calendars/${enc(query.calendarId)}/events`,
      query: {
        timeMin: query.timeMin.toISOString(),
        timeMax: query.timeMax.toISOString(),
        timeZone: query.timeZone,
        singleEvents: true,
        orderBy: "startTime",
        showDeleted: false,
        maxResults: 250,
        maxAttendees: 1,
        pageToken,
      },
      schema: eventListSchema,
    });
    if (result.notModified) break;
    out.push(...result.data.items);
    pageToken = result.data.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

/**
 * The compromissos of "Entrevistas" created for one interview. Used before
 * creating again after a failure: if Google did create it and the answer was
 * lost, the existing one is adopted instead of making a second.
 */
export async function findInterviewEvents(
  access: CalendarAccess,
  calendar: WritableCalendar,
  property: string,
  interviewId: string,
): Promise<GoogleEvent[]> {
  const result = await googleRequest({
    ...base(access),
    url: `${GOOGLE_CALENDAR_API}/calendars/${enc(calendar.id)}/events`,
    query: { privateExtendedProperty: `${property}=${interviewId}`, showDeleted: false, maxResults: 10 },
    schema: eventListSchema,
  });
  return result.notModified ? [] : result.data.items.filter((event) => event.status !== "cancelled");
}

export type EventLookup =
  | { found: true; event: GoogleEvent }
  | { found: false; reason: "gone" }
  | { found: false; reason: "not_modified" };

/**
 * One compromisso by id. A deleted one comes back as `cancelled` for a while,
 * then as 404/410: all three mean "gone". With `etag`, an unchanged one costs a
 * 304 and nothing is read.
 */
export async function getEvent(
  access: CalendarAccess,
  calendarId: string,
  eventId: string,
  etag?: string | null,
): Promise<EventLookup> {
  try {
    const result = await googleRequest({
      ...base(access),
      url: `${GOOGLE_CALENDAR_API}/calendars/${enc(calendarId)}/events/${enc(eventId)}`,
      ifNoneMatch: etag ?? undefined,
      schema: eventSchema,
    });
    if (result.notModified) return { found: false, reason: "not_modified" };
    if (result.data.status === "cancelled") return { found: false, reason: "gone" };
    return { found: true, event: result.data };
  } catch (err) {
    if (err instanceof Error && "reason" in err && (err.reason === "not_found" || err.reason === "gone")) {
      return { found: false, reason: "gone" };
    }
    throw err;
  }
}

/** What the backoffice writes on a compromisso. No attendees: there is no field for them. */
export type EventWrite = {
  summary: string;
  description: string;
  start: Date;
  end: Date;
  /** `maarknInterviewId`, so a compromisso points back to its interview. */
  privateProperties: Record<string, string>;
};

function eventBody(write: EventWrite) {
  return {
    summary: write.summary,
    description: write.description,
    start: { dateTime: write.start.toISOString() },
    end: { dateTime: write.end.toISOString() },
    extendedProperties: { private: write.privateProperties },
    guestsCanInviteOthers: false,
    // Nothing of the interview is offered to anyone else.
    guestsCanSeeOtherGuests: false,
  };
}

export async function insertEvent(
  access: CalendarAccess,
  calendar: WritableCalendar,
  write: EventWrite,
): Promise<GoogleEvent> {
  const result = await googleRequest({
    ...base(access),
    method: "POST",
    url: `${GOOGLE_CALENDAR_API}/calendars/${enc(calendar.id)}/events`,
    query: { sendUpdates: "none" },
    json: eventBody(write),
    schema: eventSchema,
    // A lost answer retried would make two compromissos; the pending covers it.
    retries: 0,
  });
  if (result.notModified) throw new Error("unreachable");
  return result.data;
}

/** What a new stage or round rewrites on a compromisso: its text, and nothing else. */
export type EventTextWrite = Pick<EventWrite, "summary" | "description">;

/**
 * Rewrites a compromisso. A full write also brings back one that was deleted
 * in Google, unless `restore` is false. A write of the text alone touches
 * nothing else: the time Google holds stays, and a deleted compromisso stays
 * deleted (it comes back `cancelled`).
 */
export async function patchEvent(
  access: CalendarAccess,
  calendar: WritableCalendar,
  eventId: string,
  write: EventWrite | EventTextWrite,
  options: { restore?: boolean } = {},
): Promise<GoogleEvent> {
  const full = "start" in write;
  const restore = options.restore ?? full;
  const result = await googleRequest({
    ...base(access),
    method: "PATCH",
    url: `${GOOGLE_CALENDAR_API}/calendars/${enc(calendar.id)}/events/${enc(eventId)}`,
    query: { sendUpdates: "none" },
    json: {
      ...(full ? eventBody(write) : { summary: write.summary, description: write.description }),
      // `status` brings back a compromisso that was deleted in Google.
      ...(restore ? { status: "confirmed" } : {}),
    },
    schema: eventSchema,
  });
  if (result.notModified) throw new Error("unreachable");
  return result.data;
}

/**
 * Moves a compromisso that belongs to no interview: only its start and end.
 * Its text stays as it was typed in Google.
 */
export async function patchEventTime(
  access: CalendarAccess,
  calendar: WritableCalendar,
  eventId: string,
  time: { start: Date; end: Date },
): Promise<GoogleEvent> {
  const result = await googleRequest({
    ...base(access),
    method: "PATCH",
    url: `${GOOGLE_CALENDAR_API}/calendars/${enc(calendar.id)}/events/${enc(eventId)}`,
    query: { sendUpdates: "none" },
    json: { start: { dateTime: time.start.toISOString() }, end: { dateTime: time.end.toISOString() } },
    schema: eventSchema,
  });
  if (result.notModified) throw new Error("unreachable");
  return result.data;
}

/** Deleting what is already gone is not a failure. */
export async function deleteEvent(
  access: CalendarAccess,
  calendar: WritableCalendar,
  eventId: string,
): Promise<void> {
  try {
    await googleRequest({
      ...base(access),
      method: "DELETE",
      url: `${GOOGLE_CALENDAR_API}/calendars/${enc(calendar.id)}/events/${enc(eventId)}`,
      query: { sendUpdates: "none" },
      schema: emptySchema,
    });
  } catch (err) {
    if (err instanceof Error && "reason" in err && (err.reason === "not_found" || err.reason === "gone")) return;
    throw err;
  }
}
