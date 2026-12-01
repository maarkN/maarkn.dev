import "server-only";
import { safeDbError } from "@/lib/safe-error";
import { deleteEvent, insertEvent, patchEventTime } from "@/lib/google-calendar/api";
import { asWritableCalendar, CalendarWriteRefused } from "@/lib/google-calendar/entrevistas";
import { GoogleApiError } from "@/lib/google-calendar/http";
import { CalendarNotReady, withCalendar } from "@/lib/google-calendar/session";

/**
 * A compromisso of "Entrevistas" that belongs to no interview, made, moved or
 * removed from the week of the backoffice (spec admin-agenda). Only in
 * "Entrevistas": every write goes through `asWritableCalendar`, which refuses
 * any other calendar before a request, and Google refuses it too (ADR 0004).
 * Nobody is invited and nobody is notified: there are no attendees, and every
 * request says `sendUpdates: none`.
 *
 * Unlike an interview, this one lives only in Google: a failure is the answer,
 * there is nothing in the database to keep a pending on.
 */

export type AppointmentResult =
  | { ok: true; eventId: string | null }
  | {
      ok: false;
      reason: "not_connected" | "no_calendar" | "refused" | "google";
      /** What Google or the connection said, in Portuguese (it is data). */
      message: string;
    };

const OPTIONS = { timeoutMs: 5_000, retries: 1 } as const;

function failure(err: unknown): AppointmentResult {
  if (err instanceof CalendarWriteRefused) return { ok: false, reason: "refused", message: err.message };
  if (err instanceof CalendarNotReady) return { ok: false, reason: "not_connected", message: err.message };
  if (err instanceof GoogleApiError) return { ok: false, reason: "google", message: err.message };
  console.error("[google-calendar] appointment write failed", safeDbError(err));
  return { ok: false, reason: "google", message: "Não foi possível falar com o Google." };
}

/** Creates a compromisso in "Entrevistas", with no guests. */
export async function createAppointment(input: { title: string; start: Date; end: Date }): Promise<AppointmentResult> {
  try {
    return await withCalendar(async (session) => {
      const interviewsId = session.connection.interviewsCalendarId;
      if (!interviewsId) {
        return { ok: false, reason: "no_calendar", message: 'O calendário "Entrevistas" não foi encontrado.' } as const;
      }
      const event = await insertEvent(session.access, asWritableCalendar(interviewsId, interviewsId), {
        summary: input.title,
        description: "Marcado pelo backoffice de maarkn.dev, sem convidados.",
        start: input.start,
        end: input.end,
        privateProperties: {},
      });
      return { ok: true, eventId: event.id } as const;
    }, OPTIONS);
  } catch (err) {
    return failure(err);
  }
}

/** Moves a compromisso of "Entrevistas" that belongs to no interview. */
export async function moveAppointment(input: {
  calendarId: string;
  eventId: string;
  start: Date;
  end: Date;
}): Promise<AppointmentResult> {
  try {
    return await withCalendar(async (session) => {
      const calendar = asWritableCalendar(input.calendarId, session.connection.interviewsCalendarId);
      await patchEventTime(session.access, calendar, input.eventId, { start: input.start, end: input.end });
      return { ok: true, eventId: input.eventId } as const;
    }, OPTIONS);
  } catch (err) {
    return failure(err);
  }
}

/** Removes a compromisso of "Entrevistas" that belongs to no interview; Google keeps it in its trash. */
export async function removeAppointment(input: { calendarId: string; eventId: string }): Promise<AppointmentResult> {
  try {
    return await withCalendar(async (session) => {
      const calendar = asWritableCalendar(input.calendarId, session.connection.interviewsCalendarId);
      await deleteEvent(session.access, calendar, input.eventId);
      return { ok: true, eventId: null } as const;
    }, OPTIONS);
  } catch (err) {
    return failure(err);
  }
}
