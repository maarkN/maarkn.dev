import "server-only";
import type { CalendarPendingAction, InterviewCalendarLink, InterviewStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { UNTRANSLATED } from "@/lib/admin/locale";
import { createFormat } from "@/lib/format";
import { resolveInterviewState } from "@/lib/interviews";
import { safeDbError } from "@/lib/safe-error";
import {
  deleteEvent,
  findInterviewEvents,
  getEvent,
  insertEvent,
  listCalendars,
  patchEvent,
  type CalendarAccess,
  type WritableCalendar,
} from "@/lib/google-calendar/api";
import { DEFAULT_TIME_ZONE } from "@/lib/google-calendar/config";
import {
  asWritableCalendar,
  CalendarWriteRefused,
  ensureInterviewsCalendar,
} from "@/lib/google-calendar/entrevistas";
import { interviewEventText, stageLabel } from "@/lib/google-calendar/event-text";
import { GoogleApiError } from "@/lib/google-calendar/http";
import type { CalendarListEntry, GoogleEvent } from "@/lib/google-calendar/schemas";
import {
  CalendarNotReady,
  readConnection,
  rememberedInterviewsCalendarIds,
  saveInterviewsCalendarId,
  withCalendar,
  type CalendarSession,
  type SessionOptions,
} from "@/lib/google-calendar/session";
import { INTERVIEW_PROPERTY, normalizeEvent } from "@/lib/google-calendar/week";

// What this module writes (the dossier's events, the agent's answers) is in
// Portuguese, at the default time zone: there is no request to take a
// reader's settings from.
const { formatDateTime } = createFormat({ locale: UNTRANSLATED, timeZone: DEFAULT_TIME_ZONE });

/**
 * The link between an interview and its compromisso in "Entrevistas".
 *
 * Push (`syncInterviewCalendar`): marking writes the interview first and only
 * then tries Google. A failure becomes a pending on the link, visible and
 * repeatable, never an interview left unmarked: there is no distributed
 * transaction with Google (design).
 *
 * Pull (`reconcileInterviews`): on the next read, the interview follows its
 * compromisso. Moved in Google: the interview takes the new time and the
 * history says so. Deleted: the interview goes back to planned, with its notes,
 * and is never deleted. Restored: it is marked again. A completed or cancelled
 * interview does not change. The etag of the compromisso is the version mark:
 * an unchanged one costs a 304 and rewrites nothing. A change made here and
 * not yet sent wins over Google; a new stage alone does not hold the time.
 */

export type CalendarOutcome =
  | { status: "synced"; action: "created" | "updated" | "deleted" | "unchanged"; eventId: string | null }
  | { status: "pending"; action: CalendarPendingAction; message: string; retryable: boolean }
  /** No compromisso is needed, or Google is not connected: nothing to do there. */
  | { status: "none"; message?: string };

type InterviewRow = {
  id: string;
  applicationId: string;
  status: InterviewStatus;
  scheduledAt: Date | null;
  durationMin: number | null;
  kind: string;
  round: number | null;
  sourceKey: string | null;
};

async function loadInterview(interviewId: string): Promise<InterviewRow | null> {
  return db.interview.findUnique({
    where: { id: interviewId },
    select: {
      id: true,
      applicationId: true,
      status: true,
      scheduledAt: true,
      durationMin: true,
      kind: true,
      round: true,
      sourceKey: true,
    },
  }) as Promise<InterviewRow | null>;
}

async function loadLink(interviewId: string): Promise<InterviewCalendarLink | null> {
  return db.interviewCalendarLink.findUnique({ where: { interviewId } });
}

async function eventInput(interview: InterviewRow, appOrigin: string) {
  const app = (await db.application.findUnique({
    where: { id: interview.applicationId },
    select: {
      id: true,
      folderName: true,
      roleTitle: true,
      company: { select: { name: true } },
      job: { select: { title: true } },
    },
  })) as {
    id: string;
    folderName: string;
    roleTitle: string | null;
    company: { name: string } | null;
    job: { title: string } | null;
  } | null;
  return interviewEventText({
    interviewId: interview.id,
    applicationId: interview.applicationId,
    kind: interview.kind,
    round: interview.round,
    scheduledAt: interview.scheduledAt!,
    durationMin: interview.durationMin,
    company: app?.company?.name ?? app?.folderName ?? "Empresa",
    job: app?.roleTitle ?? app?.job?.title ?? null,
    appOrigin,
  });
}

/**
 * What Google should hold for this interview. A completed one keeps the
 * compromisso it has, at the time it happened, and gets none when it has none.
 */
function wanted(interview: InterviewRow): "event" | "none" | "keep" {
  if (interview.status === "scheduled" && interview.scheduledAt) return "event";
  if (interview.status === "completed") return "keep";
  return "none";
}

const same = (a: Date | null | undefined, b: Date | null | undefined) =>
  (a?.getTime() ?? null) === (b?.getTime() ?? null);

/** A compromisso the link knows is in Google: written, and not deleted there. */
const liveEvent = (link: InterviewCalendarLink | null): link is InterviewCalendarLink & { eventId: string } =>
  Boolean(link?.eventId) && !link?.goneAt;

/** The compromisso sits at the time of the interview (which has a date). */
function atInterviewTime(
  at: Pick<InterviewCalendarLink, "eventStart" | "eventEnd">,
  interview: InterviewRow,
): boolean {
  if (!interview.scheduledAt) return false;
  const end = new Date(interview.scheduledAt.getTime() + (interview.durationMin ?? 60) * 60_000);
  return same(at.eventStart, interview.scheduledAt) && same(at.eventEnd, end);
}

/**
 * The pending owes only the text of the compromisso (a new stage or round):
 * as last read, Google holds it at the time of the interview. Sending it
 * never moves, brings back or replaces the compromisso, and it does not stop
 * the read from following what Marco does to it in Google.
 */
function onlyTextOwed(link: InterviewCalendarLink, interview: InterviewRow): boolean {
  return link.pending === "update" && liveEvent(link) && atInterviewTime(link, interview);
}

const NO_PENDING = { pending: null, pendingError: null, pendingSince: null, attempts: 0 } as const;

/** The link forgets its compromisso, and what was pending with it. */
const NO_EVENT = { eventId: null, etag: null, eventStart: null, eventEnd: null, goneAt: null, ...NO_PENDING } as const;

async function clearPending(link: InterviewCalendarLink | null): Promise<void> {
  if (link?.pending) await db.interviewCalendarLink.update({ where: { id: link.id }, data: NO_PENDING });
}

/** A completed interview with no compromisso in Google: there is nothing to keep, and it gets none. */
const NOTHING_TO_KEEP = "Entrevista realizada sem compromisso no Google: nada a enviar.";

/** Only the text was owed, and the compromisso was deleted in Google: the read follows that. */
const DELETED_IN_GOOGLE =
  "Compromisso apagado no Google: nada a enviar, e a entrevista volta a prevista na próxima leitura.";

/** Message for a failure, ready for the screen and the agent. Never Google's body. */
function failureMessage(err: unknown): { message: string; retryable: boolean } {
  if (err instanceof GoogleApiError) return { message: err.message, retryable: err.retryable };
  if (err instanceof CalendarNotReady) return { message: err.message, retryable: false };
  if (err instanceof CalendarWriteRefused || err instanceof MissingInterviewsCalendar) {
    return { message: err.message, retryable: false };
  }
  console.error("[google-calendar] unexpected failure", err instanceof Error ? err.name : "erro");
  return { message: "Falha inesperada ao falar com o Google: tente de novo.", retryable: true };
}

class MissingInterviewsCalendar extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MissingInterviewsCalendar";
  }
}

