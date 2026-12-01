"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { safeDbError } from "@/lib/safe-error";
import { getAdminLabels } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import { encodeStringList } from "@/lib/json-list";
import { revalidateProjectPages } from "@/lib/project-revalidation";
import {
  accentFromRule,
  accentToRule,
  casePositionRule,
  categoryRule,
  descriptionRule,
  featuresRule,
  linkRule,
  missingCaseText,
  monogramRule,
  nameRule,
  paragraphRule,
  slugRule,
  sourceVisibilityRule,
  stackRule,
  statusRule,
  taglineRule,
  yearRule,
  type CaseField,
} from "@/lib/project-rules";
import { MAX_SUCCESS_CASES } from "@/lib/project-text";
import type { ActionResult } from "./action-result";

/**
 * Project CRUD for `/admin/projects`.
 *
 * `stackJson`/`featuresJson` stay String-JSON (encoded through
 * `@/lib/json-list`) — migrating those columns to native `String[]` is F1 work,
 * not a presentation refactor. `year` is a String column on purpose too.
 *
 * What is saved here is what the public site shows, in each language (ADR 0003).
 * The field rules live in `@/lib/project-rules`, shared with the drafts that
 * agents propose: a draft cannot carry what this form would refuse.
 */

/** Espelho da sentinela do `<Select>` de caso: o Radix proíbe `value=""`. */
const NO_CASE = "none";

/** The form leaves a text field blank to mean "no text". */
const blank = <T extends z.ZodType>(rule: T) => rule.optional().or(z.literal(""));

const projectSchema = z.object({
  slug: slugRule,
  name: nameRule,
  year: yearRule,
  category: categoryRule,
  status: statusRule,
  featured: z.boolean(),
  monogram: monogramRule,
  accentFrom: accentFromRule,
  accentTo: accentToRule,
  stack: stackRule,
  repoUrl: blank(linkRule),
  demoUrl: blank(linkRule),
  caseUrl: blank(linkRule),
  // Sem sufixo é o texto em inglês, como nas colunas.
  tagline: blank(taglineRule),
  taglinePt: blank(taglineRule),
  description: blank(descriptionRule),
  descriptionPt: blank(descriptionRule),
  role: blank(paragraphRule),
  rolePt: blank(paragraphRule),
  features: featuresRule,
  featuresPt: featuresRule,
  caseProblemPt: blank(paragraphRule),
  caseProblemEn: blank(paragraphRule),
  caseWorkPt: blank(paragraphRule),
  caseWorkEn: blank(paragraphRule),
  caseResultPt: blank(paragraphRule),
  caseResultEn: blank(paragraphRule),
  /** Posição entre os casos de sucesso; `null` quando não é caso. */
  casePosition: casePositionRule,
  sourceVisibility: sourceVisibilityRule,
  coverImage: z.string().max(400).optional().or(z.literal("")),
});

/** A2 — every action starts here. `redirect` throws, so it stays out of try/catch. */
async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  return session;
}

function trim(v: FormDataEntryValue | null) {
  return typeof v === "string" ? v.trim() : "";
}

/** Short labels: "one per line" or comma-separated. */
function parseList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Sentences: one per line only, because a sentence has commas of its own. */
function parseLines(value: string): string[] {
  return value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** `""` and the select's sentinel mean "not a case"; the rest is for zod. */
function parsePosition(value: string): number | null {
  return value === "" || value === NO_CASE ? null : Number(value);
}

function parseForm(formData: FormData) {
  const featured = trim(formData.get("featured"));
  return {
    slug: trim(formData.get("slug")).toLowerCase(),
    name: trim(formData.get("name")),
    year: trim(formData.get("year")),
    category: trim(formData.get("category")),
    status: trim(formData.get("status")) || "live",
    featured: featured === "on" || featured === "true",
    monogram: trim(formData.get("monogram")).toUpperCase(),
    accentFrom: trim(formData.get("accentFrom")),
    accentTo: trim(formData.get("accentTo")),
    stack: parseList(trim(formData.get("stack"))),
    repoUrl: trim(formData.get("repoUrl")),
    demoUrl: trim(formData.get("demoUrl")),
    caseUrl: trim(formData.get("caseUrl")),
    tagline: trim(formData.get("tagline")),
    description: trim(formData.get("description")),
    role: trim(formData.get("role")),
    features: parseLines(trim(formData.get("features"))),
    taglinePt: trim(formData.get("taglinePt")),
    descriptionPt: trim(formData.get("descriptionPt")),
    rolePt: trim(formData.get("rolePt")),
    featuresPt: parseLines(trim(formData.get("featuresPt"))),
    caseProblemPt: trim(formData.get("caseProblemPt")),
    caseProblemEn: trim(formData.get("caseProblemEn")),
    caseWorkPt: trim(formData.get("caseWorkPt")),
    caseWorkEn: trim(formData.get("caseWorkEn")),
    caseResultPt: trim(formData.get("caseResultPt")),
    caseResultEn: trim(formData.get("caseResultEn")),
    casePosition: parsePosition(trim(formData.get("casePosition"))),
    sourceVisibility: trim(formData.get("sourceVisibility")) || "public",
    coverImage: trim(formData.get("coverImage")),
  };
}

function emptyToNull(v: string) {
  return v.length > 0 ? v : null;
}

function isUniqueViolation(err: unknown, field: string): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; meta?: { target?: string[] } };
  return e.code === "P2002" && (e.meta?.target?.includes(field) ?? false);
}

