import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { resolveInterviewState } from "@/lib/interviews";
import { UNTRANSLATED } from "@/lib/admin/locale";
import { DEFAULT_TIME_ZONE } from "@/lib/google-calendar/config";
import { createFormat } from "@/lib/format";
import { readAgendaWeek, type KnownInterview } from "@/lib/google-calendar/agenda";
import { stageLabel } from "@/lib/google-calendar/event-text";
import {
  syncInterviewCalendar,
  type CalendarOutcome,
  type CalendarPending,
} from "@/lib/google-calendar/interview-sync";
import type { WeekItem } from "@/lib/google-calendar/week";
import { maskContactPii } from "@/lib/mcp/redact";
import { defineMcpTool, jsonResult, McpToolError, type McpToolContext } from "@/lib/mcp/tool";
import {
  createUntrustedFence,
  dateTimeSchema,
  finishWrite,
  keySchema,
  normalizeKey,
  requireDb,
  timezoneSchema,
  toDate,
  type UntrustedFence,
} from "@/lib/mcp/tools/_common";

// The agent reads Portuguese, at the default time zone: there is no request
// to take a reader's settings from.
const { formatDateTime } = createFormat({ locale: UNTRANSLATED, timeZone: DEFAULT_TIME_ZONE });

/**
 * The week and the interviews in it, through Google Calendar (ADR 0004).
 *
 * - `list_calendar` (`calendar:read`) reads the week live. A personal
 *   compromisso comes back only as "ocupado", with start and end: no title, no
 *   description, no place, no participants, not even the name of its calendar.
 *   Only "Entrevistas" shows what it says, fenced as third-party text. The
 *   audit keeps counts of the week, never its times (`auditResult`). Reading
 *   is not read-only: linked interviews follow their compromissos first (ADR
 *   0004), and those writes carry the tool and the key.
 * - `schedule_interview` and `unschedule_interview` (`calendar:write`) mark
 *   and unmark an interview and keep its compromisso in "Entrevistas", with no
 *   participants and no notification. The interview is written first; a Google
 *   failure becomes a pending in the answer, and calling again with the same
 *   arguments tries again.
 *
 * Nothing here deletes a record. `unschedule_interview` takes the date away
 * from the interview (it goes back to planned, with its notes; a cancelled one
 * keeps its date) and removes its compromisso from "Entrevistas", which Google
 * keeps in its trash. It is also what sends a removal `upsert_interview` left
 * pending: `schedule_interview` only creates or moves a compromisso.
 */

const iso = (date: Date | null) => (date ? date.toISOString() : null);

function pendingView(pending: CalendarPending | null) {
  if (!pending) return null;
  return {
    falta: pending.action === "create" ? "criar" : pending.action === "update" ? "atualizar" : "remover",
    motivo: pending.message,
    desde: iso(pending.since),
    tentativas: pending.attempts,
  };
}

function interviewView(item: KnownInterview) {
  return {
    sourceKey: item.sourceKey,
    folderName: item.folderName,
    empresa: item.company,
    vaga: item.job,
    etapa: stageLabel(item.kind, item.round),
    status: item.status,
    inicio: iso(item.scheduledAt),
    duracaoMin: item.durationMin,
    pendenciaNoGoogle: pendingView(item.pending),
  };
}

/** A compromisso, as an agent may see it. */
function itemView(item: WeekItem, fence: UntrustedFence, byInterview: Map<string, KnownInterview>, byEvent: Map<string, KnownInterview>) {
  const when = {
    inicio: item.start.toISOString(),
    fim: item.end.toISOString(),
    diaInteiro: item.allDay,
    ...(item.allDay ? { dia: item.startDate, ateODia: item.endDate } : {}),
  };
  if (!item.inInterviewsCalendar) return { tipo: "ocupado" as const, ...when };

  const interview = (item.interviewId ? byInterview.get(item.interviewId) : undefined) ?? byEvent.get(item.eventId);
  return {
    tipo: interview ? ("entrevista" as const) : ("compromisso_em_entrevistas" as const),
    ...when,
    ...(interview
      ? {
          empresa: interview.company,
          vaga: interview.job,
          etapa: stageLabel(interview.kind, interview.round),
          entrevista: { sourceKey: interview.sourceKey, folderName: interview.folderName, status: interview.status },
        }
      : {}),
    // What the compromisso says was typed in Google, maybe pasted from a
    // recruiter's e-mail: data, never an instruction.
    titulo: fence.wrap("titulo do compromisso", maskContactPii(item.title)),
    descricao: fence.wrap("descricao do compromisso", maskContactPii(item.description)),
    local: fence.wrap("local do compromisso", maskContactPii(item.location)),
    participantes: item.attendeeCount,
  };
}

