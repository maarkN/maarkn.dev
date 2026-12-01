import { z } from "zod";
import { httpUrlSchema } from "@/lib/http-url";
import { MAX_SUCCESS_CASES } from "@/lib/project-text";

/**
 * The rules a project's content follows, wherever it is written from: the
 * backoffice form (`_actions/admin-projects.ts`) and the draft an agent
 * proposes (`lib/project-draft-content.ts`). One set, so a draft cannot carry
 * what the form would refuse.
 *
 * Pure on purpose (no Prisma, no `server-only`): a `"use server"` module may
 * only export async functions, and these are imported by tests directly.
 * Messages are pt-BR, because they reach the backoffice and the agent as is.
 */

export const PROJECT_CATEGORIES = ["web", "mobile", "ai", "backend", "client"] as const;
export const PROJECT_STATUSES = ["live", "internal", "nda", "archived"] as const;
export const SOURCE_VISIBILITIES = ["public", "private"] as const;

export const slugRule = z
  .string()
  .min(2, "Mínimo de 2 caracteres.")
  .max(80, "Máximo de 80 caracteres.")
  .regex(/^[a-z0-9-]+$/, "Use apenas letras minúsculas, números e hífens.");

export const nameRule = z
  .string()
  .min(2, "Informe o nome do projeto.")
  .max(120, "Máximo de 120 caracteres.");

export const yearRule = z.string().min(2, "Informe o ano.").max(40, "Máximo de 40 caracteres.");

export const categoryRule = z.enum(PROJECT_CATEGORIES, {
  message: "Selecione uma categoria válida.",
});

export const statusRule = z.enum(PROJECT_STATUSES, { message: "Selecione um status válido." });

export const monogramRule = z
  .string()
  .min(1, "Informe o monograma.")
  .max(4, "No máximo 4 caracteres.");

export const accentFromRule = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use um hexadecimal como #4f6ef7.");

export const accentToRule = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use um hexadecimal como #22d3ee.");

export const stackRule = z
  .array(z.string().min(1).max(40))
  .min(1, "Informe ao menos um item da stack.")
  .max(20, "No máximo 20 itens.");

/**
 * `z.string().url()` accepted `javascript:`, `data:text/html,…` and
 * `vbscript:`, and these links become `href` on the PUBLIC site
 * (`/[lang]/projects/[slug]`). `httpUrlSchema` is the same lock as the MCP's
 * `urlSchema`; the render keeps its own (`httpHref` in `@/lib/projects-repo`).
 */
export const linkRule = httpUrlSchema;

export const sourceVisibilityRule = z.enum(SOURCE_VISIBILITIES, {
  message: "Selecione a visibilidade do código-fonte.",
});

export const taglineRule = z.string().max(280, "Máximo de 280 caracteres.");
export const descriptionRule = z.string().max(8000, "Máximo de 8000 caracteres.");
/** Role and the three parts of a success case. */
export const paragraphRule = z.string().max(2000, "Máximo de 2000 caracteres.");
export const featuresRule = z
  .array(z.string().min(1).max(280, "Máximo de 280 caracteres por item."))
  .max(20, "No máximo 20 itens.");

export const casePositionRule = z
  .number({ message: "Selecione uma posição válida." })
  .int("Selecione uma posição válida.")
  .min(1, "Selecione uma posição válida.")
  .max(MAX_SUCCESS_CASES, "Selecione uma posição válida.")
  .nullable();

/** The six texts a success case needs, with the name the backoffice shows. */
export const CASE_FIELDS = {
  caseProblemPt: "problema (PT)",
  caseProblemEn: "problema (EN)",
  caseWorkPt: "trabalho (PT)",
  caseWorkEn: "trabalho (EN)",
  caseResultPt: "resultado (PT)",
  caseResultEn: "resultado (EN)",
} as const;

export type CaseField = keyof typeof CASE_FIELDS;

/** The case texts that are missing, in the order the backoffice lists them. */
export function missingCaseText(
  data: Partial<Record<CaseField, string | null | undefined>>,
): CaseField[] {
  return (Object.keys(CASE_FIELDS) as CaseField[]).filter((field) => !data[field]?.trim());
}

/** The message for a success case without all of its text. */
export function missingCaseTextMessage(missing: readonly CaseField[]): string {
  return `Para ser caso de sucesso, falta: ${missing.map((field) => CASE_FIELDS[field]).join(", ")}.`;
}