/* ── words ───────────────────────────────────────────────────────────────── */

type EditorWords = Awaited<ReturnType<typeof getAdminLabels>>["projectEditor"];
type ErrorKey = keyof EditorWords["errors"];

/** The sentence of the dictionary for a refused field (A9), never zod's. */
const ERROR_OF: Record<string, ErrorKey> = {
  slug: "slug",
  name: "name",
  year: "year",
  category: "category",
  status: "status",
  monogram: "monogram",
  accentFrom: "accentFrom",
  accentTo: "accentTo",
  stack: "stack",
  repoUrl: "repoUrl",
  demoUrl: "demoUrl",
  caseUrl: "caseUrl",
  sourceVisibility: "sourceVisibility",
  tagline: "tagline",
  taglinePt: "tagline",
  description: "description",
  descriptionPt: "description",
  role: "role",
  rolePt: "role",
  features: "features",
  featuresPt: "features",
  caseProblemPt: "case",
  caseProblemEn: "case",
  caseWorkPt: "case",
  caseWorkEn: "case",
  caseResultPt: "case",
  caseResultEn: "case",
  casePosition: "casePosition",
  coverImage: "coverImage",
};

/* ── casos de sucesso ────────────────────────────────────────────────────── */

type Refusal = { message: string; fieldErrors: Record<string, string> };

/** The names of the case texts, as the editor labels them: "problema (PT)". */
function caseFieldNames(missing: readonly CaseField[], words: EditorWords): string {
  const part: Record<string, string> = {
    caseProblem: words.fields.caseProblem,
    caseWork: words.fields.caseWork,
    caseResult: words.fields.caseResult,
  };
  return missing
    .map((field) => `${part[field.slice(0, -2)].toLowerCase()} (${field.endsWith("Pt") ? "PT" : "EN"})`)
    .join(", ");
}

/** Um caso conta problema, trabalho e resultado nos dois idiomas. */
function refuseCaseWithoutText(data: Partial<Record<CaseField, string>>, words: EditorWords): Refusal | null {
  const missing = missingCaseText(data);
  if (missing.length === 0) return null;
  const message = fill(words.errors.caseText, { fields: caseFieldNames(missing, words) });
  return {
    message,
    fieldErrors: {
      casePosition: message,
      ...Object.fromEntries(missing.map((field) => [field, words.errors.caseMissing])),
    },
  };
}

/** No máximo três casos, e uma posição é de um só. */
async function refuseTakenCase(id: string | null, position: number, words: EditorWords): Promise<Refusal | null> {
  const others = await db.project.findMany({
    where: { casePosition: { not: null }, ...(id ? { id: { not: id } } : {}) },
    select: { name: true, casePosition: true },
    orderBy: { casePosition: "asc" },
  });
  if (others.length >= MAX_SUCCESS_CASES) {
    const message = fill(words.errors.caseFull, { names: others.map((p) => p.name).join(", ") });
    return { message, fieldErrors: { casePosition: message } };
  }
  const owner = others.find((p) => p.casePosition === position);
  if (!owner) return null;
  const message = fill(words.errors.caseTaken, { n: position, name: owner.name });
  return { message, fieldErrors: { casePosition: message } };
}