/** The one the app created before, or a new one; kept on the connection. */
async function findOrCreateInterviewsCalendar(
  session: CalendarSession,
  listed?: CalendarListEntry[],
): Promise<WritableCalendar> {
  const found = await ensureInterviewsCalendar(
    session.access,
    await rememberedInterviewsCalendarIds(session.connection),
    listed,
  );
  if (found.status === "missing") throw new MissingInterviewsCalendar(found.message);
  if (found.id !== session.connection.interviewsCalendarId) {
    await saveInterviewsCalendarId(found.id);
    session.connection.interviewsCalendarId = found.id;
  }
  return asWritableCalendar(found.id, found.id);
}

/** "Entrevistas" as the connection keeps it, found or created when it keeps none. */
async function interviewsCalendar(session: CalendarSession): Promise<WritableCalendar> {
  const id = session.connection.interviewsCalendarId;
  return id ? asWritableCalendar(id, id) : findOrCreateInterviewsCalendar(session);
}

/**
 * Runs a call in "Entrevistas". When Google does not find the calendar itself
 * (it was deleted there), the app creates another, keeps it and runs the call
 * once more in it (design): the compromissos of the deleted one went with it.
 * Any other failure, or the calendar still being there, is the original error.
 */
async function inInterviewsCalendar<T>(
  session: CalendarSession,
  target: { calendar: WritableCalendar; replaced: boolean },
  call: (calendar: WritableCalendar) => Promise<T>,
): Promise<T> {
  try {
    return await call(target.calendar);
  } catch (err) {
    if (target.replaced || !(err instanceof GoogleApiError) || err.reason !== "not_found") throw err;
    const listed = await listCalendars(session.access);
    if (listed.some((entry) => entry.id === target.calendar.id)) throw err;
    target.calendar = await findOrCreateInterviewsCalendar(session, listed);
    target.replaced = true;
    return call(target.calendar);
  }
}

