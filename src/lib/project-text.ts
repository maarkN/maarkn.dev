import type { Locale } from "@/i18n/config";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { encodeStringList } from "@/lib/json-list";
import {
  resolveCaseFrom,
  resolveTextFrom,
  type ByLocale,
  type CaseColumns,
  type TextColumns,
  type CaseText,
  type ProjectText,
  type ResolvedCase,
  type ResolvedText,
} from "@/lib/project-resolve";
import { successCaseSlugs } from "@/lib/projects";

// The pure part of the fallback lives apart, without the dictionaries.
export {
  langAttr,
  resolveCaption,
  storedCaseText,
  storedText,
  type CaseColumns,
  type TextColumns,
  type ByLocale,
  type CaseText,
  type Localized,
  type ProjectText,
  type ResolvedCase,
  type ResolvedText,
} from "@/lib/project-resolve";

/**
 * Where a project's text comes from, and in which language it ends up.
 *
 * Pure on purpose (no Prisma, no `server-only`): the site reads through
 * `projects-repo`, the scripts that fill the database import it under `tsx`,
 * and both must agree on what the seed says.
 *
 * The order is the one of ADR 0003: the requested language in the database,
 * the other language in the database, then the seed in the repository. It is
 * resolved per field, so a project with half of its text translated never
 * shows an empty field.
 */

/** How many success cases the home shows. The database enforces it too. */
export const MAX_SUCCESS_CASES = 3;

/* ── the seed ──────────────────────────────────────────────────── */

const dictionaries: ByLocale<typeof en.projects> = { en: en.projects, "pt-BR": ptBR.projects };

const EMPTY_TEXT: ProjectText = { tagline: null, description: null, role: null, features: [] };
const EMPTY_CASE: CaseText = { problem: null, work: null, result: null };

type Detail = { description: string; role: string; features: string[] };
type Captions = Record<string, Record<string, string> | undefined>;

function perLocale<T>(read: (lang: Locale) => T): ByLocale<T> {
  return { en: read("en"), "pt-BR": read("pt-BR") };
}

/** The dictionaries' text for a slug, in both languages. */
export function seedText(slug: string): ByLocale<ProjectText> {
  return perLocale((lang) => {
    const { taglines, details } = dictionaries[lang];
    const tagline = (taglines as Record<string, string | undefined>)[slug];
    const detail = (details as Record<string, Detail | undefined>)[slug];
    return {
      tagline: tagline ?? EMPTY_TEXT.tagline,
      description: detail?.description ?? EMPTY_TEXT.description,
      role: detail?.role ?? EMPTY_TEXT.role,
      features: detail?.features ?? EMPTY_TEXT.features,
    };
  });
}

/** The dictionaries' success case for a slug, in both languages. */
export function seedCaseText(slug: string): ByLocale<CaseText> {
  return perLocale((lang) => {
    const cases = dictionaries[lang].cases as Record<string, CaseText | undefined>;
    return cases[slug] ?? EMPTY_CASE;
  });
}

/** Position among the seeded success cases, from 1; null when it is not one. */
export function seedCasePosition(slug: string): number | null {
  const index = successCaseSlugs.indexOf(slug);
  return index === -1 ? null : index + 1;
}

/** Captions of a seeded gallery image, looked up by its `captionKey`. */
export function seedCaption(slug: string, key: string | undefined): ByLocale<string | null> {
  return perLocale((lang) => {
    const captions = (dictionaries[lang].gallery as Captions)[slug];
    return (key ? captions?.[key] : undefined) ?? null;
  });
}

/* ── the columns ───────────────────────────────────────────────── */

export function textColumns(text: ByLocale<ProjectText>): TextColumns {
  return {
    tagline: text.en.tagline,
    taglinePt: text["pt-BR"].tagline,
    description: text.en.description,
    descriptionPt: text["pt-BR"].description,
    role: text.en.role,
    rolePt: text["pt-BR"].role,
    featuresJson: encodeStringList(text.en.features),
    featuresPtJson: encodeStringList(text["pt-BR"].features),
  };
}

export function caseColumns(text: ByLocale<CaseText>): CaseColumns {
  return {
    caseProblemEn: text.en.problem,
    caseProblemPt: text["pt-BR"].problem,
    caseWorkEn: text.en.work,
    caseWorkPt: text["pt-BR"].work,
    caseResultEn: text.en.result,
    caseResultPt: text["pt-BR"].result,
  };
}

/* ── the fallback ──────────────────────────────────────────────── */

export function resolveText(lang: Locale, slug: string, stored: ByLocale<ProjectText> | null): ResolvedText {
  return resolveTextFrom(lang, stored ? [stored, seedText(slug)] : [seedText(slug)]);
}

export function resolveCase(
  lang: Locale,
  slug: string,
  position: number | null,
  stored: ByLocale<CaseText> | null,
): ResolvedCase | null {
  return resolveCaseFrom(lang, position, stored ? [stored, seedCaseText(slug)] : [seedCaseText(slug)]);
}
