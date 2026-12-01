"use server";

/**
 * Ações do DOSSIÊ de uma candidatura — as decisões que se toma com o
 * registro aberto na frente, sem sair da página:
 *
 *   1. `moveApplicationStage`       — mover o funil (e deixar rastro disso);
 *   2. `logApplicationEvent`        — registrar o que aconteceu;
 *   3. `updateApplicationKeyFields` — corrigir os campos de decisão;
 *   4. `setChecklistItemDone`       — marcar item do pacote;
 *   5. `saveCompanyText` / `saveProjectContext` / `saveClosureReason` — os
 *      textos e o motivo de encerramento;
 *   6. as entrevistas e o documento enviado, em `./interview-actions.ts` e
 *      `./document-actions.ts`.
 *
 * ── Por que este arquivo existe, se já há `src/app/_actions/applications.ts` ─
 * Aquele arquivo é o CRUD do formulário de página inteira: valida o cadastro
 * completo (empresa, `folderName`, URL da vaga), usa `AppActionState` +
 * `useActionState` e **redireciona** no sucesso. Uma tela de detalhe precisa do
 * oposto: escrita pontual, sem navegação, com aviso — ou seja, o contrato
 * `ActionResult` do §2 do `AGENTS.md`.
 *
 * Divisão de responsabilidade, para não haver dois donos do mesmo campo:
 * - CHAVES E VÍNCULOS (`folderName`, empresa, `Job.sourceUrl`) → só pelo
 *   formulário completo em `/admin/applications/[id]/edit`. São chave natural
 *   de dedupe do MCP.
 * - ESTÁGIO → só por `moveApplicationStage`, que grava o `ApplicationEvent`
 *   correspondente na mesma transação.
 * - O RESTO (mercado, prioridade, origem, patrocínio, datas, notas, textos) → aqui.
 *
 * O dossiê é uma tela traduzida: toda `message` vem de `getAdminLabels()`, no
 * idioma de quem chama (A4). A frase que o Google ou uma regra compartilhada
 * com o MCP devolve chega em português, como dado.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ClosureReason } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminLabels, getAdminSettings } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import {
  CLOSURE_REASONS,
  SPONSORSHIP_SIGNALS,
  closureReasonOnStageChange,
  closureReasonRemovedNote,
  isFunnelStage,
} from "@/lib/applications";
import { syncInterviewCalendar } from "@/lib/google-calendar/interview-sync";
import { safeDbError } from "@/lib/safe-error";
import { zonedDateTime } from "@/lib/wall-time";
import type { ActionResult } from "@/app/_actions/action-result";

/**
 * Sentinelas do `<Select>` (o Radix proíbe `value=""`). NÃO são exportadas: um
 * módulo `"use server"` só pode exportar função async.
 */
const INHERIT = "inherit";
const NONE = "none";

/** O maior texto que o dossiê grava: o mesmo teto das notas. */
const MAX_TEXT = 20_000;

/** Marca de autoria das escritas feitas pela UI (`admin:<ação>`). */
const TOOL = {
  stage: "admin:moveApplicationStage",
  event: "admin:logApplicationEvent",
  fields: "admin:updateApplicationKeyFields",
  checklist: "admin:setChecklistItemDone",
  text: "admin:saveDossierText",
  closure: "admin:saveClosureReason",
} as const;

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2 — fora de try/catch
}

/** Revalida a página do dossiê + tudo que mostra a candidatura em lista. */
function revalidateApplication(id: string) {
  revalidatePath(`/admin/applications/${id}`);
  revalidatePath("/admin/applications");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
}

function trim(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

function emptyToNull(value: string | undefined | null): string | null {
  return value && value.length > 0 ? value : null;
}

/** Os campos recusados, cada um com a frase do dicionário: nunca a do zod (A9). */
function fieldErrorsOf(error: z.ZodError, words: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !out[key]) out[key] = words[key] ?? words.invalid;
  }
  return out;
}

/* ── 1. mover o estágio ───────────────────────────────────────────────────── */

/**
 * Move o funil e grava o `ApplicationEvent` de transição na MESMA transação:
 * sem ela, uma falha entre o `update` e o `create` deixaria a candidatura num
 * estágio que o histórico não explica. O evento sai com `sourceKey` nulo: ele
 * não veio de um arquivo do vault.
 */