async function markPending(
  interviewId: string,
  link: InterviewCalendarLink | null,
  action: CalendarPendingAction,
  calendarId: string | null,
  pendingError?: string,
): Promise<InterviewCalendarLink> {
  const data = {
    pending: action,
    pendingSince: link?.pendingSince ?? new Date(),
    calendarId: link?.calendarId ?? calendarId,
    ...(pendingError === undefined ? {} : { pendingError }),
  };
  return db.interviewCalendarLink.upsert({
    where: { interviewId },
    create: {
      interviewId,
      eventId: null,
      etag: null,
      eventStart: null,
      eventEnd: null,
      goneAt: null,
      pendingError: null,
      attempts: 0,
      ...data,
    },
    update: data,
  });
}

async function recordFailure(link: InterviewCalendarLink, err: unknown, action: CalendarPendingAction): Promise<CalendarOutcome> {
  const { message, retryable } = failureMessage(err);
  await db.interviewCalendarLink.update({
    where: { id: link.id },
    data: { pendingError: message, attempts: link.attempts + 1 },
  });
  return { status: "pending", action, message, retryable };
}

function written(event: GoogleEvent, calendar: WritableCalendar) {
  const item = normalizeEvent(event, { id: calendar.id, name: "", isInterviews: true }, DEFAULT_TIME_ZONE);
  return {
    calendarId: calendar.id,
    eventId: event.id,
    etag: event.etag ?? null,
    eventStart: item?.start ?? null,
    eventEnd: item?.end ?? null,
    goneAt: null,
    pending: null,
    pendingError: null,
    pendingSince: null,
    attempts: 0,
  };
}

/**
 * Brings Google in line with the interview: creates, moves or removes its
 * compromisso in "Entrevistas". Called after the interview is written; never
 * throws for a Google failure, which becomes a pending.
 */
