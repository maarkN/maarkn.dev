import { DEFAULT_TIME_ZONE, INTERVIEWS_CALENDAR_NAME } from "@/lib/google-calendar/config";
import { insertCalendar, listCalendars, type CalendarAccess, type WritableCalendar } from "@/lib/google-calendar/api";
import { GoogleApiError } from "@/lib/google-calendar/http";
import type { CalendarListEntry } from "@/lib/google-calendar/schemas";

/**
 * "Entrevistas": the one calendar the backoffice writes to (ADR 0004). The app
 * creates it, and `calendar.app.created` only lets the app write in the
 * calendars it created, so Google refuses a write anywhere else. The server
 * holds the same rule on its own: every write takes a `WritableCalendar`, and
 * only `asWritableCalendar` makes one.
 */

export class CalendarWriteRefused extends Error {
  constructor() {
    super(`O backoffice só altera compromissos do calendário "${INTERVIEWS_CALENDAR_NAME}".`);
    this.name = "CalendarWriteRefused";
  }
}

/** Refuses anything but the calendar the connection keeps as "Entrevistas". */
export function asWritableCalendar(calendarId: string, interviewsCalendarId: string | null): WritableCalendar {
  if (!interviewsCalendarId || calendarId !== interviewsCalendarId) throw new CalendarWriteRefused();
  return { id: calendarId } as WritableCalendar;
}

const canWrite = (entry: CalendarListEntry) => entry.accessRole === "owner" || entry.accessRole === "writer";

export type InterviewsCalendar =
  | { status: "found" | "created"; id: string }
  | { status: "missing"; message: string };

/** The settings only look: the calendar the app created is not in the account. */
export const MISSING_INTERVIEWS_CALENDAR = `O calendário "${INTERVIEWS_CALENDAR_NAME}" do backoffice não está nesta conta (ainda não foi criado, ou foi apagado no Google): clique em procurar de novo e o backoffice cria outro. Um calendário com esse nome feito à mão não serve: o backoffice só escreve nos calendários que ele mesmo criou.`;

/** Google refused `calendars.insert`: the grant does not have `calendar.app.created`. */
export const INTERVIEWS_CALENDAR_REFUSED = `O Google recusou criar o calendário "${INTERVIEWS_CALENDAR_NAME}": conecte a conta de novo, concedendo todas as permissões, e procure de novo.`;

/**
 * Finds again the "Entrevistas" this app created, by the ids it kept (newest
 * first: the connection's, then those its compromissos were written in), or
 * creates another when none of them is in the account any more. Never by
 * name: a calendar named "Entrevistas" made by hand, or shared by someone
 * else, is not one this app created, and Google would refuse every write in
 * it. `create: false` only looks: what a page shows while it renders never
 * writes to Google.
 */
export async function ensureInterviewsCalendar(
  access: CalendarAccess,
  known: string | null | readonly (string | null)[],
  calendars?: CalendarListEntry[],
  options: { create?: boolean } = {},
): Promise<InterviewsCalendar> {
  const list = calendars ?? (await listCalendars(access));
  const ids = typeof known === "string" || known === null ? [known] : known;
  for (const id of ids) {
    const kept = id ? list.find((entry) => entry.id === id && canWrite(entry)) : undefined;
    if (kept) return { status: "found", id: kept.id };
  }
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
      return { status: "missing", message: INTERVIEWS_CALENDAR_REFUSED };
    }
    throw err;
  }
}
