import { DEFAULT_TIME_ZONE, INTERVIEWS_CALENDAR_NAME } from "@/lib/google-calendar/config";
import { insertCalendar, listCalendars, type CalendarAccess, type WritableCalendar } from "@/lib/google-calendar/api";
import { GoogleApiError } from "@/lib/google-calendar/http";
import type { CalendarListEntry } from "@/lib/google-calendar/schemas";

/**
 * "Entrevistas": the one calendar the backoffice writes to (ADR 0004). Google
 * has no scope per calendar, so the restriction is here: every write takes a
 * `WritableCalendar`, and only `asWritableCalendar` makes one.
 */

export class CalendarWriteRefused extends Error {
  constructor() {
    super(`O backoffice só altera compromissos do calendário "${INTERVIEWS_CALENDAR_NAME}".`);
    this.name = "CalendarWriteRefused";
  }
}

/** Refuses anything but the calendar the connection found as "Entrevistas". */
export function asWritableCalendar(calendarId: string, interviewsCalendarId: string | null): WritableCalendar {
  if (!interviewsCalendarId || calendarId !== interviewsCalendarId) throw new CalendarWriteRefused();
  return { id: calendarId } as WritableCalendar;
}

const canWrite = (entry: CalendarListEntry) => entry.accessRole === "owner" || entry.accessRole === "writer";

const nameOf = (entry: CalendarListEntry) => (entry.summaryOverride ?? entry.summary).trim();

export type InterviewsCalendar =
  | { status: "found" | "created"; id: string }
  | { status: "missing"; message: string };

export const MISSING_INTERVIEWS_CALENDAR = `Crie no Google Calendar um calendário chamado "${INTERVIEWS_CALENDAR_NAME}" e procure de novo: a permissão que esta conexão pede não deixa o backoffice criar calendários.`;

/**
 * Finds "Entrevistas" again (by the id kept from the last time, then by name)
 * or creates it. Only a calendar the account can write to counts: one shared
 * read-only with the same name is not it. `create: false` only looks: what a
 * page shows while it renders never writes to Google.
 */
export async function ensureInterviewsCalendar(
  access: CalendarAccess,
  knownId: string | null,
  calendars?: CalendarListEntry[],
  options: { create?: boolean } = {},
): Promise<InterviewsCalendar> {
  const list = calendars ?? (await listCalendars(access));
  const known = knownId ? list.find((entry) => entry.id === knownId && canWrite(entry)) : undefined;
  if (known) return { status: "found", id: known.id };
  const byName = list.find((entry) => canWrite(entry) && nameOf(entry) === INTERVIEWS_CALENDAR_NAME);
  if (byName) return { status: "found", id: byName.id };
  if (options.create === false) return { status: "missing", message: MISSING_INTERVIEWS_CALENDAR };

  try {
    const created = await insertCalendar(access, {
      summary: INTERVIEWS_CALENDAR_NAME,
      description: "Entrevistas marcadas pelo backoffice de maarkn.dev. Ninguém é convidado.",
      timeZone: list.find((entry) => entry.primary)?.timeZone ?? DEFAULT_TIME_ZONE,
    });
    return { status: "created", id: created.id };
  } catch (err) {
    if (err instanceof GoogleApiError && err.reason === "forbidden") {
      return { status: "missing", message: MISSING_INTERVIEWS_CALENDAR };
    }
    throw err;
  }
}