export async function syncInterviewCalendar(
  interviewId: string,
  options: SessionOptions = {},
): Promise<CalendarOutcome> {
  const interview = await loadInterview(interviewId);
  if (!interview) return { status: "none" };
  let link = await loadLink(interviewId);
  const want = wanted(interview);

  if (want === "keep" && !liveEvent(link)) {
    // Completed without a compromisso in Google: a pending to create it (left
    // by the vault sync before the interview happened) no longer applies.
    await clearPending(link);
    return { status: "none", message: NOTHING_TO_KEEP };
  }

  let action: CalendarPendingAction;
  if (want === "none") {
    if (!link?.eventId) {
      await clearPending(link);
      return { status: "none" };
    }
    if (link.goneAt) {
      // Already deleted in Google: only the link forgets it.
      await db.interviewCalendarLink.update({ where: { id: link.id }, data: NO_EVENT });
      return { status: "synced", action: "deleted", eventId: null };
    }
    action = "delete";
  } else if (!link?.eventId) {
    action = "create";
  } else {
    // Scheduled, or completed with its compromisso: Google holds it at the
    // time of the interview, with its current text. A pending (a move or a
    // new stage the vault sync left) is sent even when the times agree; a
    // new stage alone sends only the text (`onlyTextOwed`).
    if (!link.pending && !link.goneAt && atInterviewTime(link, interview)) {
      return { status: "synced", action: "unchanged", eventId: link.eventId };
    }
    action = "update";
  }

  const state = await readConnection();
  if (state.status !== "connected" && state.status !== "reconnect") {
    // Never connected (or switched off): marking an interview does not need
    // Google. A compromisso that already exists keeps its pending, so the
    // next connection brings it in line.
    if (action === "create" && !link) {
      return { status: "none", message: "message" in state ? state.message : "Google Calendar não conectado." };
    }
  }

  link = await markPending(
    interviewId,
    link,
    action,
    state.status === "connected" ? state.interviewsCalendarId : null,
  );
  if (state.status !== "connected") {
    const message = "message" in state ? state.message : "Google Calendar não conectado: conecte para enviar o compromisso.";
    await db.interviewCalendarLink.update({ where: { id: link.id }, data: { pendingError: message } });
    return { status: "pending", action, message, retryable: false };
  }

  const current = link;
  const onlyText = action === "update" && onlyTextOwed(current, interview);
  try {
    return await withCalendar(async (session) => {
      const calendar = await interviewsCalendar(session);
      // A compromisso written in an "Entrevistas" the connection no longer
      // keeps went with that calendar: the connection only leaves one that is
      // not in the account any more (`ensureInterviewsCalendar`), and the app
      // writes only in the current one. Moving it creates the compromisso
      // there; removing it only forgets the link.
      const elsewhere = (current.calendarId ?? calendar.id) !== calendar.id;
      if (action === "delete") {
        if (!elsewhere) await deleteEvent(session.access, calendar, current.eventId!);
        await db.interviewCalendarLink.update({ where: { id: current.id }, data: NO_EVENT });
        return { status: "synced", action: "deleted", eventId: null } as const;
      }

      const text = await eventInput(interview, session.connection.appOrigin);
      const write = { ...text, privateProperties: { [INTERVIEW_PROPERTY]: interview.id } };
      const target = { calendar, replaced: false };
      let event: GoogleEvent | null = null;
      // The compromisso is not in Google any more: it went with a deleted
      // "Entrevistas", it was emptied from Google's trash, or it is in the
      // trash and this write does not bring it back.
      let gone = action === "update" && elsewhere;
      if (action === "update" && !elsewhere) {
        try {
          event = await patchEvent(
            session.access,
            calendar,
            current.eventId!,
            onlyText ? { summary: text.summary, description: text.description } : write,
            // Only an interview marked here at a new time brings its compromisso back.
            { restore: want === "event" && !onlyText },
          );
          gone = event.status === "cancelled";
        } catch (err) {
          if (!(err instanceof GoogleApiError) || (err.reason !== "not_found" && err.reason !== "gone")) throw err;
          gone = true;
        }
      }

      if (gone && want === "keep") {
        // A completed interview keeps the compromisso it has, and gets none
        // when that one is not in Google any more.
        await db.interviewCalendarLink.update({ where: { id: current.id }, data: NO_EVENT });
        return { status: "none", message: NOTHING_TO_KEEP } as const;
      }
      if (onlyText && (gone || !atInterviewTime(written(event!, calendar), interview))) {
        // Moved or deleted in Google since the last read: the text was all
        // that was owed, so the compromisso stays as Marco left it. The link
        // keeps its version mark, so the next read sees the change and the
        // interview follows it, as it would without the pending.
        await db.interviewCalendarLink.update({ where: { id: current.id }, data: NO_PENDING });
        return gone
          ? ({ status: "none", message: DELETED_IN_GOOGLE } as const)
          : ({ status: "synced", action: "updated", eventId: event!.id } as const);
      }
      // Gone for good, for an interview marked here at a new time: a new one replaces it.
      if (gone) event = null;
      if (!event && current.attempts > 0 && (action === "create" || elsewhere)) {
        // A create that failed may have reached Google before the answer was lost.
        const [existing] = await inInterviewsCalendar(session, target, (into) =>
          findInterviewEvents(session.access, into, INTERVIEW_PROPERTY, interview.id),
        );
        if (existing) event = await patchEvent(session.access, target.calendar, existing.id, write);
      }
      const created = !event;
      event ??= await inInterviewsCalendar(session, target, (into) => insertEvent(session.access, into, write));
      await db.interviewCalendarLink.update({ where: { id: current.id }, data: written(event, target.calendar) });
      return { status: "synced", action: created ? "created" : "updated", eventId: event.id } as const;
    }, options);
  } catch (err) {
    return recordFailure(current, err, action);
  }
}