/**
 * Create (id === null) or update (id set). Returns `ActionResult` instead of
 * redirecting: an action that redirects never returns, so the client could not
 * show a notice. Navigation is the caller's job. The editor is a translated
 * screen: every sentence comes from `getAdminLabels()` (A4).
 */
export async function saveProject(
  id: string | null,
  formData: FormData,
): Promise<ActionResult<{ id: string; slug: string }>> {
  await requireAdmin();
  const { projectEditor: words, common } = await getAdminLabels();
  if (!dbConfigured) {
    return { ok: false, message: common.noDatabase };
  }

  const parsed = projectSchema.safeParse(parseForm(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !fieldErrors[key]) fieldErrors[key] = words.errors[ERROR_OF[key] ?? "invalid"];
    }
    return { ok: false, message: common.checkFields, fieldErrors };
  }

  const data = parsed.data;
  const row = {
    slug: data.slug,
    name: data.name,
    year: data.year,
    category: data.category,
    status: data.status,
    featured: data.featured,
    monogram: data.monogram,
    accentFrom: data.accentFrom,
    accentTo: data.accentTo,
    stackJson: encodeStringList(data.stack),
    // A private project never keeps a repo link, even if one was typed before
    // the visibility flipped.
    repoUrl:
      data.sourceVisibility === "private" ? null : emptyToNull(data.repoUrl ?? ""),
    demoUrl: emptyToNull(data.demoUrl ?? ""),
    caseUrl: emptyToNull(data.caseUrl ?? ""),
    tagline: emptyToNull(data.tagline ?? ""),
    description: emptyToNull(data.description ?? ""),
    role: emptyToNull(data.role ?? ""),
    featuresJson: encodeStringList(data.features),
    taglinePt: emptyToNull(data.taglinePt ?? ""),
    descriptionPt: emptyToNull(data.descriptionPt ?? ""),
    rolePt: emptyToNull(data.rolePt ?? ""),
    featuresPtJson: encodeStringList(data.featuresPt),
    caseProblemPt: emptyToNull(data.caseProblemPt ?? ""),
    caseProblemEn: emptyToNull(data.caseProblemEn ?? ""),
    caseWorkPt: emptyToNull(data.caseWorkPt ?? ""),
    caseWorkEn: emptyToNull(data.caseWorkEn ?? ""),
    caseResultPt: emptyToNull(data.caseResultPt ?? ""),
    caseResultEn: emptyToNull(data.caseResultEn ?? ""),
    casePosition: data.casePosition,
    sourceVisibility: data.sourceVisibility,
    coverImage: emptyToNull(data.coverImage ?? ""),
  };

  try {
    if (data.casePosition !== null) {
      const refusal =
        refuseCaseWithoutText(data, words) ?? (await refuseTakenCase(id, data.casePosition, words));
      if (refusal) return { ok: false, ...refusal };
    }

    const saved = id
      ? await db.project.update({ where: { id }, data: row })
      : await db.project.create({ data: row });

    revalidateProjectPages([saved.slug]);
    return {
      ok: true,
      data: { id: saved.id, slug: saved.slug },
      message: fill(id ? words.saved : words.created, { name: saved.name }),
    };
  } catch (err) {
    if (isUniqueViolation(err, "slug")) {
      return { ok: false, message: common.checkFields, fieldErrors: { slug: words.errors.slugTaken } };
    }
    // Duas gravações ao mesmo tempo passam pela leitura acima; o banco não deixa.
    if (isUniqueViolation(err, "casePosition")) {
      return { ok: false, message: words.errors.caseRace, fieldErrors: { casePosition: words.errors.caseRace } };
    }
    console.error("[admin] save project failed", safeDbError(err));
    return { ok: false, message: words.failed };
  }
}

export async function deleteProject(id: string): Promise<ActionResult> {
  await requireAdmin();
  // The list of projects is translated: its notices speak its language (A4).
  const { projects, common } = await getAdminLabels();
  if (!dbConfigured) {
    return { ok: false, message: common.noDatabase };
  }

  try {
    const row = await db.project.delete({ where: { id }, select: { name: true, slug: true } });
    revalidateProjectPages([row.slug]);
    return { ok: true, message: fill(projects.delete.done, { name: row.name }) };
  } catch (err) {
    console.error("[admin] delete project failed", safeDbError(err));
    return { ok: false, message: projects.delete.failed };
  }
}
