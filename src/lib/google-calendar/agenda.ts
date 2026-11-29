import "server-only";
import type { InterviewStatus } from "@prisma/client";
import { db, dbConfigured } from "@/lib/db";
import { safeDbError } from "@/lib/safe-error";
import { listCalendars } from "@/lib/google-calendar/api";
import { DEFAULT_TIME_ZONE, INTERVIEWS_CALENDAR_NAME } from "@/lib/google-calendar/config";
import { ensureInterviewsCalendar, type InterviewsCalendar } from "@/lib/google-calendar/entrevistas";
import { GoogleApiError } from "@/lib/google-calendar/http";
import {
  pendingOf,
  reconcileInterviews,
  type CalendarPending,
  type ReconcileResult,
  type WriteStamp,
} from "@/lib/google-calendar/interview-sync";
import {
  CalendarNotReady,
  readConnection,
  rememberedInterviewsCalendarIds,
  saveInterviewsCalendarId,
  withCalendar,
  type ConnectionState,
  type SessionOptions,
} from "@/lib/google-calendar/session";
import { readWeekEvents, weekRange, type WeekCalendar, type WeekItem, type WeekRange } from "@/lib/google-calendar/week";

/**
 * The week of the backoffice: the compromissos of the chosen calendars, read
 * live, beside the interviews the database knows. The screen of
 * `rebrand-11-admin-screens` and `list_calendar` both read this.
 *
 * When Google fails, the week says why and still lists the known interviews:
 * they are in the database, and they are what matters most that week.
 */

export type KnownInterview = {
  interviewId: string;
  applicationId: string;
  folderName: string;
  sourceKey: string | null;
  company: string;
  job: string | null;
  kind: string;
  round: number | null;
  status: InterviewStatus;
  scheduledAt: Date | null;
  durationMin: number | null;
  eventId: string | null;
  pending: CalendarPending | null;
};

export type GoogleWeek =
  | { ok: true; items: WeekItem[]; skipped: { id: string; name: string }[] }
  | {
      ok: false;
      reason: Exclude<ConnectionState["status"], "connected"> | "unavailable";
      message: string;
      /** "tentar de novo" makes sense now. */
      retryable: boolean;
    };

export type AgendaWeek = {
  range: WeekRange;
  google: GoogleWeek;
  interviews: KnownInterview[];
  reconcile: ReconcileResult | null;
};

/**
 * The interviews to follow for this week: those the database places in it
 * (by their date, or by where their compromisso was) and those whose
 * compromisso Google places in it now, which may have come from another week.
 */
async function interviewIdsToFollow(range: WeekRange, google: GoogleWeek): Promise<string[]> {
  const window = { gte: range.start, lt: range.end };
  const [interviews, links] = await Promise.all([
    db.interview.findMany({ where: { scheduledAt: window }, select: { id: true } }),
    db.interviewCalendarLink.findMany({ where: { eventStart: window }, select: { interviewId: true } }),
  ]);
  // Only "Entrevistas" carries the id of an interview (`normalizeEvent`). The
  // id only says which link to look at: what follows is that link's own
  // compromisso, read again by its own id.
  const moved = google.ok ? google.items.flatMap((item) => (item.interviewId ? [item.interviewId] : [])) : [];
  return [...new Set([...interviews.map((row) => row.id), ...links.map((row) => row.interviewId), ...moved])];
}

/** The interviews of the week, as the database has them now. */
export async function knownInterviews(range: WeekRange): Promise<KnownInterview[]> {
  if (!dbConfigured) return [];
  const rows = await db.interview.findMany({
    where: { scheduledAt: { gte: range.start, lt: range.end } },
    orderBy: { scheduledAt: "asc" },
  });
  const inRange = rows.filter(
    (row) => row.scheduledAt && row.scheduledAt >= range.start && row.scheduledAt < range.end,
  );
  return Promise.all(
    inRange.map(async (row) => {
      const [app, link] = await Promise.all([
        db.application.findUnique({
          where: { id: row.applicationId },
          select: {
            id: true,
            folderName: true,
            roleTitle: true,
            company: { select: { name: true } },
            job: { select: { title: true } },
          },
        }) as Promise<{
          folderName: string;
          roleTitle: string | null;
          company: { name: string } | null;
          job: { title: string } | null;
        } | null>,
        db.interviewCalendarLink.findUnique({ where: { interviewId: row.id } }),
      ]);
      return {
        interviewId: row.id,
        applicationId: row.applicationId,
        folderName: app?.folderName ?? "",
        sourceKey: row.sourceKey,
        company: app?.company?.name ?? app?.folderName ?? "",
        job: app?.roleTitle ?? app?.job?.title ?? null,
        kind: row.kind,
        round: row.round,
        status: row.status,
        scheduledAt: row.scheduledAt,
        durationMin: row.durationMin,
        eventId: link?.eventId ?? null,
        pending: pendingOf(link),
      };
    }),
  );
}

