import "server-only";
import { randomBytes } from "node:crypto";
import type { InterviewStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { UNTRANSLATED } from "@/lib/admin/locale";
import { createFormat } from "@/lib/format";
import { DEFAULT_TIME_ZONE } from "@/lib/google-calendar/config";
import { stageLabel } from "@/lib/google-calendar/event-text";
import { syncInterviewCalendar, type CalendarOutcome } from "@/lib/google-calendar/interview-sync";
import { resolveInterviewState } from "@/lib/interviews";

/**
 * The interviews of a dossier as the backoffice writes them: recorded,
 * reordered, scheduled and unscheduled (ADR 0004). The same rules as the MCP's
 * `upsert_interview`, `schedule_interview` and `unschedule_interview`: the
 * situation follows the date (`resolveInterviewState`), the interview is
 * written first and Google after, and a Google failure is a pending on the
 * link, never an interview left unwritten. The dossier and the week both call
 * these, so the two screens cannot disagree.
 *
 * The history keeps one line per change of time, in Portuguese and in the
 * default zone, like the lines the MCP writes: it is data, read again by
 * agents, not a text of the interface.
 */

const { formatDateTime } = createFormat({ locale: UNTRANSLATED, timeZone: DEFAULT_TIME_ZONE });

/** Who wrote: `admin:<action>`, like the other writes of the backoffice. */
export type InterviewStamp = { lastMcpTool: string };

export type InterviewRefusal = {
  ok: false;
  reason: "not_found" | "closed" | "completed" | "invalid";
  /** The rule's own sentence, in Portuguese, for a reason the screen has no words for. */
  message?: string;
};

export type InterviewWritten = {
  ok: true;
  interviewId: string;
  applicationId: string;
  /** The date changed (or the interview was born with one). */
  moved: boolean;
  /** What Google got; `pending` when it did not answer. */
  calendar: CalendarOutcome;
};

const GOOGLE = { timeoutMs: 5_000, retries: 1 } as const;

async function recordHistory(applicationId: string, stamp: InterviewStamp, type: string, subject: string, bodyMd: string) {
  await db.applicationEvent.create({
    data: { applicationId, type, subject, bodyMd, channel: "google_calendar", lastMcpTool: stamp.lastMcpTool },
  });
}

/** A key of its own, so an agent can name the interview: `<pasta>#interview#admin-<hex>`. */
function adminSourceKey(folderName: string): string {
  return `${folderName}#interview#admin-${randomBytes(4).toString("hex")}`;
}

/** The position after the last interview of this application. */
async function nextOrderIndex(applicationId: string): Promise<number> {
  const last = await db.interview.findFirst({
    where: { applicationId },
    orderBy: { orderIndex: "desc" },
    select: { orderIndex: true },
  });
  return last ? last.orderIndex + 1 : 0;
}

export type NewInterview = {
  kind: string;
  round: number | null;
  /** Without one, it is planned. */
  scheduledAt: Date | null;
  durationMin: number | null;
};

/** Records an interview the recruiter announced, after the last one. */
export async function addInterview(
  applicationId: string,
  input: NewInterview,
  stamp: InterviewStamp,
): Promise<InterviewWritten | InterviewRefusal> {
  const app = await db.application.findUnique({ where: { id: applicationId }, select: { id: true, folderName: true } });
  if (!app) return { ok: false, reason: "not_found" };
  const state = resolveInterviewState(null, { scheduledAt: input.scheduledAt });
  if (!state.ok) return { ok: false, reason: "invalid", message: state.message };

  const row = await db.interview.create({
    data: {
      applicationId,
      kind: input.kind,
      round: input.round,
      status: state.status,
      scheduledAt: state.scheduledAt,
      durationMin: input.durationMin,
      orderIndex: await nextOrderIndex(applicationId),
      sourceKey: adminSourceKey(app.folderName),
      lastMcpTool: stamp.lastMcpTool,
    },
    select: { id: true },
  });
  if (!state.scheduledAt) {
    return { ok: true, interviewId: row.id, applicationId, moved: false, calendar: { status: "none" } };
  }
  await recordHistory(
    applicationId,
    stamp,
    "interview_scheduled",
    "Entrevista marcada",
    `${stageLabel(input.kind, input.round)}, em ${formatDateTime(state.scheduledAt)}.`,
  );
  const calendar = await syncInterviewCalendar(row.id, GOOGLE);
  return { ok: true, interviewId: row.id, applicationId, moved: true, calendar };
}

/**
 * Marks or moves an interview: the date and time in the interview, then its
 * compromisso in "Entrevistas". A completed or cancelled one is refused.
 */
export async function scheduleInterview(
  interviewId: string,
  input: { scheduledAt: Date; durationMin: number | null },
  stamp: InterviewStamp,
): Promise<InterviewWritten | InterviewRefusal> {
  const interview = await db.interview.findUnique({ where: { id: interviewId } });
  if (!interview) return { ok: false, reason: "not_found" };
  if (interview.status === "completed" || interview.status === "cancelled") return { ok: false, reason: "closed" };
  const state = resolveInterviewState(interview, { status: "scheduled", scheduledAt: input.scheduledAt });
  if (!state.ok) return { ok: false, reason: "invalid", message: state.message };

  const durationMin = input.durationMin ?? interview.durationMin;
  await db.interview.update({
    where: { id: interview.id },
    data: { status: state.status, scheduledAt: state.scheduledAt, durationMin, lastMcpTool: stamp.lastMcpTool },
  });
  const moved = interview.scheduledAt?.getTime() !== input.scheduledAt.getTime();
  if (moved) {
    const stage = stageLabel(interview.kind, interview.round);
    await recordHistory(
      interview.applicationId,
      stamp,
      interview.scheduledAt ? "interview_rescheduled" : "interview_scheduled",
      interview.scheduledAt ? "Entrevista remarcada" : "Entrevista marcada",
      interview.scheduledAt
        ? `${stage}: de ${formatDateTime(interview.scheduledAt)} para ${formatDateTime(input.scheduledAt)}.`
        : `${stage}, em ${formatDateTime(input.scheduledAt)}.`,
    );
  }
  const calendar = await syncInterviewCalendar(interview.id, GOOGLE);
  return { ok: true, interviewId: interview.id, applicationId: interview.applicationId, moved, calendar };
}

/**
 * Takes the date away: the interview goes back to planned, with its notes, and
 * is never deleted; its compromisso leaves "Entrevistas". A cancelled one
 * keeps its date and only loses the compromisso. A completed one is refused.
 */
export async function unscheduleInterview(
  interviewId: string,
  stamp: InterviewStamp,
): Promise<InterviewWritten | InterviewRefusal> {
  const interview = await db.interview.findUnique({ where: { id: interviewId } });
  if (!interview) return { ok: false, reason: "not_found" };
  if (interview.status === "completed") return { ok: false, reason: "completed" };
  const state =
    interview.status === "cancelled"
      ? ({ ok: true, status: interview.status, scheduledAt: interview.scheduledAt } as const)
      : resolveInterviewState(interview, { scheduledAt: null });
  if (!state.ok) return { ok: false, reason: "invalid", message: state.message };

  const moved = interview.scheduledAt?.getTime() !== state.scheduledAt?.getTime() || interview.status !== state.status;
  if (moved) {
    await db.interview.update({
      where: { id: interview.id },
      data: { status: state.status, scheduledAt: state.scheduledAt, lastMcpTool: stamp.lastMcpTool },
    });
    await recordHistory(
      interview.applicationId,
      stamp,
      "interview_unscheduled",
      "Entrevista desmarcada",
      `${stageLabel(interview.kind, interview.round)}, que estava marcada para ${formatDateTime(interview.scheduledAt)}.`,
    );
  }
  const calendar = await syncInterviewCalendar(interview.id, GOOGLE);
  return { ok: true, interviewId: interview.id, applicationId: interview.applicationId, moved, calendar };
}

/**
 * Moves an interview one place up or down in the process. The positions are
 * written again from 0, in the order the dossier shows, so two interviews that
 * shared a place (the vault can do that) get one each.
 */
export async function moveInterview(
  interviewId: string,
  direction: "up" | "down",
  stamp: InterviewStamp,
): Promise<{ ok: true; applicationId: string; moved: boolean } | InterviewRefusal> {
  const interview = await db.interview.findUnique({ where: { id: interviewId }, select: { applicationId: true } });
  if (!interview) return { ok: false, reason: "not_found" };
  const siblings = await db.interview.findMany({
    where: { applicationId: interview.applicationId },
    orderBy: [{ orderIndex: "asc" }, { scheduledAt: "asc" }, { createdAt: "asc" }],
    select: { id: true, orderIndex: true },
  });
  const order = siblings.map((row) => row.id);
  const index = order.indexOf(interviewId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= order.length) {
    return { ok: true, applicationId: interview.applicationId, moved: false };
  }
  [order[index], order[target]] = [order[target], order[index]];
  const current = new Map(siblings.map((row) => [row.id, row.orderIndex]));
  await db.$transaction(
    order
      .map((id, position) => ({ id, position }))
      .filter(({ id, position }) => current.get(id) !== position)
      .map(({ id, position }) =>
        db.interview.update({ where: { id }, data: { orderIndex: position, lastMcpTool: stamp.lastMcpTool } }),
      ),
  );
  return { ok: true, applicationId: interview.applicationId, moved: true };
}

/** Situations whose date the dossier may change from the backoffice. */
export const SCHEDULABLE: ReadonlySet<InterviewStatus> = new Set<InterviewStatus>(["planned", "scheduled"]);