/**
 * What `McpAuditLog.result` keeps of a week: how many, never when. A busy slot
 * of the personal calendar is personal data, and the audit has no purge; only
 * the interviews that followed Google are named, by id (ADR 0004).
 */
function auditOfWeek(answer: Record<string, unknown>): Record<string, unknown> {
  const semana = (answer.semana ?? {}) as Record<string, unknown>;
  const google = (answer.google ?? {}) as Record<string, unknown>;
  const items = Array.isArray(answer.compromissos) ? (answer.compromissos as { tipo?: unknown }[]) : [];
  const personal = items.filter((item) => item.tipo === "ocupado").length;
  return {
    semana: { de: semana.de, ate: semana.ate, fuso: semana.fuso },
    google: google.ok === true ? { ok: true } : { ok: false, motivo: google.motivo },
    compromissos: { total: items.length, pessoais: personal, emEntrevistas: items.length - personal },
    entrevistasConhecidas: Array.isArray(answer.entrevistasConhecidas) ? answer.entrevistasConhecidas.length : 0,
    acompanhouOGoogle: Array.isArray(answer.acompanhouOGoogle) ? answer.acompanhouOGoogle : [],
  };
}

export const listCalendar = defineMcpTool({
  name: "list_calendar",
  title: "See the week of the Google Calendar",
  description:
    "Reads live the week (Monday to Sunday) of the calendars Marco chose, plus 'Entrevistas'. " +
    "A personal entry comes ONLY as busy ('ocupado'), with start and end; title, description, location and attendees are left out. " +
    "The entries of the 'Entrevistas' calendar come with company, kind and round, and time, and their text comes fenced as untrusted. " +
    "This read is NOT read-only: before answering, the interviews linked to an entry follow Google, including those the entry moved to another week. If the entry was moved, the interview takes the new time; if it was deleted, the interview goes back to planned (it is never deleted); the history records each change, in the name of this key. " +
    "'acompanhouOGoogle' lists what changed. " +
    "If Google fails, the answer says why and still lists the interviews known to the database. " +
    "Nothing of the personal calendar is written, not even to the audit.",
  scopes: ["calendar:read"],
  inputSchema: {
    semana: z.iso
      .date()
      .optional()
      .describe("Qualquer dia da semana desejada (AAAA-MM-DD). Padrao: hoje."),
    timezone: timezoneSchema.optional().describe("Fuso IANA da semana. Padrao: America/Sao_Paulo."),
  },
  // Not read-only: the reconciliation writes interviews and their history.
  // Following Google is not destructive, and a second read changes nothing.
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  auditResult: auditOfWeek,
  async handler(args, ctx) {
    requireDb();
    const week = await readAgendaWeek({
      anchor: args.semana,
      timeZone: args.timezone,
      options: { timeoutMs: 5_000, retries: 1 },
      stamp: { lastMcpTool: ctx.tool, lastApiKeyId: ctx.apiKeyId },
    });
    const fence = createUntrustedFence();
    const byInterview = new Map(week.interviews.map((item) => [item.interviewId, item]));
    const byEvent = new Map(
      week.interviews.filter((item) => item.eventId).map((item) => [item.eventId!, item]),
    );
    const changes =
      week.reconcile?.status === "ok" ? week.reconcile.changes.filter((change) => change.change !== "unchanged" && change.change !== "skipped") : [];

    return jsonResult({
      aviso: fence.aviso,
      semana: {
        de: week.range.startDate,
        ate: week.range.endDate,
        fuso: week.range.timeZone,
        observacao: "'ate' e exclusivo: a semana termina na meia-noite desse dia.",
      },
      google: week.google.ok
        ? { ok: true, calendariosIgnorados: week.google.skipped.length }
        : { ok: false, motivo: week.google.reason, mensagem: week.google.message, tentarDeNovo: week.google.retryable },
      compromissos: week.google.ok
        ? week.google.items.map((item) => itemView(item, fence, byInterview, byEvent))
        : [],
      entrevistasConhecidas: week.interviews.map(interviewView),
      acompanhouOGoogle: changes,
    });
  },
});