function notReady(err: unknown): GoogleWeek {
  if (err instanceof CalendarNotReady) return { ok: false, reason: err.status, message: err.message, retryable: false };
  if (err instanceof GoogleApiError) return { ok: false, reason: "unavailable", message: err.message, retryable: true };
  console.error("[google-calendar] read week failed", safeDbError(err));
  return { ok: false, reason: "unavailable", message: "Não foi possível ler a semana no Google.", retryable: true };
}

/**
 * The week that holds `anchor` (today by default), in `timeZone`. Linked
 * interviews follow their compromissos before the known interviews are read,
 * so the list already shows a time moved in Google, also into this week from
 * another one. `stamp` names who caused those writes (the MCP tool and key).
 */
export async function readAgendaWeek(
  args: { anchor?: Date | string; timeZone?: string; options?: SessionOptions; stamp?: WriteStamp } = {},
): Promise<AgendaWeek> {
  const range = weekRange(args.anchor ?? new Date(), args.timeZone ?? DEFAULT_TIME_ZONE);
  const state = await readConnection();

  let google: GoogleWeek;
  let reconcile: ReconcileResult | null = null;
  if (state.status !== "connected") {
    google = {
      ok: false,
      reason: state.status,
      message: "message" in state ? state.message : "Google Calendar não conectado: conecte a conta em Configurações.",
      retryable: false,
    };
  } else {
    try {
      google = await withCalendar(async (session) => {
        const listed = await listCalendars(session.access);
        const names = new Map(listed.map((entry) => [entry.id, (entry.summaryOverride ?? entry.summary) || entry.id]));
        const interviewsId = session.connection.interviewsCalendarId;
        const ids = [...new Set([...session.connection.selectedCalendarIds, ...(interviewsId ? [interviewsId] : [])])];
        const calendars: WeekCalendar[] = ids.map((id) => ({
          id,
          name: id === interviewsId ? INTERVIEWS_CALENDAR_NAME : (names.get(id) ?? id),
          isInterviews: id === interviewsId,
        }));
        const week = await readWeekEvents(session.access, calendars, range);
        return { ok: true, ...week } as const;
      }, args.options);
    } catch (err) {
      google = notReady(err);
    }
    try {
      reconcile = await reconcileInterviews(await interviewIdsToFollow(range, google), args.options, args.stamp);
    } catch (err) {
      console.error("[google-calendar] follow interviews failed", safeDbError(err));
    }
  }

  let interviews: KnownInterview[] = [];
  try {
    interviews = await knownInterviews(range);
  } catch (err) {
    console.error("[google-calendar] known interviews failed", safeDbError(err));
  }
  return { range, google, interviews, reconcile };
}

export type SettingsCalendar = {
  id: string;
  name: string;
  primary: boolean;
  isInterviews: boolean;
  selected: boolean;
};

export type SettingsCalendars =
  | {
      ok: true;
      calendars: SettingsCalendar[];
      /** `null`: "Entrevistas" is not there and could not be created. */
      interviewsCalendarId: string | null;
      /** `created`: [ procurar de novo ] made a new one just now. */
      interviewsStatus: InterviewsCalendar["status"];
      interviewsMessage: string | null;
    }
  | { ok: false; message: string; reconnect: boolean };

/**
 * The calendars of the account, for choosing which the week shows. Also finds
 * again the "Entrevistas" the app created and keeps its id; a calendar of the
 * same name made by hand is listed like any other. Only with `create` (the
 * explicit [ procurar de novo ]) does a missing one get created: showing the
 * settings never writes to Google.
 */
export async function settingsCalendars(options: { create?: boolean } = {}): Promise<SettingsCalendars> {
  try {
    return await withCalendar(async (session) => {
      const listed = await listCalendars(session.access);
      const found = await ensureInterviewsCalendar(
        session.access,
        await rememberedInterviewsCalendarIds(session.connection),
        listed,
        { create: options.create === true },
      );
      const interviewsId = found.status === "missing" ? null : found.id;
      if (interviewsId !== session.connection.interviewsCalendarId) await saveInterviewsCalendarId(interviewsId);
      const selected = new Set(session.connection.selectedCalendarIds);
      const calendars = listed.map((entry) => ({
        id: entry.id,
        name: (entry.summaryOverride ?? entry.summary) || entry.id,
        primary: entry.primary === true,
        isInterviews: entry.id === interviewsId,
        selected: entry.id === interviewsId || selected.has(entry.id),
      }));
      if (found.status === "created" && !calendars.some((entry) => entry.id === interviewsId)) {
        calendars.push({ id: interviewsId!, name: INTERVIEWS_CALENDAR_NAME, primary: false, isInterviews: true, selected: true });
      }
      return {
        ok: true,
        calendars,
        interviewsCalendarId: interviewsId,
        interviewsStatus: found.status,
        interviewsMessage: found.status === "missing" ? found.message : null,
      } as const;
    }, { timeoutMs: 4_000, retries: 1 });
  } catch (err) {
    if (err instanceof CalendarNotReady) return { ok: false, message: err.message, reconnect: err.status === "reconnect" };
    if (err instanceof GoogleApiError) return { ok: false, message: err.message, reconnect: false };
    console.error("[google-calendar] list calendars failed", safeDbError(err));
    return { ok: false, message: "Não foi possível ler os calendários no Google.", reconnect: false };
  }
}
