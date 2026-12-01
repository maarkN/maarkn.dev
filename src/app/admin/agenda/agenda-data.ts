import "server-only";
import type { AdminDictionary } from "@/i18n/config";
import { db, dbConfigured } from "@/lib/db";
import { fill } from "@/lib/admin/text";
import { layoutWeek, type AgendaEntry, type AgendaLayout } from "@/lib/agenda/layout";
import type { Format } from "@/lib/format";
import type { AgendaWeek, KnownInterview } from "@/lib/google-calendar/agenda";
import type { WeekItem } from "@/lib/google-calendar/week";
import { safeDbError } from "@/lib/safe-error";
import { addDays, localDateTime } from "@/lib/wall-time";

/**
 * The week as the screen draws it: every compromisso of the chosen calendars
 * and every interview the backoffice knows in the week, placed on the grid
 * (`layoutWeek`) and written for the reader, on the server. The browser gets
 * positions and words, never instants to compute again in its own zone (A5).
 *
 * An interview whose compromisso Google does not have yet (a pending) is on
 * the grid too, marked: it is the interview that matters, not its copy.
 */

export type AgendaItem = AgendaEntry & {
  kind: "interview" | "appointment" | "personal";
  title: string;
  /** "09:00 – 10:00", or the days of an all-day one. */
  when: string;
  calendarName: string;
  calendarId: string | null;
  eventId: string | null;
  location: string | null;
  htmlLink: string | null;
  /** In "Entrevistas": the only ones the screen changes. */
  editable: boolean;
  interviewId: string | null;
  applicationId: string | null;
  /** Google does not have it yet. */
  pending: boolean;
  /** For the form that moves it: `YYYY-MM-DDTHH:mm` and minutes. */
  startLocal: string;
  durationMin: number;
};

export type PlannedInterview = { id: string; label: string };

export type AgendaView = {
  layout: AgendaLayout<AgendaItem>;
  weekStart: string;
  previousWeek: string;
  nextWeek: string;
  /** The heading: "Semana de 30/11/2026 a 04/12/2026". */
  heading: string;
  /** The columns: "segunda-feira, 30/11", and the short form for the phone. */
  dayNames: Record<string, { long: string; short: string }>;
  google:
    | { ok: true; skipped: string | null }
    | { ok: false; reason: "disconnected" | "reconnect" | "off" | "unavailable" | "noDatabase"; detail: string | null };
  /** The interviews of the week, from the database: shown when Google is not. */
  known: { id: string; applicationId: string; title: string; when: string; pending: boolean }[];
  planned: PlannedInterview[];
};

type Words = AdminDictionary["agenda"];
type Vocab = Pick<AdminDictionary["vocab"], "interviewKind">;

function stage(kind: string, round: number | null, vocab: Vocab, roundWord: string): string {
  const name = (vocab.interviewKind as Record<string, string>)[kind] ?? kind;
  return round !== null ? `${name}, ${fill(roundWord, { n: round })}` : name;
}

function span(start: Date, end: Date, format: Format, timeZone: string): string {
  const from = localDateTime(start, timeZone);
  const to = localDateTime(end, timeZone);
  const sameDay = from.slice(0, 10) === to.slice(0, 10);
  return sameDay ? `${from.slice(11, 16)} – ${to.slice(11, 16)}` : `${format.formatDateTime(start)} – ${format.formatDateTime(end)}`;
}

function interviewTitle(item: KnownInterview, words: Words, vocab: Vocab, roundWord: string): string {
  return fill(words.interview, { company: item.company, stage: stage(item.kind, item.round, vocab, roundWord) });
}

/** The planned interviews of every application, for the form that schedules from a free slot. */
async function plannedInterviews(vocab: Vocab, roundWord: string): Promise<PlannedInterview[]> {
  if (!dbConfigured) return [];
  try {
    const rows = await db.interview.findMany({
      where: { status: "planned" },
      orderBy: [{ applicationId: "asc" }, { orderIndex: "asc" }],
      select: {
        id: true,
        kind: true,
        round: true,
        application: { select: { folderName: true, roleTitle: true, company: { select: { name: true } } } },
      },
      take: 200,
    });
    return rows.map((row) => ({
      id: row.id,
      label: `${row.application.company?.name ?? row.application.folderName} · ${stage(row.kind, row.round, vocab, roundWord)}`,
    }));
  } catch (err) {
    console.error("[admin] planned interviews failed", safeDbError(err));
    return [];
  }
}