/** The pending of an interview, for the screen and the agent. `null`: in line with Google. */
export type CalendarPending = {
  action: CalendarPendingAction;
  message: string | null;
  since: Date | null;
  attempts: number;
};

export function pendingOf(link: Pick<InterviewCalendarLink, "pending" | "pendingError" | "pendingSince" | "attempts"> | null): CalendarPending | null {
  if (!link?.pending) return null;
  return { action: link.pending, message: link.pendingError, since: link.pendingSince, attempts: link.attempts };
}

/** The word for what Google is missing, as the dossier and the agents read it. */
export const PENDING_VERB = { create: "criar", update: "atualizar", delete: "remover" } as const satisfies Record<
  CalendarPendingAction,
  string
>;

export type SendingTool = "schedule_interview" | "unschedule_interview";

/**
 * The tool of a key with `calendar:write` that sends this pending, besides
 * [ tentar de novo ] in the dossier: `schedule_interview` creates or moves the
 * compromisso, and only `unschedule_interview` removes it. None for a
 * completed interview: both tools refuse it, so only the dossier sends what
 * its compromisso is missing.
 */
export function sendingTool(action: CalendarPendingAction, status: InterviewStatus): SendingTool | null {
  if (status === "completed") return null;
  return action === "delete" ? "unschedule_interview" : "schedule_interview";
}

/**
 * Why the link is pending after a change made outside the calendar tools,
 * and what sends it. Without a connection nothing can be sent until there is
 * one again, so the message says to connect first.
 */
function staleMessage(tool: SendingTool | null, connected: boolean): string {
  if (!connected) {
    return "A entrevista mudou fora da agenda com o Google Calendar desconectado: conecte a conta em Configurações e tente de novo para levar a mudança ao Google.";
  }
  return tool
    ? `A entrevista mudou fora da agenda: tente de novo (ou chame ${tool}) para levar a mudança ao Google.`
    : "A entrevista realizada mudou fora da agenda: tente de novo, aqui no dossiê, para levar a mudança ao compromisso no Google.";
}

/** A pending as the vault sync reads it: also the tool that sends it, if any. */
export type StalePending = CalendarPending & { tool: SendingTool | null };

