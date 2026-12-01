"use server";

/**
 * Anexar o documento enviado pelo dossiê (ADR 0002). As regras do arquivo são
 * as de `@/lib/sent-documents` e do banco, as mesmas da tool
 * `attach_sent_document`: só PDF, até 3 MB, idempotente pelo hash, até 10 por
 * candidatura, nunca alterado nem apagado. Aqui se lê o formulário e se diz o
 * motivo de uma recusa no idioma da tela (A4).
 *
 * O arquivo viaja no corpo da Server Action, por isso o teto de
 * `experimental.serverActions.bodySizeLimit` (`next.config.ts`) fica acima do
 * do documento; a tela recusa antes de enviar o que passa do limite.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SentDocumentKind } from "@prisma/client";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminFormat, getAdminLabels } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import { safeDbError } from "@/lib/safe-error";
import {
  SENT_DOCUMENT_KINDS,
  SENT_DOCUMENT_LIMIT_LABEL,
  SENT_DOCUMENT_MAX_PER_APPLICATION,
} from "@/lib/sent-documents";
import { attachSentDocument } from "@/lib/sent-documents-store";
import type { ActionResult } from "@/app/_actions/action-result";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2 — fora de try/catch
}

/** `"2026-11-30"` → meia-noite UTC: a data do envio é de calendário (A5). */
function calendarDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function attachSentDocumentFromDossier(
  applicationId: string,
  formData: FormData,
): Promise<ActionResult<{ id: string; created: boolean }>> {
  await requireAdmin(); // A2
  const [{ dossier, common }, { formatNumber }] = await Promise.all([getAdminLabels(), getAdminFormat()]);
  const words = dossier.documents;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  const file = formData.get("file");
  const kind = formData.get("kind");
  const sentAt = calendarDate(typeof formData.get("sentAt") === "string" ? String(formData.get("sentAt")).trim() : "");
  const errors: Record<string, string> = {};
  if (!(file instanceof File) || file.size === 0) errors.file = file instanceof File ? words.errors.empty : words.errors.file;
  if (typeof kind !== "string" || !(SENT_DOCUMENT_KINDS as readonly string[]).includes(kind)) errors.kind = words.errors.kind;
  if (!sentAt) errors.sentAt = words.errors.sentAt;
  if (Object.keys(errors).length > 0 || !(file instanceof File) || !sentAt) {
    return { ok: false, message: common.checkFields, fieldErrors: errors };
  }

  try {
    const app = await db.application.findUnique({ where: { id: applicationId }, select: { id: true } });
    if (!app) return { ok: false, message: dossier.notFound };
    const result = await attachSentDocument({
      applicationId,
      kind: kind as SentDocumentKind,
      fileName: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      sentAt,
      stamp: { lastMcpTool: "admin:attachSentDocument" },
    });
    if (!result.ok) {
      const reason = result.reason;
      const message =
        reason === "too_large"
          ? fill(words.errors.too_large, {
              size: `${formatNumber(Math.round((file.size / (1024 * 1024)) * 10) / 10)} MB`,
              limit: SENT_DOCUMENT_LIMIT_LABEL,
            })
          : reason === "cap"
            ? fill(words.errors.cap, { max: SENT_DOCUMENT_MAX_PER_APPLICATION })
            : words.errors[reason];
      return reason === "cap" ? { ok: false, message } : { ok: false, message, fieldErrors: { file: message } };
    }
    revalidatePath(`/admin/applications/${applicationId}`);
    revalidatePath("/admin/applications");
    return {
      ok: true,
      data: { id: result.document.id, created: result.created },
      message: fill(result.created ? words.attached : words.already, { name: result.document.fileName }),
    };
  } catch (err) {
    console.error("[admin] attach sent document failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}