export async function agendaView(args: {
  week: AgendaWeek;
  now: Date;
  words: Words;
  vocab: Vocab;
  roundWord: string;
  format: Format;
}): Promise<AgendaView> {
  const { week, now, words, vocab, roundWord, format } = args;
  const { range } = week;
  const timeZone = range.timeZone;

  const byInterview = new Map(week.interviews.map((item) => [item.interviewId, item]));
  const byEvent = new Map(week.interviews.filter((item) => item.eventId).map((item) => [item.eventId!, item]));
  const entries: AgendaItem[] = [];
  const shown = new Set<string>();

  const fromGoogle = (item: WeekItem): AgendaItem => {
    const interview = item.inInterviewsCalendar
      ? ((item.interviewId ? byInterview.get(item.interviewId) : undefined) ?? byEvent.get(item.eventId))
      : undefined;
    if (interview) shown.add(interview.interviewId);
    const title = interview
      ? interviewTitle(interview, words, vocab, roundWord)
      : item.title?.trim() || (item.inInterviewsCalendar ? words.untitled : words.busy);
    return {
      key: `${item.calendarId}:${item.eventId}`,
      start: item.start,
      end: item.end,
      allDay: item.allDay,
      startDate: item.startDate,
      endDate: item.endDate,
      kind: interview ? "interview" : item.inInterviewsCalendar ? "appointment" : "personal",
      title,
      when: item.allDay ? words.allDay : span(item.start, item.end, format, timeZone),
      calendarName: item.calendarName,
      calendarId: item.calendarId,
      eventId: item.eventId,
      location: item.location,
      htmlLink: item.htmlLink,
      editable: item.inInterviewsCalendar,
      interviewId: interview?.interviewId ?? null,
      applicationId: interview?.applicationId ?? null,
      pending: Boolean(interview?.pending),
      startLocal: localDateTime(item.start, timeZone),
      durationMin: Math.max(5, Math.round((item.end.getTime() - item.start.getTime()) / 60_000)),
    };
  };

  if (week.google.ok) for (const item of week.google.items) entries.push(fromGoogle(item));

  // The interviews Google does not show (not connected, failing, or the
  // compromisso still pending): on the grid all the same, from the database.
  for (const interview of week.interviews) {
    if (shown.has(interview.interviewId) || !interview.scheduledAt) continue;
    const end = new Date(interview.scheduledAt.getTime() + (interview.durationMin ?? 60) * 60_000);
    entries.push({
      key: `interview:${interview.interviewId}`,
      start: interview.scheduledAt,
      end,
      allDay: false,
      startDate: null,
      endDate: null,
      kind: "interview",
      title: interviewTitle(interview, words, vocab, roundWord),
      when: span(interview.scheduledAt, end, format, timeZone),
      calendarName: "Entrevistas",
      calendarId: null,
      eventId: interview.eventId,
      location: null,
      htmlLink: null,
      editable: week.google.ok,
      interviewId: interview.interviewId,
      applicationId: interview.applicationId,
      // Read, Google lacks it; unread, only the link says so.
      pending: week.google.ok || Boolean(interview.pending),
      startLocal: localDateTime(interview.scheduledAt, timeZone),
      durationMin: interview.durationMin ?? 60,
    });
  }

  const layout = layoutWeek({ weekStart: range.startDate, timeZone, entries, now });
  const dayNames = Object.fromEntries(
    layout.days.map((day) => {
      const date = new Date(`${day.date}T00:00:00Z`);
      return [day.date, { long: format.formatWeekday(date, "long"), short: format.formatWeekday(date, "short") }];
    }),
  );

  const google: AgendaView["google"] = week.google.ok
    ? {
        ok: true,
        skipped:
          week.google.skipped.length === 0
            ? null
            : fill(week.google.skipped.length === 1 ? words.skipped.one : words.skipped.many, {
                count: week.google.skipped.length,
                names: week.google.skipped.map((calendar) => calendar.name).join(", "),
              }),
      }
    : {
        ok: false,
        reason:
          week.google.reason === "disconnected"
            ? "disconnected"
            : week.google.reason === "reconnect"
              ? "reconnect"
              : week.google.reason === "off" || week.google.reason === "key_missing"
                ? "off"
                : week.google.reason === "no_db"
                  ? "noDatabase"
                  : "unavailable",
        detail: week.google.reason === "disconnected" ? null : week.google.message,
      };

  return {
    layout,
    weekStart: range.startDate,
    previousWeek: addDays(range.startDate, -7),
    nextWeek: addDays(range.startDate, 7),
    heading: fill(words.week, {
      from: format.formatDate(new Date(`${range.startDate}T00:00:00Z`)),
      to: format.formatDate(new Date(`${addDays(range.startDate, 4)}T00:00:00Z`)),
    }),
    dayNames,
    google,
    known: week.interviews
      .filter((interview) => interview.scheduledAt)
      .map((interview) => ({
        id: interview.interviewId,
        applicationId: interview.applicationId,
        title: interviewTitle(interview, words, vocab, roundWord),
        when: format.formatDateTime(interview.scheduledAt),
        pending: Boolean(interview.pending),
      })),
    planned: await plannedInterviews(vocab, roundWord),
  };
}