/**
 * An interview changed outside the calendar tools (`upsert_interview`,
 * `revert_sync_run`), whose keys do not have `calendar:write`: they never
 * write to Google. The link records what Google is missing (create, move or
 * remove the compromisso, or rewrite its text), visible in the dossier and the
 * week and repeatable, and [ tentar de novo ] or the tool that does it
 * (`sendingTool`) sends it.
 *
 * - `time`: the date, duration or situation changed (or the interview was
 *   born with a date). A date given to an interview without a compromisso
 *   while Google is not connected leaves nothing: there is nothing to send
 *   until it is. One that already has a compromisso (Google was disconnected
 *   after it was written) keeps what Google is missing, so the compromisso is
 *   brought in line once Google is connected again: without the pending, a
 *   removed date would leave it there for good.
 * - `text`: the stage or the round changed. Only a compromisso that exists
 *   has text to bring up to date, and only the text is sent: the read keeps
 *   following the compromisso moved or deleted in Google (`onlyTextOwed`).
 *
 * A completed interview keeps the compromisso it has, moved to when it
 * happened, and gets none when it has none: a pending to create or remove no
 * longer applies to it, and one whose compromisso is no longer in Google is
 * sent as nothing (`syncInterviewCalendar` only forgets the link).
 */
export async function markCalendarStale(
  interviewId: string,
  changed: { time: boolean; text: boolean } = { time: true, text: false },
): Promise<StalePending | null> {
  const [link, interview] = await Promise.all([loadLink(interviewId), loadInterview(interviewId)]);
  if (!interview) return null;
  const want = wanted(interview);
  const view = (row: InterviewCalendarLink | null): StalePending | null => {
    const pending = pendingOf(row);
    return pending && { ...pending, tool: sendingTool(pending.action, interview.status) };
  };
  const mark = async (action: CalendarPendingAction, target: InterviewCalendarLink) => {
    const state = await readConnection();
    const updated = await db.interviewCalendarLink.update({
      where: { id: target.id },
      data: {
        pending: action,
        pendingSince: target.pendingSince ?? new Date(),
        pendingError: staleMessage(sendingTool(action, interview.status), state.status === "connected"),
      },
    });
    return view(updated);
  };

  if (!changed.time) {
    // Only the text changed: only a compromisso that is there has any to rewrite.
    if (!changed.text || want === "none" || !liveEvent(link)) return view(link);
    return mark("update", link);
  }

  if (want === "keep" && !liveEvent(link)) {
    // Completed with nothing in Google: it gets no compromisso now.
    await clearPending(link);
    return null;
  }

  if (!link?.eventId) {
    if (want === "none") {
      // Nothing in Google to remove: a pending create no longer applies.
      await clearPending(link);
      return null;
    }
    const state = await readConnection();
    if (state.status !== "connected" && state.status !== "reconnect") return view(link);
    const marked = await markPending(
      interviewId,
      link,
      "create",
      state.status === "connected" ? state.interviewsCalendarId : null,
      staleMessage(sendingTool("create", interview.status), state.status === "connected"),
    );
    return view(marked);
  }

  if (want === "none") return mark("delete", link);
  if (link.goneAt || !atInterviewTime(link, interview) || changed.text) return mark("update", link);

  // In line: Google holds the compromisso at the time of the interview.
  if (link.pending === "update") {
    // Still owed (a stage changed before, or a send that failed): kept, with
    // the message of who can send it now.
    return want === "keep" ? mark("update", link) : view(link);
  }
  // A removal left pending no longer applies: the date is back where the
  // compromisso is (scheduled again, or completed at that time).
  await clearPending(link);
  return null;
}

/**
 * How many interviews of this application still have their compromisso in
 * "Entrevistas". Deleting the application in the backoffice takes its
 * interviews and their links with it (cascade) and does not write to Google,
 * so these stay there, and the deletion says how many.
 */
export async function liveCompromissosOf(applicationId: string): Promise<number> {
  const interviews = await db.interview.findMany({ where: { applicationId }, select: { id: true } });
  const links = await Promise.all(interviews.map((row) => loadLink(row.id)));
  return links.filter((link) => link?.eventId && !link.goneAt).length;
}

// ---------------------------------------------------------------------------
// reconciliation
// ---------------------------------------------------------------------------

export type ReconcileChange = "moved" | "gone" | "restored" | "local_changed" | "unchanged" | "skipped";