export async function moveApplicationStage(id: string, stage: string): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, vocab, common } = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  if (!isFunnelStage(stage)) return { ok: false, message: dossier.stage.invalid };

  try {
    const current = await db.application.findUnique({
      where: { id },
      select: { stage: true, closureReason: true },
    });
    if (!current) return { ok: false, message: dossier.notFound };
    if (current.stage === stage) {
      return { ok: false, message: fill(dossier.stage.same, { stage: vocab.stage[stage] }) };
    }

    // Sair de recusada/retirada apaga o motivo de encerramento, no mesmo update.
    const closure = closureReasonOnStageChange(stage, current.closureReason);
    await db.$transaction([
      db.application.update({
        where: { id },
        data: { stage, ...closure.patch, lastMcpTool: TOOL.stage, lastSeenAt: new Date() },
      }),
      db.applicationEvent.create({
        data: {
          applicationId: id,
          type: "stage_change",
          fromStage: current.stage,
          toStage: stage,
          bodyMd: closureReasonRemovedNote(closure.removed),
          lastMcpTool: TOOL.stage,
        },
      }),
    ]);
  } catch (err) {
    console.error("[admin] move application stage failed", safeDbError(err));
    return { ok: false, message: dossier.stage.failed };
  }

  revalidateApplication(id);
  return { ok: true, message: fill(dossier.stage.moved, { stage: vocab.stage[stage] }) };
}

/* ── 2. registrar um evento ───────────────────────────────────────────────── */

const eventSchema = z.object({
  type: z.string().min(1).max(60),
  direction: z.enum(["inbound", "outbound"]).optional().or(z.literal("")),
  channel: z.string().max(40).optional().or(z.literal("")),
  subject: z.string().max(300).optional().or(z.literal("")),
  bodyMd: z.string().max(MAX_TEXT).optional().or(z.literal("")),
  contactId: z.string().max(64).optional().or(z.literal("")),
  occurredAt: z.string().max(40).optional().or(z.literal("")),
});

/**
 * `occurredAt` chega como o valor cru de um `datetime-local` ("2026-08-16T14:30")
 * e é lido aqui, no fuso configurado do backoffice (A5): o do navegador pode ser
 * outro, e o do contêiner é UTC. Vazio = agora.
 */
