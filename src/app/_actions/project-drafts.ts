"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { ProjectDraftError, undoLastPublication } from "@/lib/project-drafts";
import { safeDbError } from "@/lib/safe-error";
import type { ActionResult } from "./action-result";

/**
 * The backoffice side of the drafts (ADR 0005): undoing the last publication
 * of a project. The project's edit page offers it (`UndoPublication`) when
 * `undoablePublication` (`@/lib/project-drafts`) says there is one, and offers
 * nothing when there is not; the review screen of `rebrand-11-admin-screens`
 * takes it over.
 */

/** A2 — every action starts here. `redirect` throws, so it stays out of try/catch. */
async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  return session;
}

/**
 * `publicationId` is the publication the screen showed
 * (`PublicationSummary.id`): when another came after it, nothing is undone.
 * `overwrite` names the fields the screen said would lose an edit made after
 * the publication (`PublicationSummary.editedAfter`); one edited since the
 * screen was drawn is refused instead of lost.
 */
export async function undoProjectPublication(
  projectId: string,
  publicationId: string,
  overwrite: readonly string[] = [],
): Promise<ActionResult<{ slug: string; removed: boolean }>> {
  const session = await requireAdmin();
  if (!dbConfigured) {
    return { ok: false, message: "Banco indisponível. Configure DATABASE_URL." };
  }

  try {
    // Arguments of a Server Action come from the client: keep only names.
    const confirmed = Array.isArray(overwrite)
      ? overwrite.filter((key): key is string => typeof key === "string").slice(0, 64)
      : [];
    const outcome = await undoLastPublication(
      projectId,
      typeof publicationId === "string" ? publicationId : "",
      { label: `admin:${session.user?.email ?? "admin"}` },
      { overwrite: confirmed },
    );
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