export type ReconcileResult =
  | { status: "ok"; changes: { interviewId: string; change: ReconcileChange }[] }
  /** Never connected, or the integration is off: there is nothing to follow. */
  | { status: "not_connected" }
  /** Connected but Google could not be asked (down, or the access was revoked). */
  | { status: "unavailable"; message: string; retryable: boolean };

/**
 * Who caused a write of the reconciliation, when it was an MCP call
 * (`list_calendar`): the same marks every MCP write leaves on the row.
 */
export type WriteStamp = { lastMcpTool: string; lastApiKeyId: string };

async function history(
  applicationId: string,
  type: string,
  subject: string,
  bodyMd: string,
  stamp: WriteStamp | undefined,
): Promise<void> {
  await db.applicationEvent.create({
    data: { applicationId, type, subject, bodyMd, channel: "google_calendar", ...stamp },
  });
}

const when = (date: Date | null) => formatDateTime(date);

/**
 * One link against its own compromisso, read in the calendar it was written
 * in: the current "Entrevistas", or one the app created before. A compromisso
 * whose "Entrevistas" was deleted in Google is gone with it, and the
 * interview goes back to planned like any other.
 *
 * A change made here and not yet sent (a pending) wins over Google, so the
 * link is not read; a pending that owes only the text (`onlyTextOwed`) does
 * not hold the time, and the interview follows its compromisso as usual.
 */
async function reconcileOne(
  access: CalendarAccess,
  interview: InterviewRow,
  link: InterviewCalendarLink,
  stamp: WriteStamp | undefined,
): Promise<ReconcileChange> {
  const calendarId = link.calendarId;
  if (!link.eventId || !calendarId) return "skipped";
  if (link.pending && !onlyTextOwed(link, interview)) return "skipped";
  const watching = interview.status === "scheduled" || (interview.status === "planned" && link.goneAt !== null);
  if (!watching) return "skipped";

  const lookup = await getEvent(access, calendarId, link.eventId, link.goneAt ? null : link.etag);

  if (lookup.found === false && lookup.reason === "not_modified") {
    if (interview.status === "scheduled" && link.eventStart && !same(interview.scheduledAt, link.eventStart)) {
      await markCalendarStale(interview.id);
      return "local_changed";
    }
    return "unchanged";
  }

  // Compare-and-set on the version mark: two readers at once apply a change once.
  const claim = (data: Record<string, unknown>) =>
    db.interviewCalendarLink.updateMany({ where: { id: link.id, etag: link.etag }, data });

  if (lookup.found === false) {
    if (link.goneAt) return "unchanged";
    // A text still owed goes with the compromisso: there is none to rewrite.
    if ((await claim({ goneAt: new Date(), ...NO_PENDING })).count !== 1) return "skipped";
    const state = resolveInterviewState(interview, { scheduledAt: null });
    if (!state.ok) return "skipped";
    await db.interview.update({
      where: { id: interview.id },
      data: { status: state.status, scheduledAt: state.scheduledAt, ...stamp },
    });
    await history(
      interview.applicationId,
      "interview_unscheduled",
      "Compromisso apagado no Google Calendar: a entrevista voltou a prevista",
      `${stageLabel(interview.kind, interview.round)}, que estava marcada para ${when(interview.scheduledAt)}.`,
      stamp,
    );
    return "gone";
  }

  const item = normalizeEvent(lookup.event, { id: calendarId, name: "", isInterviews: true }, DEFAULT_TIME_ZONE);
  if (!item || item.allDay) return "skipped";
  const minutes = Math.max(5, Math.round((item.end.getTime() - item.start.getTime()) / 60_000));
  const linkData = { etag: lookup.event.etag ?? null, eventStart: item.start, eventEnd: item.end, goneAt: null };

  if (interview.status === "planned") {
    // Restored in Google after it was deleted there.
    if (interview.scheduledAt !== null) return "skipped";
    if ((await claim(linkData)).count !== 1) return "skipped";
    await db.interview.update({
      where: { id: interview.id },
      data: { status: "scheduled", scheduledAt: item.start, durationMin: minutes, ...stamp },
    });
    await history(
      interview.applicationId,
      "interview_scheduled",
      "Compromisso restaurado no Google Calendar: a entrevista voltou a marcada",
      `${stageLabel(interview.kind, interview.round)}, em ${when(item.start)}.`,
      stamp,
    );
    return "restored";
  }

  if (lookup.event.etag && lookup.event.etag === link.etag) return "unchanged";
  if ((await claim(linkData)).count !== 1) return "skipped";
  if (same(interview.scheduledAt, item.start) && (interview.durationMin ?? 60) === minutes) return "unchanged";
  await db.interview.update({
    where: { id: interview.id },
    data: { scheduledAt: item.start, durationMin: minutes, ...stamp },
  });
  if (!same(interview.scheduledAt, item.start)) {
    await history(
      interview.applicationId,
      "interview_rescheduled",
      "Entrevista remarcada no Google Calendar",
      `${stageLabel(interview.kind, interview.round)}: de ${when(interview.scheduledAt)} para ${when(item.start)}.`,
      stamp,
    );
  }
  return "moved";
}