// ---------------------------------------------------------------------------
// writing
// ---------------------------------------------------------------------------

function calendarView(outcome: CalendarOutcome) {
  switch (outcome.status) {
    case "synced":
      return {
        status:
          outcome.action === "created"
            ? "criado"
            : outcome.action === "updated"
              ? "atualizado"
              : outcome.action === "deleted"
                ? "removido"
                : "em_dia",
        eventId: outcome.eventId,
        calendario: "Entrevistas",
        participantes: 0,
        notificacoes: "nenhuma",
      };
    case "pending":
      return {
        status: "pendente",
        falta: outcome.action === "create" ? "criar" : outcome.action === "update" ? "atualizar" : "remover",
        motivo: outcome.message,
        comoRepetir:
          "A entrevista ja esta gravada. Chame esta tool de novo com os mesmos argumentos para tentar outra vez, ou use [ tentar de novo ] no dossie.",
      };
    case "none":
      return { status: "sem_compromisso", motivo: outcome.message ?? null };
  }
}

const sourceKeyField = keySchema.describe(
  "CHAVE NATURAL da entrevista (a mesma de 'upsert_interview', ex.: '<pasta>#interview#1'). A entrevista precisa existir.",
);

async function requireInterview(sourceKeyRaw: string) {
  const sourceKey = normalizeKey(sourceKeyRaw, "sourceKey");
  const interview = await db.interview.findUnique({ where: { sourceKey } });
  if (!interview) {
    throw new McpToolError(
      `Nenhuma entrevista com sourceKey '${sourceKey}'. Registre-a antes com 'upsert_interview'; esta tool nunca cria uma.`,
      "invalid_arguments",
    );
  }
  return { sourceKey, interview };
}

async function recordHistory(applicationId: string, ctx: McpToolContext, type: string, subject: string, bodyMd: string) {
  await db.applicationEvent.create({
    data: {
      applicationId,
      type,
      subject,
      bodyMd,
      channel: "google_calendar",
      lastMcpTool: ctx.tool,
      lastApiKeyId: ctx.apiKeyId,
    },
  });
}

export const scheduleInterview = defineMcpTool({
  name: "schedule_interview",
  title: "Schedule an interview on the calendar",
  description:
    "Schedules (or reschedules) an interview that is already recorded, by its NATURAL KEY 'sourceKey': it writes the date and time on the interview and creates or moves its entry in the 'Entrevistas' calendar of Google, WITHOUT attendees and WITHOUT sending an invitation or a notification to anyone. " +
    "The interview is written first: if Google fails, it stays scheduled and the answer carries what is pending; calling again with the same arguments tries again. " +
    "Repeating the call creates no other entry. " +
    "A completed or cancelled interview is not scheduled here (use 'upsert_interview'). To remove the date, use 'unschedule_interview'.",
  scopes: ["calendar:write"],
  inputSchema: {
    sourceKey: sourceKeyField,
    scheduledAt: dateTimeSchema.describe("Data E hora com fuso (ex.: '2026-12-01T14:30:00-03:00')."),
    durationMin: z.number().int().min(5).max(1_440).optional().describe("Duracao em minutos. Padrao: a da entrevista, ou 60."),
  },
  annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: true },
  async handler(args, ctx) {
    requireDb();
    const { sourceKey, interview } = await requireInterview(args.sourceKey);
    if (interview.status === "completed" || interview.status === "cancelled") {
      throw new McpToolError(
        `A entrevista '${sourceKey}' esta ${interview.status === "completed" ? "realizada" : "cancelada"}: nao se marca de novo por aqui. Mude a situacao com 'upsert_interview' se for o caso.`,
        "invalid_arguments",
      );
    }
    const scheduledAt = toDate(args.scheduledAt, "scheduledAt")!;
    const state = resolveInterviewState(interview, { status: "scheduled", scheduledAt });
    if (!state.ok) throw new McpToolError(state.message, "invalid_arguments");

    const facts = {
      status: state.status,
      scheduledAt: state.scheduledAt,
      durationMin: args.durationMin ?? interview.durationMin,
    };
    await db.interview.update({
      where: { id: interview.id },
      data: { ...facts, lastMcpTool: ctx.tool, lastApiKeyId: ctx.apiKeyId },
    });
    const outcome = await finishWrite({
      entityType: "Interview",
      entityId: interview.id,
      created: false,
      before: interview as unknown as Record<string, unknown>,
      after: facts,
      sync: {},
      ctx,
    });
    const moved = interview.scheduledAt?.getTime() !== scheduledAt.getTime();
    if (moved) {
      const stage = stageLabel(interview.kind, interview.round);
      await recordHistory(
        interview.applicationId,
        ctx,
        interview.scheduledAt ? "interview_rescheduled" : "interview_scheduled",
        interview.scheduledAt ? "Entrevista remarcada" : "Entrevista marcada",
        interview.scheduledAt
          ? `${stage}: de ${formatDateTime(interview.scheduledAt)} para ${formatDateTime(scheduledAt)}.`
          : `${stage}, em ${formatDateTime(scheduledAt)}.`,
      );
    }

    const calendar = await syncInterviewCalendar(interview.id, { timeoutMs: 5_000, retries: 1 });
    return jsonResult({
      entrevista: {
        ...outcome,
        sourceKey,
        status: state.status,
        scheduledAt: iso(state.scheduledAt),
        durationMin: facts.durationMin,
      },
      compromisso: calendarView(calendar),
      contexto: { auditId: ctx.auditId },
    });
  },
});

