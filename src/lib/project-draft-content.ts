import { createHash } from "node:crypto";
import { z } from "zod";
import { decodeStringList, encodeStringList } from "@/lib/json-list";
import {
  accentFromRule,
  accentToRule,
  categoryRule,
  descriptionRule,
  featuresRule,
  linkRule,
  missingCaseText,
  missingCaseTextMessage,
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
import type { ProjectCategory, ProjectStatus, SourceVisibility } from "@/lib/projects";

/**
 * What a draft of a project is, and how it compares with the project on the
 * site (ADR 0005). Pure on purpose (no Prisma, no `server-only`), so every rule
 * here has a unit test that runs without a database.
 *
 * A draft keeps the complete proposed value of each field a proposal touched,
 * and nothing about the others. The comparison and the revision are computed
 * when the draft is read, against the project as it is at that moment, so they
 * are never against an old state of it: a field edited in the backoffice after
 * the proposal, and not touched by it, is not reverted by publishing.
 *
 * The content is the project's columns, not what the page resolves from them:
 * an empty column is "no text" here, even when the page falls back to the other
 * language or to the seed (ADR 0003). Publishing writes columns.
 */

/** The languages of a project's text, in the order the comparison lists them. */
export const DRAFT_LANGS = ["pt-BR", "en"] as const;
export type DraftLang = (typeof DRAFT_LANGS)[number];

/** Fields without language, in the order the comparison lists them. */
export const SHARED_FIELDS = [
  "name",
  "year",
  "category",
  "status",
  "featured",
  "monogram",
  "accentFrom",
  "accentTo",
  "stack",
  "repoUrl",
  "demoUrl",
  "caseUrl",
  "sourceVisibility",
] as const;
export type SharedField = (typeof SHARED_FIELDS)[number];

/** Fields written once per language. */
export const TEXT_FIELDS = [
  "tagline",
  "description",
  "role",
  "features",
  "caseProblem",
  "caseWork",
  "caseResult",
] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export type SharedValues = {
  name: string;
  year: string;
  category: ProjectCategory;
  status: ProjectStatus;
  featured: boolean;
  monogram: string;
  accentFrom: string;
  accentTo: string;
  stack: string[];
  repoUrl: string | null;
  demoUrl: string | null;
  caseUrl: string | null;
  sourceVisibility: SourceVisibility;
};

export type TextValues = {
  tagline: string | null;
  description: string | null;
  role: string | null;
  features: string[];
  caseProblem: string | null;
  caseWork: string | null;
  caseResult: string | null;
};

/** Everything of a project that a draft can change. */
export type ProjectContent = SharedValues & { text: Record<DraftLang, TextValues> };

/** What a draft proposes: complete values, only for the fields it touches. */
export type DraftContent = Partial<SharedValues> & {
  text?: Partial<Record<DraftLang, Partial<TextValues>>>;
};

/* ── names ─────────────────────────────────────────────────────── */

const LANG_SUFFIX: Record<DraftLang, "Pt" | "En"> = { "pt-BR": "Pt", en: "En" };

/** The name of a text field in a proposal and in errors: `taglinePt`, `caseWorkEn`. */
export function textFieldName(field: TextField, lang: DraftLang): string {
  return `${field}${LANG_SUFFIX[lang]}`;
}

/** Every field name a proposal accepts. */
export const PROPOSAL_FIELDS: readonly string[] = [
  ...SHARED_FIELDS,
  ...TEXT_FIELDS.flatMap((field) => DRAFT_LANGS.map((lang) => textFieldName(field, lang))),
];

/* ── the columns ───────────────────────────────────────────────── */

/** The columns of `Project` that hold its content. Unsuffixed text is English. */
export type ContentColumns = {
  name: string;
  year: string;
  category: string;
  status: string;
  featured: boolean;
  monogram: string;
  accentFrom: string;
  accentTo: string;
  stackJson: string;
  repoUrl: string | null;
  demoUrl: string | null;
  caseUrl: string | null;
  sourceVisibility: string;
  tagline: string | null;
  taglinePt: string | null;
  description: string | null;
  descriptionPt: string | null;
  role: string | null;
  rolePt: string | null;
  featuresJson: string;
  featuresPtJson: string;
  caseProblemEn: string | null;
  caseProblemPt: string | null;
  caseWorkEn: string | null;
  caseWorkPt: string | null;
  caseResultEn: string | null;
  caseResultPt: string | null;
};

export const CONTENT_COLUMNS: readonly (keyof ContentColumns)[] = [
  "name",
  "year",
  "category",
  "status",
  "featured",
  "monogram",
  "accentFrom",
  "accentTo",
  "stackJson",
  "repoUrl",
  "demoUrl",
  "caseUrl",
  "sourceVisibility",
  "tagline",
  "taglinePt",
  "description",
  "descriptionPt",
  "role",
  "rolePt",
  "featuresJson",
  "featuresPtJson",
  "caseProblemEn",
  "caseProblemPt",
  "caseWorkEn",
  "caseWorkPt",
  "caseResultEn",
  "caseResultPt",
];

type TextColumn = Exclude<keyof ContentColumns, SharedField | "stackJson">;

const TEXT_COLUMN: Record<TextField, Record<DraftLang, TextColumn>> = {
  tagline: { en: "tagline", "pt-BR": "taglinePt" },
  description: { en: "description", "pt-BR": "descriptionPt" },
  role: { en: "role", "pt-BR": "rolePt" },
  features: { en: "featuresJson", "pt-BR": "featuresPtJson" },
  caseProblem: { en: "caseProblemEn", "pt-BR": "caseProblemPt" },
  caseWork: { en: "caseWorkEn", "pt-BR": "caseWorkPt" },
  caseResult: { en: "caseResultEn", "pt-BR": "caseResultPt" },
};

export function contentFromColumns(row: ContentColumns): ProjectContent {
  const text = (lang: DraftLang): TextValues => ({
    tagline: nullable(row[TEXT_COLUMN.tagline[lang]] as string | null),
    description: nullable(row[TEXT_COLUMN.description[lang]] as string | null),
    role: nullable(row[TEXT_COLUMN.role[lang]] as string | null),
    features: list(decodeStringList(row[TEXT_COLUMN.features[lang]] as string)),
    caseProblem: nullable(row[TEXT_COLUMN.caseProblem[lang]] as string | null),
    caseWork: nullable(row[TEXT_COLUMN.caseWork[lang]] as string | null),
    caseResult: nullable(row[TEXT_COLUMN.caseResult[lang]] as string | null),
  });
  return {
    name: row.name,
    year: row.year,
    category: row.category as ProjectCategory,
    status: row.status as ProjectStatus,
    featured: row.featured,
    monogram: row.monogram,
    accentFrom: row.accentFrom,
    accentTo: row.accentTo,
    stack: list(decodeStringList(row.stackJson)),
    repoUrl: nullable(row.repoUrl),
    demoUrl: nullable(row.demoUrl),
    caseUrl: nullable(row.caseUrl),
    sourceVisibility: row.sourceVisibility as SourceVisibility,
    text: { "pt-BR": text("pt-BR"), en: text("en") },
  };
}

export function columnsFromContent(content: ProjectContent): ContentColumns {
  const columns: Partial<ContentColumns> = {
    name: content.name,
    year: content.year,
    category: content.category,
    status: content.status,
    featured: content.featured,
    monogram: content.monogram,
    accentFrom: content.accentFrom,
    accentTo: content.accentTo,
    stackJson: encodeStringList(content.stack),
    repoUrl: content.repoUrl,
    demoUrl: content.demoUrl,
    caseUrl: content.caseUrl,
    sourceVisibility: content.sourceVisibility,
  };
  const out = columns as Record<string, unknown>;
  for (const lang of DRAFT_LANGS) {
    for (const field of TEXT_FIELDS) {
      const value = content.text[lang][field];
      out[TEXT_COLUMN[field][lang]] = field === "features" ? encodeStringList(value as string[]) : value;
    }
  }
  return columns as ContentColumns;
}

/** The columns whose value differs, as they are in `before` and in `after`. */
export function changedColumns(
  before: ContentColumns | null,
  after: ContentColumns,
): { before: Partial<ContentColumns> | null; after: Partial<ContentColumns> } {
  if (!before) return { before: null, after: { ...after } };
  const out = { before: {} as Record<string, unknown>, after: {} as Record<string, unknown> };
  for (const column of CONTENT_COLUMNS) {
    if (before[column] === after[column]) continue;
    out.before[column] = before[column];
    out.after[column] = after[column];
  }
  return out as { before: Partial<ContentColumns>; after: Partial<ContentColumns> };
}

/** The name of a column's field in a proposal and in errors: `stack`, `taglineEn`. */
export function columnKey(column: keyof ContentColumns): string {
  if (column === "stackJson") return "stack";
  for (const field of TEXT_FIELDS) {
    for (const lang of DRAFT_LANGS) {
      if (TEXT_COLUMN[field][lang] === column) return textFieldName(field, lang);
    }
  }
  return column;
}

/**
 * The fields a publication changed that were edited after it: they are
 * neither what it left nor what was there before it. Undoing the publication
 * puts them back as they were before, so it would lose that edit. For a
 * publication that created the project (`before` is null), every field that
 * is not what it left. Named as in a proposal, in the order of the columns.
 */
export function editedSincePublication(
  current: ContentColumns,
  before: Partial<ContentColumns> | null,
  after: Partial<ContentColumns>,
): string[] {
  return CONTENT_COLUMNS.filter(
    (column) =>
      column in after && current[column] !== after[column] && (!before || current[column] !== before[column]),
  ).map(columnKey);
}

/* ── normalizing ───────────────────────────────────────────────── */

function nullable(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

function list(items: readonly string[] | null | undefined): string[] {
  return (items ?? []).map((item) => item.trim()).filter(Boolean);
}

/* ── a proposal ────────────────────────────────────────────────── */

/** A field a proposal or a draft cannot carry, and why, in pt-BR. */
export type FieldIssue = { campo: string; mensagem: string };

type Rule = z.ZodType;

const SHARED_RULES: Record<SharedField, Rule> = {
  name: nameRule,
  year: yearRule,
  category: categoryRule,
  status: statusRule,
  featured: z.boolean({ message: "Informe verdadeiro ou falso." }),
  monogram: monogramRule,
  accentFrom: accentFromRule,
  accentTo: accentToRule,
  stack: stackRule,
  repoUrl: linkRule,
  demoUrl: linkRule,
  caseUrl: linkRule,
  sourceVisibility: sourceVisibilityRule,
};

const TEXT_RULES: Record<TextField, Rule> = {
  tagline: taglineRule,
  description: descriptionRule,
  role: paragraphRule,
  features: featuresRule,
  caseProblem: paragraphRule,
  caseWork: paragraphRule,
  caseResult: paragraphRule,
};

/** Fields that may be emptied: `null` (or an empty string or list) removes them. */
const NULLABLE_SHARED = new Set<SharedField>(["repoUrl", "demoUrl", "caseUrl"]);

function firstMessage(rule: Rule, value: unknown): string | null {
  const result = rule.safeParse(value);
  return result.success ? null : (result.error.issues[0]?.message ?? "Valor inválido.");
}

function normalizeShared(field: SharedField, value: unknown): unknown {
  if (field === "stack") return Array.isArray(value) ? list(value as string[]) : value;
  if (NULLABLE_SHARED.has(field)) return typeof value === "string" ? nullable(value) : value;
  if (field === "monogram" && typeof value === "string") return value.trim().toUpperCase();
  return typeof value === "string" ? value.trim() : value;
}

/**
 * A proposal, as the MCP receives it (one key per field: `name`, `taglinePt`,
 * `featuresEn`), turned into draft content, with every value checked by the
 * rules of the backoffice form. A key that is absent is not touched; `null`
 * empties a field that may be empty.
 */
export function proposalToDraft(input: Readonly<Record<string, unknown>>): {
  draft: DraftContent;
  issues: FieldIssue[];
} {
  const draft: DraftContent = {};
  const issues: FieldIssue[] = [];
  const shared = draft as Record<string, unknown>;

  for (const field of SHARED_FIELDS) {
    if (!(field in input) || input[field] === undefined) continue;
    const value = normalizeShared(field, input[field]);
    if (value === null && NULLABLE_SHARED.has(field)) {
      shared[field] = null;
      continue;
    }
    const message = value === null ? "Este campo não pode ficar vazio." : firstMessage(SHARED_RULES[field], value);
    if (message) issues.push({ campo: field, mensagem: message });
    else shared[field] = value;
  }

  for (const lang of DRAFT_LANGS) {
    for (const field of TEXT_FIELDS) {
      const name = textFieldName(field, lang);
      if (!(name in input) || input[name] === undefined) continue;
      const raw = input[name];
      let value: unknown;
      if (field === "features") {
        value = raw === null ? [] : Array.isArray(raw) ? list(raw as string[]) : raw;
      } else {
        value = raw === null ? null : typeof raw === "string" ? nullable(raw) : raw;
      }
      const message = value === null ? null : firstMessage(TEXT_RULES[field], value);
      if (message) {
        issues.push({ campo: name, mensagem: message });
        continue;
      }
      draft.text ??= {};
      draft.text[lang] = { ...draft.text[lang], [field]: value };
    }
  }

  return { draft, issues };
}

/** Draft content back to the shape of a proposal: `{ taglinePt, stack, ... }`. */
export function draftToProposal(draft: DraftContent): Record<string, unknown> {
  const { text, ...shared } = draft;
  const out: Record<string, unknown> = { ...shared };
  for (const lang of DRAFT_LANGS) {
    for (const [field, value] of Object.entries(text?.[lang] ?? {})) {
      out[textFieldName(field as TextField, lang)] = value;
    }
  }
  return out;
}

/** A later proposal wins field by field, language by language. */
export function mergeDrafts(base: DraftContent, next: DraftContent): DraftContent {
  const { text: baseText, ...baseShared } = base;
  const { text: nextText, ...nextShared } = next;
  const merged: DraftContent = { ...baseShared, ...nextShared };
  if (baseText || nextText) {
    merged.text = {};
    for (const lang of DRAFT_LANGS) {
      const values = { ...baseText?.[lang], ...nextText?.[lang] };
      if (Object.keys(values).length > 0) merged.text[lang] = values;
    }
  }
  return merged;
}

/** Reads draft content back from the JSON column, keeping only what it knows. */
export function parseDraftContent(raw: unknown): DraftContent {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const draft: DraftContent = {};
  for (const field of SHARED_FIELDS) {
    if (field in source) (draft as Record<string, unknown>)[field] = source[field];
  }
  const text = source.text as Record<string, Record<string, unknown> | undefined> | undefined;
  for (const lang of DRAFT_LANGS) {
    const values = text?.[lang];
    if (!values || typeof values !== "object") continue;
    for (const field of TEXT_FIELDS) {
      if (!(field in values)) continue;
      draft.text ??= {};
      draft.text[lang] = { ...draft.text[lang], [field]: values[field] };
    }
  }
  return draft;
}

/* ── the proposed project ──────────────────────────────────────── */

const EMPTY_TEXT: TextValues = {
  tagline: null,
  description: null,
  role: null,
  features: [],
  caseProblem: null,
  caseWork: null,
  caseResult: null,
};

/** What a new project has before a proposal says otherwise, as in the form. */
const NEW_PROJECT: ProjectContent = {
  name: "",
  year: "",
  category: "web",
  status: "live",
  featured: false,
  monogram: "",
  accentFrom: "",
  accentTo: "",
  stack: [],
  repoUrl: null,
  demoUrl: null,
  caseUrl: null,
  sourceVisibility: "public",
  text: { "pt-BR": EMPTY_TEXT, en: EMPTY_TEXT },
};

/** Fields a new project cannot go without. */
const REQUIRED_FOR_NEW: readonly SharedField[] = [
  "name",
  "year",
  "category",
  "monogram",
  "accentFrom",
  "accentTo",
  "stack",
];

/** The project as it would be on the site once the draft is published. */
export function applyDraft(live: ProjectContent | null, draft: DraftContent): ProjectContent {
  const base = live ?? NEW_PROJECT;
  const { text, ...shared } = draft;
  const next: ProjectContent = {
    ...base,
    ...shared,
    text: {
      "pt-BR": { ...base.text["pt-BR"], ...text?.["pt-BR"] },
      en: { ...base.text.en, ...text?.en },
    },
  };
  // The form's rule: a private project never keeps a repository link. Only
  // when the draft touches either of them, so a draft that does not is not
  // shown as removing a link it never mentioned.
  if (next.sourceVisibility === "private" && ("sourceVisibility" in draft || "repoUrl" in draft)) {
    next.repoUrl = null;
  }
  return next;
}

/**
 * Everything a draft cannot be saved or published with: a value the form
 * would refuse, a new project's required fields and slug, and the six texts of
 * a success case.
 */
export function draftIssues(args: {
  slug: string;
  live: ProjectContent | null;
  draft: DraftContent;
  /** Position of the project among the success cases, or null. */
  casePosition: number | null;
}): FieldIssue[] {
  const issues: FieldIssue[] = [...proposalToDraft(draftToProposal(args.draft)).issues];
  if (!args.live) {
    const slug = firstMessage(slugRule, args.slug);
    if (slug) issues.push({ campo: "slug", mensagem: slug });
    for (const field of REQUIRED_FOR_NEW) {
      if (!(field in args.draft)) {
        issues.push({ campo: field, mensagem: "Obrigatório em um projeto novo." });
      }
    }
  }
  if (args.casePosition !== null) {
    const proposed = applyDraft(args.live, args.draft);
    const caseText: Partial<Record<CaseField, string | null>> = {};
    for (const lang of DRAFT_LANGS) {
      for (const field of ["caseProblem", "caseWork", "caseResult"] as const) {
        caseText[textFieldName(field, lang) as CaseField] = proposed.text[lang][field];
      }
    }
    const missing = missingCaseText(caseText);
    if (missing.length > 0) {
      const message = missingCaseTextMessage(missing);
      for (const field of missing) issues.push({ campo: field, mensagem: message });
    }
  }
  return issues;
}

/* ── the comparison ────────────────────────────────────────────── */

export type ChangeKind = "novo" | "alterado" | "removido" | "igual";

type Value = string | boolean | string[] | null;

export type ComparisonEntry = {
  /** The field: `tagline`, `stack`. */
  campo: SharedField | TextField;
  /** The language of a text field; null for the others. */
  idioma: DraftLang | null;
  /** The name of the field in a proposal: `taglineEn`, `stack`. */
  chave: string;
  situacao: ChangeKind;
  /** On the site now; null when the project does not exist yet. */
  noAr: Value;
  proposto: Value;
};

export type Comparison = {
  entradas: ComparisonEntry[];
  /** False when publishing would change nothing. */
  temDiferenca: boolean;
  /** The `chave` of every entry that is not `igual`. */
  alterados: string[];
};

const isEmpty = (value: Value): boolean =>
  value === null || value === "" || (Array.isArray(value) && value.length === 0);

const same = (a: Value, b: Value): boolean => JSON.stringify(a) === JSON.stringify(b);

function kind(live: Value, proposed: Value, exists: boolean): ChangeKind {
  if (same(live, proposed)) return "igual";
  if (typeof proposed === "boolean") return exists ? "alterado" : proposed ? "novo" : "igual";
  if (isEmpty(live)) return isEmpty(proposed) ? "igual" : "novo";
  return isEmpty(proposed) ? "removido" : "alterado";
}

/**
 * The draft side by side with the project on the site, field by field and
 * language by language. Every field is listed, the unchanged ones as `igual`,
 * so a change in one language shows the other one too.
 */
export function compareDraft(live: ProjectContent | null, draft: DraftContent): Comparison {
  const proposed = applyDraft(live, draft);
  const entradas: ComparisonEntry[] = [];
  const add = (campo: SharedField | TextField, idioma: DraftLang | null, chave: string, a: Value, b: Value) => {
    entradas.push({ campo, idioma, chave, situacao: kind(a, b, live !== null), noAr: a, proposto: b });
  };

  for (const field of SHARED_FIELDS) {
    add(field, null, field, live ? live[field] : null, proposed[field]);
  }
  for (const field of TEXT_FIELDS) {
    for (const lang of DRAFT_LANGS) {
      add(field, lang, textFieldName(field, lang), live ? live.text[lang][field] : null, proposed.text[lang][field]);
    }
  }
  const alterados = entradas.filter((entry) => entry.situacao !== "igual").map((entry) => entry.chave);
  return { entradas, temDiferenca: alterados.length > 0, alterados };
}

/* ── the revision ──────────────────────────────────────────────── */

/** JSON with sorted keys and no `undefined`: the same content, the same bytes. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`).join(",")}}`;
}

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Half of a revision: 128 bits of a sha256. */
const HALF = 32;

/**
 * The hash of what a draft proposes: its slug and its content. Kept with the
 * draft (`contentHash`), it tells a proposal that changes nothing.
 */
export function draftHash(slug: string, draft: DraftContent): string {
  return sha256(canonicalJson({ v: 1, kind: "draft", slug, content: draft }));
}

/** The project's half of the revision: what it has on the site, or that it does not exist. */
export function liveHash(slug: string, live: ProjectContent | null): string {
  return sha256(canonicalJson({ v: 1, kind: "live", slug, content: live }));
}

/**
 * The revision of a draft: the hash of the draft and of what it proposes, and
 * the hash of the project on the site, side by side (design of agent-01). A
 * version number would not notice an edit made in the backoffice between
 * showing and publishing; this does, and tells which side moved.
 *
 * The draft's id is in its half because content alone comes back. Undoing a
 * publication puts back the very columns the revision was computed on, and the
 * same proposal makes the same content; a published draft is closed for good,
 * so the proposal made again is another draft, and the revision shown for the
 * first one does not publish it.
 */
export function revisionOf(draftId: string, draftContentHash: string, projectHash: string): string {
  const draftHalf = sha256(canonicalJson({ v: 1, kind: "revision", draft: draftId, content: draftContentHash }));
  return `${draftHalf.slice(0, HALF)}.${projectHash.slice(0, HALF)}`;
}

const REVISION_RE = /^([0-9a-f]{32})\.([0-9a-f]{32})$/;

/** A revision as it was shown; the case of the letters does not matter. */
export function isRevision(value: string): boolean {
  return REVISION_RE.test(value.trim().toLowerCase());
}

/** What moved between the revision that was shown and the current one. */
export function revisionConflict(
  shown: string,
  current: string,
): { draftChanged: boolean; projectChanged: boolean } | null {
  const a = REVISION_RE.exec(shown.trim().toLowerCase());
  const b = REVISION_RE.exec(current);
  if (!a || !b) return { draftChanged: true, projectChanged: true };
  const draftChanged = a[1] !== b[1];
  const projectChanged = a[2] !== b[2];
  return draftChanged || projectChanged ? { draftChanged, projectChanged } : null;
}
