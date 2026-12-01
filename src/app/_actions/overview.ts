"use server";

/**
 * The one action of the overview (`/admin`): send again to Google what an
 * interview's appointment is missing, from "Precisa de você hoje". The
 * interview is already saved (ADR 0004); this only repeats the send, as the
 * dossier's [ tentar de novo ] does, with the words of the overview's language
 * (A4). Why Google refused stays in the list, as the library wrote it.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminLabels } from "@/lib/admin/request";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { syncInterviewCalendar } from "@/lib/google-calendar/interview-sync";
import { safeDbError } from "@/lib/safe-error";
import type { ActionResult } from "./action-result";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2, outside any try/catch
}

export async function retryCalendarPending(interviewId: string): Promise<ActionResult> {
  await requireAdmin();
  const labels = await getAdminLabels();
  const words = labels.overview.today;
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };
  if (typeof interviewId !== "string" || interviewId.length === 0 || interviewId.length > 64) {
    return { ok: false, message: words.gone };
  }

  let applicationId: string;
  let outcome: Awaited<ReturnType<typeof syncInterviewCalendar>>;
  try {
    const interview = await db.interview.findUnique({ where: { id: interviewId }, select: { applicationId: true } });
    if (!interview) return { ok: false, message: words.gone };
    applicationId = interview.applicationId;
    outcome = await syncInterviewCalendar(interviewId);
  } catch (err) {
    console.error("[admin] overview retry calendar failed", safeDbError(err));
    return { ok: false, message: words.retryFailed };
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/applications/${applicationId}`);
  if (outcome.status === "pending") return { ok: false, message: words.stillPending };
  if (outcome.status === "synced") {
    return { ok: true, message: outcome.action === "deleted" ? words.removed : words.retried };
  }
  return { ok: true, message: words.nothing };
}
