"use server";

/**
 * The writes of the week (spec admin-agenda): schedule from a free slot, move
 * and remove, only in "Entrevistas". A compromisso of an interview is written
 * through the interview (`@/lib/interview-schedule`, the same rules as the
 * dossier): the interview first, its compromisso after, a Google failure a
 * pending. One that belongs to no interview lives only in Google
 * (`@/lib/google-calendar/appointments`), and every write there checks that it
 * is "Entrevistas" before any request. Whatever the browser sends, the server
 * decides which of the two it is, by the link it keeps.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminLabels, getAdminSettings } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import {
  createAppointment,
  moveAppointment,
  removeAppointment,
  type AppointmentResult,
} from "@/lib/google-calendar/appointments";
import type { CalendarOutcome } from "@/lib/google-calendar/interview-sync";
import { scheduleInterview, unscheduleInterview, type InterviewRefusal } from "@/lib/interview-schedule";
import { safeDbError } from "@/lib/safe-error";
import { zonedDateTime } from "@/lib/wall-time";
import type { ActionResult } from "@/app/_actions/action-result";

const STAMP = { lastMcpTool: "admin:agenda" } as const;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2 — fora de try/catch
}

function text(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function revalidate(applicationId?: string | null) {
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  if (applicationId) revalidatePath(`/admin/applications/${applicationId}`);
}

type Labels = Awaited<ReturnType<typeof getAdminLabels>>;

/**
 * The interview a compromisso belongs to, decided here. With an event, by the
 * link the backoffice keeps for it, whatever interview the browser names: an
 * event without a link is a compromisso of nobody. Without one (an interview
 * the week shows from the database, its compromisso not in Google), the
 * interview the browser names, which scheduling and unscheduling look up.
 */
async function interviewOf(data: FormData): Promise<string | null> {
  const eventId = text(data, "eventId");
  if (!eventId) return text(data, "interviewId") || null;
  const link = await db.interviewCalendarLink.findFirst({ where: { eventId }, select: { interviewId: true } });
  return link?.interviewId ?? null;
}

function afterInterview(done: string, calendar: CalendarOutcome, labels: Labels): ActionResult {
  if (calendar.status === "pending") {
    return { ok: true, message: fill(labels.dossier.interviews.pendingAfter, { done, reason: calendar.message }) };
  }
  return { ok: true, message: done };
}

function refusedInterview(refusal: InterviewRefusal, labels: Labels): ActionResult {
  const words = labels.dossier.interviews;
  if (refusal.reason === "not_found") return { ok: false, message: words.notFound };
  if (refusal.reason === "closed") return { ok: false, message: words.closed };
  if (refusal.reason === "completed") return { ok: false, message: words.completedDate };
  return { ok: false, message: refusal.message ?? labels.agenda.failed.generic };
}

function refusedAppointment(result: Extract<AppointmentResult, { ok: false }>, labels: Labels): ActionResult {
  const failed = labels.agenda.failed;
  if (result.reason === "google") return { ok: false, message: fill(failed.google, { reason: result.message }) };
  return { ok: false, message: failed[result.reason] };
}

/** When and for how long, read in the configured zone (A5); the errors are the form's. */
async function readTime(data: FormData, labels: Labels) {
  const { timeZone } = await getAdminSettings();
  const errors = labels.agenda.form.errors;
  const start = zonedDateTime(text(data, "scheduledAt"), timeZone);
  const raw = text(data, "durationMin");
  const duration = raw === "" ? 60 : Number(raw);
  const fieldErrors: Record<string, string> = {};
  if (!start) fieldErrors.scheduledAt = errors.when;
  if (!Number.isInteger(duration) || duration < 5 || duration > 1_440) fieldErrors.durationMin = errors.duration;
  return { start, duration, fieldErrors };
}

/** Schedules from a free slot: a planned interview, or a standalone compromisso. */
export async function createFromAgenda(data: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const labels = await getAdminLabels();
  const words = labels.agenda.form;
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };

  const { start, duration, fieldErrors } = await readTime(data, labels);
  const link = text(data, "link") === "loose" ? "loose" : "interview";
  const interviewId = text(data, "interviewId");
  const subject = text(data, "subject");
  if (link === "interview" && !interviewId) fieldErrors.interviewId = words.errors.interview;
  if (link === "loose" && (!subject || subject.length > 200)) fieldErrors.subject = words.errors.subject;
  if (Object.keys(fieldErrors).length > 0 || !start) {
    return { ok: false, message: labels.common.checkFields, fieldErrors };
  }

  try {
    if (link === "interview") {
      const result = await scheduleInterview(interviewId, { scheduledAt: start, durationMin: duration }, STAMP);
      if (!result.ok) return refusedInterview(result, labels);
      revalidate(result.applicationId);
      return afterInterview(words.scheduled, result.calendar, labels);
    }
    const result = await createAppointment({ title: subject, start, end: new Date(start.getTime() + duration * 60_000) });
    if (!result.ok) return refusedAppointment(result, labels);
    revalidate();
    return { ok: true, message: words.created };
  } catch (err) {
    console.error("[admin] create from agenda failed", safeDbError(err));
    return { ok: false, message: labels.agenda.failed.generic };
  }
}

/** Moves a compromisso of "Entrevistas": through its interview, or in Google alone. */
export async function moveFromAgenda(data: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const labels = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };
  const { start, duration, fieldErrors } = await readTime(data, labels);
  if (Object.keys(fieldErrors).length > 0 || !start) {
    return { ok: false, message: labels.common.checkFields, fieldErrors };
  }
  const eventId = text(data, "eventId");
  const calendarId = text(data, "calendarId");

  try {
    const interviewId = await interviewOf(data);
    if (interviewId) {
      const result = await scheduleInterview(interviewId, { scheduledAt: start, durationMin: duration }, STAMP);
      if (!result.ok) return refusedInterview(result, labels);
      revalidate(result.applicationId);
      return afterInterview(labels.agenda.move.interviewDone, result.calendar, labels);
    }
    if (!eventId || !calendarId) return { ok: false, message: labels.agenda.failed.refused };
    const result = await moveAppointment({ calendarId, eventId, start, end: new Date(start.getTime() + duration * 60_000) });
    if (!result.ok) return refusedAppointment(result, labels);
    revalidate();
    return { ok: true, message: labels.agenda.move.done };
  } catch (err) {
    console.error("[admin] move from agenda failed", safeDbError(err));
    return { ok: false, message: labels.agenda.failed.generic };
  }
}

/** Removes a compromisso of "Entrevistas"; an interview's goes back to planned, never deleted. */
export async function removeFromAgenda(data: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const labels = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };
  const eventId = text(data, "eventId");
  const calendarId = text(data, "calendarId");

  try {
    const interviewId = await interviewOf(data);
    if (interviewId) {
      const result = await unscheduleInterview(interviewId, STAMP);
      if (!result.ok) return refusedInterview(result, labels);
      revalidate(result.applicationId);
      return afterInterview(labels.agenda.remove.interviewDone, result.calendar, labels);
    }
    if (!eventId || !calendarId) return { ok: false, message: labels.agenda.failed.refused };
    const result = await removeAppointment({ calendarId, eventId });
    if (!result.ok) return refusedAppointment(result, labels);
    revalidate();
    return { ok: true, message: labels.agenda.remove.done };
  } catch (err) {
    console.error("[admin] remove from agenda failed", safeDbError(err));
    return { ok: false, message: labels.agenda.failed.generic };
  }
}