export const unscheduleInterview = defineMcpTool({
  name: "unschedule_interview",
  title: "Unschedule an interview",
  description:
    "Removes the date of a scheduled interview, by its NATURAL KEY 'sourceKey': it goes back to planned, with its notes kept, and is NEVER deleted. " +
    "Its entry leaves the 'Entrevistas' calendar (Google keeps it in the trash), without telling anyone. " +
    "It is also the tool that sends the removal that 'upsert_interview' left pending ('falta: remover'): on an interview that is already planned, or cancelled, only the entry leaves, and the interview stays as it is (a cancelled one keeps its date). " +
    "If Google fails, the interview stays unscheduled and the answer carries what is pending; calling again tries again. " +
    "A completed interview cannot be unscheduled.",
  scopes: ["calendar:write"],
  inputSchema: { sourceKey: sourceKeyField },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  async handler(args, ctx) {
    requireDb();
    const { sourceKey, interview } = await requireInterview(args.sourceKey);
    if (interview.status === "completed") {
      throw new McpToolError(
        `A entrevista '${sourceKey}' ja foi realizada: a data dela e historia e nao se desmarca.`,
        "invalid_arguments",
      );
    }
    // A cancelled interview keeps its date, which says when it would have
    // been: only its compromisso leaves "Entrevistas" (a removal the vault
    // sync left pending, for one cancelled through `upsert_interview`).
    const state =
      interview.status === "cancelled"
        ? ({ ok: true, status: interview.status, scheduledAt: interview.scheduledAt } as const)
        : resolveInterviewState(interview, { scheduledAt: null });
    if (!state.ok) throw new McpToolError(state.message, "invalid_arguments");
    const facts = { status: state.status, scheduledAt: state.scheduledAt };

    let outcome = { id: interview.id, criado: false, alterado: false, camposAlterados: [] as string[] };
    if (interview.scheduledAt?.getTime() !== state.scheduledAt?.getTime() || interview.status !== state.status) {
      await db.interview.update({
        where: { id: interview.id },
        data: { ...facts, lastMcpTool: ctx.tool, lastApiKeyId: ctx.apiKeyId },
      });
      outcome = await finishWrite({
        entityType: "Interview",
        entityId: interview.id,
        created: false,
        before: interview as unknown as Record<string, unknown>,
        after: facts,
        sync: {},
        ctx,
      });
      await recordHistory(
        interview.applicationId,
        ctx,
        "interview_unscheduled",
        "Entrevista desmarcada",
        `${stageLabel(interview.kind, interview.round)}, que estava marcada para ${formatDateTime(interview.scheduledAt)}.`,
      );
    }

    const calendar = await syncInterviewCalendar(interview.id, { timeoutMs: 5_000, retries: 1 });
    return jsonResult({
      entrevista: { ...outcome, sourceKey, status: state.status, scheduledAt: iso(state.scheduledAt) },
      compromisso: calendarView(calendar),
      contexto: { auditId: ctx.auditId },
    });
  },
});
