"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { getAdminLabels } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import {
  ProjectDraftError,
  discardProjectDraft,
  publishProjectDraft,
  undoLastPublication,
} from "@/lib/project-drafts";
import { safeDbError } from "@/lib/safe-error";
import type { ActionResult } from "./action-result";

/**
 * The backoffice side of the drafts (ADR 0005): publishing the revision Marco
 * saw on the review screen, discarding a draft, and undoing the last
 * publication. The rules and the locks are `@/lib/project-drafts`; here the
 * refusals become sentences of the screen (A4). A refusal because the draft or
 * the project moved since the comparison was drawn says so, and the screen
 * draws the comparison again.
 */

/** A2 — every action starts here. `redirect` throws, so it stays out of try/catch. */
async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  return session;
}

const actor = (email: string | null | undefined) => ({ label: `admin:${email ?? "admin"}` });

type Labels = Awaited<ReturnType<typeof getAdminLabels>>;

/** A refusal of the library, in the words of the screen. */
function refusal(err: ProjectDraftError, labels: Labels): { ok: false; message: string } {
  const words = labels.drafts;
  switch (err.code) {
    case "draft_changed":
    case "project_changed":
      return { ok: false, message: words.conflict[err.code] };
    case "no_draft":
    case "nothing_to_publish":
      return { ok: false, message: words.refused[err.code] };
    case "invalid":
      return { ok: false, message: fill(words.refused.invalid, { detail: err.issues[0]?.mensagem ?? err.message }) };
    default:
      return { ok: false, message: err.message };
  }
}

/**
 * Publishes the open draft of `slug`, only if `revision` is the one the screen
 * showed: a draft or a project changed since is refused, and nothing goes live.
 */
export async function publishDraft(
  slug: string,
  revision: string,
): Promise<ActionResult<{ publicationId: string; projectId: string; path: string }>> {
  const session = await requireAdmin();
  const labels = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };
  try {
    const outcome = await publishProjectDraft(
      { slug: String(slug), revision: String(revision) },
      actor(session.user?.email),
    );
    const path = `/projects/${outcome.slug}`;
    return {
      ok: true,
      data: { publicationId: outcome.publicationId, projectId: outcome.projectId, path },
      message: fill(labels.drafts.published, { path }),
    };
  } catch (err) {
    if (err instanceof ProjectDraftError) return refusal(err, labels);
    console.error("[admin] publish project draft failed", safeDbError(err));
    return { ok: false, message: labels.drafts.failed };
  }
}

/** Discards the open draft of `slug`: it leaves the review and stays in the history. */
export async function discardDraft(slug: string, revision: string): Promise<ActionResult> {
  const session = await requireAdmin();
  const labels = await getAdminLabels();
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };
  try {
    await discardProjectDraft({ slug: String(slug), revision: String(revision) }, actor(session.user?.email));
    return { ok: true, message: labels.drafts.discard.done };
  } catch (err) {
    if (err instanceof ProjectDraftError) return refusal(err, labels);
    console.error("[admin] discard project draft failed", safeDbError(err));
    return { ok: false, message: labels.drafts.discardFailed };
  }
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
  const labels = await getAdminLabels();
  const words = labels.drafts.undo;
  if (!dbConfigured) return { ok: false, message: labels.common.noDatabase };

  try {
    // Arguments of a Server Action come from the client: keep only names.
    const confirmed = Array.isArray(overwrite)
      ? overwrite.filter((key): key is string => typeof key === "string").slice(0, 64)
      : [];
    const outcome = await undoLastPublication(
      projectId,
      typeof publicationId === "string" ? publicationId : "",
      actor(session.user?.email),
      { overwrite: confirmed },
    );
    return {
      ok: true,
      data: { slug: outcome.slug, removed: outcome.removed },
      message: outcome.removed ? words.removed : words.done,
    };
  } catch (err) {
    // The library's refusals name fields and what was gained, in Portuguese:
    // they are said as they are, as data.
    if (err instanceof ProjectDraftError) return { ok: false, message: err.message };
    console.error("[admin] undo project publication failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}
