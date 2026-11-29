"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { ProjectDraftError, undoLastPublication } from "@/lib/project-drafts";
import { safeDbError } from "@/lib/safe-error";
import type { ActionResult } from "./action-result";

/**
 * The backoffice side of the drafts (ADR 0005): undoing the last publication
 * of a project. The screen that offers it is `rebrand-11-admin-screens`; it
 * asks `undoablePublication` (`@/lib/project-drafts`) whether there is one, and
 * offers nothing when there is not.
 */

/** A2 — every action starts here. `redirect` throws, so it stays out of try/catch. */
async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  return session;
}

export async function undoProjectPublication(
  projectId: string,
): Promise<ActionResult<{ slug: string; removed: boolean }>> {
  const session = await requireAdmin();
  if (!dbConfigured) {
    return { ok: false, message: "Banco indisponível. Configure DATABASE_URL." };
  }

  try {
    const outcome = await undoLastPublication(projectId, {
      label: `admin:${session.user?.email ?? "admin"}`,
    });
    return {
      ok: true,
      data: { slug: outcome.slug, removed: outcome.removed },
      message: outcome.removed
        ? "Publicação desfeita. O projeto saiu do site."
        : "Publicação desfeita. O site voltou ao conteúdo anterior.",
    };
  } catch (err) {
    if (err instanceof ProjectDraftError) return { ok: false, message: err.message };
    console.error("[admin] undo project publication failed", safeDbError(err));
    return { ok: false, message: "Não foi possível desfazer a publicação." };
  }
}
