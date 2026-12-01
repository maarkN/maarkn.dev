"use server";

/**
 * As entrevistas do dossiê: registrar, reordenar, marcar, remarcar e
 * desmarcar. As regras são as de `@/lib/interview-schedule`, as mesmas da
 * agenda; aqui só se lê o formulário, no fuso configurado (A5), e se diz o
 * resultado no idioma da tela (A4).
 *
 * Marcar grava a entrevista antes de falar com o Google: quando ele não
 * responde, a entrevista fica marcada e o aviso diz o que faltou, com a frase
 * do Google em português (é dado, não texto da interface).
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { getAdminLabels, getAdminSettings } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import type { CalendarOutcome } from "@/lib/google-calendar/interview-sync";
import {
  addInterview as addInterviewRow,
  moveInterview as moveInterviewRow,
  scheduleInterview as scheduleInterviewRow,
  unscheduleInterview as unscheduleInterviewRow,
  type InterviewRefusal,
} from "@/lib/interview-schedule";
import { safeDbError } from "@/lib/safe-error";
import { zonedDateTime } from "@/lib/wall-time";
import type { ActionResult } from "@/app/_actions/action-result";

const STAMP = { lastMcpTool: "admin:interviews" } as const;

/** `screening`, `system_design`: one word, as the MCP writes it. */
const KIND = /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2 — fora de try/catch
}

function revalidate(applicationId: string) {
  revalidatePath(`/admin/applications/${applicationId}`);
  revalidatePath("/admin/applications");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** A whole number in a range, or `undefined` when blank, or `null` when invalid. */
function whole(value: string, min: number, max: number): number | undefined | null {
  if (value === "") return undefined;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

type Words = Awaited<ReturnType<typeof getAdminLabels>>["dossier"]["interviews"];

/** The notice after a write: done, or done with what Google still lacks. */
function afterWrite(done: string, calendar: CalendarOutcome, words: Words): ActionResult {
  if (calendar.status === "pending") {
    return { ok: true, message: fill(words.pendingAfter, { done, reason: calendar.message }) };
  }
  return { ok: true, message: done };
}

function refused(refusal: InterviewRefusal, words: Words): ActionResult {
  switch (refusal.reason) {
    case "not_found":
      return { ok: false, message: words.notFound };
    case "closed":
      return { ok: false, message: words.closed };
    case "completed":
      return { ok: false, message: words.completedDate };
    case "invalid":
      return { ok: false, message: refusal.message ?? words.failed };
  }
}

/** Registra uma entrevista que o recrutador anunciou, depois da última. */
export async function addInterview(applicationId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const [{ dossier, common }, { timeZone }] = await Promise.all([getAdminLabels(), getAdminSettings()]);
  const words = dossier.interviews;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  const kind = text(formData, "kind");
  const round = whole(text(formData, "round"), 1, 99);
  const duration = whole(text(formData, "durationMin"), 5, 1_440);
  const when = text(formData, "scheduledAt");
  const scheduledAt = when ? zonedDateTime(when, timeZone) : null;
  const errors: Record<string, string> = {};
  if (!KIND.test(kind) || kind.length > 60) errors.kind = words.errors.kind;
  if (round === null) errors.round = words.errors.round;
  if (duration === null) errors.durationMin = words.errors.duration;
  if (when && !scheduledAt) errors.scheduledAt = words.errors.when;
  if (Object.keys(errors).length > 0) return { ok: false, message: common.checkFields, fieldErrors: errors };

  try {
    const result = await addInterviewRow(
      applicationId,
      { kind, round: round ?? null, scheduledAt, durationMin: duration ?? null },
      STAMP,
    );
    if (!result.ok) return refused(result, words);
    revalidate(result.applicationId);
    return afterWrite(result.moved ? words.addedScheduled : words.added, result.calendar, words);
  } catch (err) {
    console.error("[admin] add interview failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

/** Sobe ou desce uma entrevista na ordem do processo. */
export async function moveInterview(interviewId: string, direction: "up" | "down"): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.interviews;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  if (direction !== "up" && direction !== "down") return { ok: false, message: words.moveFailed };

  try {
    const result = await moveInterviewRow(interviewId, direction, STAMP);
    if (!result.ok) return refused(result, words);
    revalidate(result.applicationId);
    return { ok: true, message: words.moved };
  } catch (err) {
    console.error("[admin] move interview failed", safeDbError(err));
    return { ok: false, message: words.moveFailed };
  }
}

/** Marca ou remarca: a data no fuso configurado e a duração, opcional. */
export async function scheduleInterview(interviewId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const [{ dossier, common }, { timeZone }] = await Promise.all([getAdminLabels(), getAdminSettings()]);
  const words = dossier.interviews;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  const scheduledAt = zonedDateTime(text(formData, "scheduledAt"), timeZone);
  const duration = whole(text(formData, "durationMin"), 5, 1_440);
  const errors: Record<string, string> = {};
  if (!scheduledAt) errors.scheduledAt = words.errors.when;
  if (duration === null) errors.durationMin = words.errors.duration;
  if (!scheduledAt || duration === null) return { ok: false, message: common.checkFields, fieldErrors: errors };

  try {
    const result = await scheduleInterviewRow(interviewId, { scheduledAt, durationMin: duration ?? null }, STAMP);
    if (!result.ok) return refused(result, words);
    revalidate(result.applicationId);
    const done = text(formData, "mode") === "reschedule" ? words.rescheduled : words.scheduled;
    return afterWrite(done, result.calendar, words);
  } catch (err) {
    console.error("[admin] schedule interview failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

/** Tira a data: a entrevista volta a prevista e o compromisso sai do Google. */
export async function unscheduleInterview(interviewId: string): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.interviews;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  try {
    const result = await unscheduleInterviewRow(interviewId, STAMP);
    if (!result.ok) return refused(result, words);
    revalidate(result.applicationId);
    return afterWrite(words.unscheduled, result.calendar, words);
  } catch (err) {
    console.error("[admin] unschedule interview failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}
