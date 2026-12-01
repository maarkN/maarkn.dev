"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminLabels } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import { revalidateProjectPages } from "@/lib/project-revalidation";
import { missingCaseText, type CaseField } from "@/lib/project-rules";
import { MAX_SUCCESS_CASES } from "@/lib/project-text";
import { safeDbError } from "@/lib/safe-error";
import type { ActionResult } from "./action-result";

/**
 * The success cases of the home, chosen and ordered from the list of projects
 * (spec admin-portfolio-editor, "Casos da home"). The rules are the editor's
 * and the database's: at most three, positions 1 to 3, one project each, and a
 * case needs problem, work and result in both languages. A fourth is refused
 * with the names of the three, so Marco knows which one to turn off.
 */

async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A2 — out of try/catch
}

const CASE_SELECT = {
  id: true,
  slug: true,
  name: true,
  casePosition: true,
  caseProblemPt: true,
  caseProblemEn: true,
  caseWorkPt: true,
  caseWorkEn: true,
  caseResultPt: true,
  caseResultEn: true,
} as const;

/** Turns a project into a success case, in the first free position, or out of them. */
export async function setSuccessCase(projectId: string, on: boolean): Promise<ActionResult> {
  await requireAdmin();
  const { projects, projectEditor, common } = await getAdminLabels();
  const words = projects.cases;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  try {
    const project = await db.project.findUnique({ where: { id: projectId }, select: CASE_SELECT });
    if (!project) return { ok: false, message: projectEditor.notFound };

    if (!on) {
      if (project.casePosition === null) return { ok: true, message: fill(words.removed, { name: project.name }) };
      await db.project.update({ where: { id: projectId }, data: { casePosition: null } });
      revalidateProjectPages([project.slug]);
      return { ok: true, message: fill(words.removed, { name: project.name }) };
    }

    if (project.casePosition !== null) {
      return { ok: true, message: fill(words.added, { name: project.name, n: project.casePosition }) };
    }
    const missing = missingCaseText(project as Partial<Record<CaseField, string | null>>);
    if (missing.length > 0) {
      const part: Record<string, string> = {
        caseProblem: projectEditor.fields.caseProblem,
        caseWork: projectEditor.fields.caseWork,
        caseResult: projectEditor.fields.caseResult,
      };
      const fields = missing
        .map((field) => `${part[field.slice(0, -2)].toLowerCase()} (${field.endsWith("Pt") ? "PT" : "EN"})`)
        .join(", ");
      return { ok: false, message: fill(words.missing, { name: project.name, fields }) };
    }
    const cases = await db.project.findMany({
      where: { casePosition: { not: null } },
      select: { name: true, casePosition: true },
      orderBy: { casePosition: "asc" },
    });
    if (cases.length >= MAX_SUCCESS_CASES) {
      return {
        ok: false,
        message: fill(words.full, { names: cases.map((row) => row.name).join(", "), name: project.name }),
      };
    }
    const taken = new Set(cases.map((row) => row.casePosition));
    const position = [1, 2, 3].find((n) => !taken.has(n))!;
    await db.project.update({ where: { id: projectId }, data: { casePosition: position } });
    revalidateProjectPages([project.slug]);
    return { ok: true, message: fill(words.added, { name: project.name, n: position }) };
  } catch (err) {
    console.error("[admin] set success case failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

/**
 * Moves a case one place up or down among the three. The positions are
 * unique, so the two swap in one transaction, through no position.
 */
export async function moveSuccessCase(projectId: string, direction: "up" | "down"): Promise<ActionResult> {
  await requireAdmin();
  const { projects, common } = await getAdminLabels();
  const words = projects.cases;
  if (!dbConfigured) return { ok: false, message: common.noDatabase };

  try {
    const cases = await db.project.findMany({
      where: { casePosition: { not: null } },
      select: { id: true, slug: true, casePosition: true },
      orderBy: { casePosition: "asc" },
    });
    const index = cases.findIndex((row) => row.id === projectId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= cases.length) return { ok: true, message: words.moved };
    const [a, b] = [cases[index], cases[target]];
    await db.$transaction([
      db.project.update({ where: { id: a.id }, data: { casePosition: null } }),
      db.project.update({ where: { id: b.id }, data: { casePosition: a.casePosition } }),
      db.project.update({ where: { id: a.id }, data: { casePosition: b.casePosition } }),
    ]);
    revalidateProjectPages([a.slug, b.slug]);
    return { ok: true, message: words.moved };
  } catch (err) {
    console.error("[admin] move success case failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}