export async function logApplicationEvent(id: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const [{ dossier, common }, { timeZone }] = await Promise.all([getAdminLabels(), getAdminSettings()]);
  const words = dossier.event;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  const parsed = eventSchema.safeParse({
    type: trim(formData.get("type")),
    direction: trim(formData.get("direction")),
    channel: trim(formData.get("channel")),
    subject: trim(formData.get("subject")),
    bodyMd: trim(formData.get("bodyMd")),
    contactId: trim(formData.get("contactId")),
    occurredAt: trim(formData.get("occurredAt")),
  });
  if (!parsed.success) {
    return { ok: false, message: common.checkFields, fieldErrors: fieldErrorsOf(parsed.error, words.errors) };
  }
  const data = parsed.data;

  const occurredAt = data.occurredAt ? zonedDateTime(data.occurredAt, timeZone) : new Date();
  if (!occurredAt) {
    return { ok: false, message: common.checkFields, fieldErrors: { occurredAt: words.errors.occurredAt } };
  }

  try {
    // O contato precisa ser DESTA candidatura: quem chama a action pode não ser
    // a tela, e um payload forjado penduraria um recrutador alheio no histórico.
    if (data.contactId) {
      const contact = await db.contact.findFirst({
        where: { id: data.contactId, applicationId: id },
        select: { id: true },
      });
      if (!contact) {
        return { ok: false, message: common.checkFields, fieldErrors: { contactId: words.errors.contactId } };
      }
    }

    await db.applicationEvent.create({
      data: {
        applicationId: id,
        occurredAt,
        type: data.type,
        direction: data.direction ? data.direction : null,
        channel: emptyToNull(data.channel),
        subject: emptyToNull(data.subject),
        bodyMd: emptyToNull(data.bodyMd),
        contactId: emptyToNull(data.contactId),
        lastMcpTool: TOOL.event,
      },
    });
  } catch (err) {
    console.error("[admin] log application event failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }

  revalidateApplication(id);
  return { ok: true, message: words.done };
}

/* ── 3. editar os campos-chave ────────────────────────────────────────────── */

const fieldsSchema = z.object({
  roleTitle: z.string().max(160).optional().or(z.literal("")),
  market: z.string().max(60).optional().or(z.literal("")),
  // Texto livre no banco: o MCP pode ter gravado uma origem fora da lista
  // curada de `APPLICATION_SOURCES`, e um `z.enum` aqui apagaria esse valor.
  source: z.string().max(40).optional().or(z.literal("")),
  sponsorship: z.enum(SPONSORSHIP_SIGNALS).optional().or(z.literal("")),
  priority: z.coerce.number().int().min(1).max(99).optional(),
  fit: z.string().max(60).optional().or(z.literal("")),
  targetSalary: z.string().max(200).optional().or(z.literal("")),
  followUp: z.string().max(200).optional().or(z.literal("")),
  appliedAt: z.string().max(40).optional().or(z.literal("")),
  outcomeReason: z.string().max(300).optional().or(z.literal("")),
  notesMd: z.string().max(MAX_TEXT).optional().or(z.literal("")),
});

/** `"2026-08-04"` → meia-noite **UTC**, inverso exato de `toDateInputValue` (A5). */
function toCalendarDate(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Escrita pontual dos campos de DECISÃO. Campo em branco vira `null`: este
 * diálogo é a única superfície que edita esses campos.
 */
export async function updateApplicationKeyFields(id: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.fields;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  const priority = trim(formData.get("priority"));
  const sponsorship = trim(formData.get("sponsorship"));
  const source = trim(formData.get("source"));
  const parsed = fieldsSchema.safeParse({
    roleTitle: trim(formData.get("roleTitle")),
    market: trim(formData.get("market")),
    source: source === NONE ? "" : source,
    // A sentinela significa "seguir a vaga", que no banco é NULL.
    sponsorship: sponsorship === INHERIT ? "" : sponsorship,
    priority: priority === "" ? undefined : priority,
    fit: trim(formData.get("fit")),
    targetSalary: trim(formData.get("targetSalary")),
    followUp: trim(formData.get("followUp")),
    appliedAt: trim(formData.get("appliedAt")),
    outcomeReason: trim(formData.get("outcomeReason")),
    notesMd: trim(formData.get("notesMd")),
  });
  if (!parsed.success) {
    return { ok: false, message: common.checkFields, fieldErrors: fieldErrorsOf(parsed.error, words.errors) };
  }
  const data = parsed.data;
  if (data.appliedAt && toCalendarDate(data.appliedAt) === null) {
    return { ok: false, message: common.checkFields, fieldErrors: { appliedAt: words.errors.appliedAt } };
  }

  try {
    await db.application.update({
      where: { id },
      data: {
        roleTitle: emptyToNull(data.roleTitle),
        market: emptyToNull(data.market),
        source: emptyToNull(data.source),
        sponsorship: data.sponsorship ? data.sponsorship : null,
        priority: data.priority ?? null,
        fit: emptyToNull(data.fit),
        targetSalary: emptyToNull(data.targetSalary),
        followUp: emptyToNull(data.followUp),
        appliedAt: toCalendarDate(data.appliedAt),
        outcomeReason: emptyToNull(data.outcomeReason),
        notesMd: emptyToNull(data.notesMd),
        lastMcpTool: TOOL.fields,
        lastSeenAt: new Date(),
      },
    });
  } catch (err) {
    console.error("[admin] update application key fields failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }

  revalidateApplication(id);
  return { ok: true, message: words.done };
}

/* ── 4. checklist do pacote ───────────────────────────────────────────────── */

export async function setChecklistItemDone(itemId: string, done: boolean): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  let applicationId: string;
  try {
    const item = await db.checklistItem.update({
      where: { id: itemId },
      // `doneAt` acompanha `done`: desmarcar limpa a data.
      data: { done: done === true, doneAt: done === true ? new Date() : null, lastMcpTool: TOOL.checklist },
      select: { applicationId: true },
    });
    applicationId = item.applicationId;
  } catch (err) {
    console.error("[admin] set checklist item failed", safeDbError(err));
    return { ok: false, message: dossier.checklist.failed };
  }

  revalidateApplication(applicationId);
  return { ok: true, message: done ? dossier.checklist.completed : dossier.checklist.reopened };
}

/* ── 5. textos e motivo de encerramento ───────────────────────────────────── */

/** O texto de um `<Textarea>`: em branco apaga; acima do teto é recusado. */
function readText(formData: FormData): string | null | undefined {
  const raw = formData.get("text");
  const text = typeof raw === "string" ? raw.replace(/\r\n/g, "\n").trim() : "";
  if (text.length > MAX_TEXT) return undefined;
  return text.length > 0 ? text : null;
}

/**
 * O texto da EMPRESA (`Company.aboutMd`), a partir do dossiê de uma das
 * candidaturas dela. Vale para todas: o aviso de sucesso diz para quantas.
 */
export async function saveCompanyText(applicationId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.text;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  const text = readText(formData);
  if (text === undefined) return { ok: false, message: common.checkFields, fieldErrors: { text: words.tooLong } };

  let count: number;
  try {
    const app = await db.application.findUnique({ where: { id: applicationId }, select: { companyId: true } });
    if (!app) return { ok: false, message: dossier.notFound };
    if (!app.companyId) return { ok: false, message: words.noCompany };
    await db.company.update({ where: { id: app.companyId }, data: { aboutMd: text, lastMcpTool: TOOL.text } });
    count = await db.application.count({ where: { companyId: app.companyId } });
  } catch (err) {
    console.error("[admin] save company text failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }

  revalidatePath("/admin/applications", "layout");
  revalidatePath("/admin");
  return {
    ok: true,
    message: count > 1 ? fill(words.companySavedMany, { count }) : words.companySaved,
  };
}

/** O contexto do projeto (`Application.projectInfoMd`): só desta candidatura. */
export async function saveProjectContext(applicationId: string, formData: FormData): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.text;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  const text = readText(formData);
  if (text === undefined) return { ok: false, message: common.checkFields, fieldErrors: { text: words.tooLong } };

  try {
    const app = await db.application.findUnique({ where: { id: applicationId }, select: { id: true } });
    if (!app) return { ok: false, message: dossier.notFound };
    await db.application.update({
      where: { id: applicationId },
      data: { projectInfoMd: text, lastMcpTool: TOOL.text, lastSeenAt: new Date() },
    });
  } catch (err) {
    console.error("[admin] save project context failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }

  revalidateApplication(applicationId);
  return { ok: true, message: words.projectSaved };
}

const CLOSED = new Set(["rejected", "withdrawn"]);

/**
 * O motivo de encerramento. Só existe numa candidatura recusada ou retirada
 * (o banco tem o mesmo CHECK); `none` o apaga.
 */
export async function saveClosureReason(applicationId: string, reason: string): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.closure;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };
  const value = reason === NONE ? null : reason;
  if (value !== null && !(CLOSURE_REASONS as readonly string[]).includes(value)) {
    return { ok: false, message: words.invalid };
  }

  try {
    const app = await db.application.findUnique({ where: { id: applicationId }, select: { stage: true } });
    if (!app) return { ok: false, message: dossier.notFound };
    if (value !== null && !CLOSED.has(app.stage)) return { ok: false, message: words.onlyClosed };
    await db.application.update({
      where: { id: applicationId },
      data: { closureReason: value as ClosureReason | null, lastMcpTool: TOOL.closure, lastSeenAt: new Date() },
    });
  } catch (err) {
    console.error("[admin] save closure reason failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }

  revalidateApplication(applicationId);
  return { ok: true, message: words.saved };
}

/* ── 6. compromisso pendente no Google ───────────────────────────────────── */

/**
 * "Enviar de novo" de uma entrevista cujo compromisso não chegou ao Google.
 * A entrevista já está gravada: aqui só se repete o envio (ADR 0004).
 */
export async function retryInterviewCalendar(interviewId: string): Promise<ActionResult> {
  await requireAdmin(); // A2
  const { dossier, common } = await getAdminLabels();
  const words = dossier.interviews;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  let applicationId: string;
  let outcome: Awaited<ReturnType<typeof syncInterviewCalendar>>;
  try {
    const interview = await db.interview.findUnique({ where: { id: interviewId }, select: { applicationId: true } });
    if (!interview) return { ok: false, message: words.notFound };
    applicationId = interview.applicationId;
    outcome = await syncInterviewCalendar(interviewId);
  } catch (err) {
    console.error("[admin] retry interview calendar failed", safeDbError(err));
    return { ok: false, message: words.googleFailed };
  }

  revalidateApplication(applicationId);
  if (outcome.status === "pending") return { ok: false, message: outcome.message };
  if (outcome.status === "none") return { ok: true, message: outcome.message ?? words.googleNothing };
  return { ok: true, message: outcome.action === "deleted" ? words.googleRemoved : words.googleSynced };
}

