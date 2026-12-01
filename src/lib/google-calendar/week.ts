import { listEvents, type CalendarAccess } from "@/lib/google-calendar/api";
import { GoogleApiError } from "@/lib/google-calendar/http";
import type { GoogleEvent } from "@/lib/google-calendar/schemas";
import { addDays, isTimeZone, localDate, zonedMidnight } from "@/lib/wall-time";

/**
 * The week, read live from Google (ADR 0004): nothing here is stored. Pure
 * given an access token, so the tests replay recorded responses.
 *
 * Time zones without a library: `Intl` knows the offset of any IANA zone at
 * any instant, and that is all a week needs. Each midnight is computed on its
 * own, so a week that crosses a change of offset still starts and ends at
 * midnight.
 */

export const INTERVIEW_PROPERTY = "maarknInterviewId";


// The zone arithmetic is pure and shared with the forms of the backoffice.
export { isTimeZone, localDate, zonedMidnight };

export type WeekRange = {
  timeZone: string;
  /** Monday. */
  startDate: string;
  /** The next Monday: the end is exclusive. */
  endDate: string;
  start: Date;
  end: Date;
};

/** The week (Monday to Sunday, in `timeZone`) that holds `anchor`. */
export function weekRange(anchor: Date | string, timeZone: string): WeekRange {
  const day = typeof anchor === "string" ? anchor : localDate(anchor, timeZone);
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const startDate = addDays(day, -((weekday + 6) % 7));
  const endDate = addDays(startDate, 7);
  return {
    timeZone,
    startDate,
    endDate,
    start: zonedMidnight(startDate, timeZone),
    end: zonedMidnight(endDate, timeZone),
  };
}

export type WeekCalendar = { id: string; name: string; isInterviews: boolean };

/** A compromisso of the week. Personal ones are shown to agents only as "ocupado". */
export type WeekItem = {
  calendarId: string;
  calendarName: string;
  /** In "Entrevistas": the only ones the backoffice may change. */
  inInterviewsCalendar: boolean;
  eventId: string;
  etag: string | null;
  title: string | null;
  description: string | null;
  location: string | null;
  htmlLink: string | null;
  attendeeCount: number;
  allDay: boolean;
  /** Instants. For an all-day compromisso, midnight in the week's zone. */
  start: Date;
  end: Date;
  /** Only for all-day: `YYYY-MM-DD`, end exclusive, as Google writes them. */
  startDate: string | null;
  endDate: string | null;
  /** An instance of a recurring compromisso. */
  recurring: boolean;
  tentative: boolean;
  /** Does not block the time (`transparency: transparent`). */
  free: boolean;
  /** The interview it was created for, when the backoffice created it. */
  interviewId: string | null;
};

/** `null` when Google sent a compromisso without a usable start or end. */
export function normalizeEvent(event: GoogleEvent, calendar: WeekCalendar, timeZone: string): WeekItem | null {
  if (event.status === "cancelled" || !event.start || !event.end) return null;
  const allDay = Boolean(event.start.date && !event.start.dateTime);
  let start: Date;
  let end: Date;
  if (allDay) {
    if (!event.end.date) return null;
    start = zonedMidnight(event.start.date!, timeZone);
    end = zonedMidnight(event.end.date, timeZone);
  } else {
    if (!event.start.dateTime || !event.end.dateTime) return null;
    start = new Date(event.start.dateTime);
    end = new Date(event.end.dateTime);
  }
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return {
    calendarId: calendar.id,
    calendarName: calendar.name,
    inInterviewsCalendar: calendar.isInterviews,
    eventId: event.id,
    etag: event.etag ?? null,
    title: event.summary ?? null,
    description: event.description ?? null,
    location: event.location ?? null,
    htmlLink: event.htmlLink ?? null,
    attendeeCount: event.attendees?.length ?? 0,
    allDay,
    start,
    end,
    startDate: allDay ? event.start.date! : null,
    endDate: allDay ? event.end.date! : null,
    recurring: Boolean(event.recurringEventId),
    tentative: event.status === "tentative",
    free: event.transparency === "transparent",
    interviewId: calendar.isInterviews
      ? (event.extendedProperties?.private?.[INTERVIEW_PROPERTY] ?? null)
      : null,
  };
}

export type WeekRead = {
  items: WeekItem[];
  /** Calendars that could not be read (removed, no longer shared). The week still shows. */
  skipped: { id: string; name: string }[];
};

/**
 * Reads the calendars in parallel. A calendar that is gone or no longer
 * readable is skipped and named; Google not answering fails the whole week,
 * because half a week would look like a free afternoon.
 */
export async function readWeekEvents(
  access: CalendarAccess,
  calendars: WeekCalendar[],
  range: WeekRange,
): Promise<WeekRead> {
  const skipped: WeekRead["skipped"] = [];
  const lists = await Promise.all(
    calendars.map(async (calendar) => {
      try {
        const events = await listEvents(access, {
          calendarId: calendar.id,
          timeMin: range.start,
          timeMax: range.end,
          timeZone: range.timeZone,
        });
        return events
          .map((event) => normalizeEvent(event, calendar, range.timeZone))
          .filter((item): item is WeekItem => item !== null);
      } catch (err) {
        if (err instanceof GoogleApiError && (err.reason === "not_found" || err.reason === "forbidden" || err.reason === "gone")) {
          skipped.push({ id: calendar.id, name: calendar.name });
          return [];
        }
        throw err;
      }
    }),
  );
  const items = lists.flat().sort((a, b) => a.start.getTime() - b.start.getTime() || a.end.getTime() - b.end.getTime());
  return { items, skipped };
}