/**
 * Pulls the compromissos of these interviews. Without a connection there is
 * nothing to follow and the interviews stay as they are; with Google down they
 * also stay, and the caller says so. `stamp` marks the rows written, when an
 * MCP call caused the read.
 */
export async function reconcileInterviews(
  interviewIds: string[],
  options: SessionOptions = {},
  stamp?: WriteStamp,
): Promise<ReconcileResult> {
  const state = await readConnection();
  if (state.status === "reconnect") return { status: "unavailable", message: state.message, retryable: false };
  if (state.status !== "connected") return { status: "not_connected" };
  // Each link is read in the calendar it was written in, not in the one the
  // connection keeps: an "Entrevistas" deleted in Google leaves the connection
  // without one (Configurações forgets it), and its compromissos still have to
  // be found gone.
  if (interviewIds.length === 0) return { status: "ok", changes: [] };

  const links = (
    await Promise.all(interviewIds.map((id) => loadLink(id)))
  ).filter((link): link is InterviewCalendarLink => link !== null && link.eventId !== null);
  if (links.length === 0) return { status: "ok", changes: [] };

  try {
    return await withCalendar(async (session) => {
      // In parallel: the time limit of a read is the slowest compromisso, not
      // their sum. Each link is claimed on its own version mark, so two at
      // once never touch the same row.
      const changes = await Promise.all(
        links.map(async (link) => {
          const interview = await loadInterview(link.interviewId);
          if (!interview) return { interviewId: link.interviewId, change: "skipped" as const };
          try {
            return { interviewId: interview.id, change: await reconcileOne(session.access, interview, link, stamp) };
          } catch (err) {
            // Google failing fails the read (and a 401 gets its retry in
            // `withCalendar`); a database failure on one interview skips it.
            if (err instanceof GoogleApiError) throw err;
            console.error("[google-calendar] reconcile failed", safeDbError(err));
            return { interviewId: interview.id, change: "skipped" as const };
          }
        }),
      );
      return { status: "ok", changes } as const;
    }, options);
  } catch (err) {
    const { message, retryable } = failureMessage(err);
    return { status: "unavailable", message, retryable };
  }
}

/** The dossier: every interview of the application, with a short time limit. */
export async function reconcileApplication(applicationId: string): Promise<ReconcileResult> {
  try {
    const state = await readConnection();
    if (state.status === "reconnect") return { status: "unavailable", message: state.message, retryable: false };
    if (state.status !== "connected") return { status: "not_connected" };
    const interviews = await db.interview.findMany({ where: { applicationId }, select: { id: true } });
    // A page waits for this: one short attempt, and the page says when it failed.
    return await reconcileInterviews(
      interviews.map((row) => row.id),
      { timeoutMs: 2_500, retries: 0 },
    );
  } catch (err) {
    console.error("[google-calendar] reconcile application failed", safeDbError(err));
    return { status: "unavailable", message: "Não foi possível conferir os compromissos no Google.", retryable: true };
  }
}
