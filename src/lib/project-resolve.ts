import type { Locale } from "@/i18n/config";
import { decodeStringList } from "@/lib/json-list";

/**
 * The fallback of a project's text, per field (ADR 0003): the requested
 * language, then the other, in each source in turn. Pure and without the
 * dictionaries, so the preview of the backoffice runs it in the browser with
 * the seed of one project, and shows what the site will show.
 * `@/lib/project-text` adds the seed of the repository.
 */

/** A value and the language it is written in, which may not be the page's. */
export type Localized<T> = { value: T; lang: Locale };

/** Text of one project in one language; `null`/`[]` is "not written". */
export type ProjectText = {
  tagline: string | null;
  description: string | null;
  role: string | null;
  features: string[];
};

/** Success case: what was wrong, what was done, what came out of it. */
export type CaseText = { problem: string | null; work: string | null; result: string | null };

export type ByLocale<T> = Record<Locale, T>;

export type ResolvedText = {
  tagline: Localized<string> | null;
  description: Localized<string> | null;
  role: Localized<string> | null;
  features: Localized<string[]> | null;
};

export type ResolvedCase = {
  position: number;
  problem: Localized<string> | null;
  work: Localized<string> | null;
  result: Localized<string> | null;
};

const OTHER: ByLocale<Locale> = { en: "pt-BR", "pt-BR": "en" };

const written = (value: string | null | undefined): string | null => {
  const text = value?.trim();
  return text ? text : null;
};

const listed = (items: string[]): string[] | null => {
  const kept = items.filter((item) => item.trim() !== "");
  return kept.length > 0 ? kept : null;
};

/** First source that has something to say: requested language, then the other. */
function pick<S, T>(lang: Locale, sources: ByLocale<S>[], read: (source: S) => T | null): Localized<T> | null {
  for (const source of sources) {
    for (const candidate of [lang, OTHER[lang]]) {
      const value = read(source[candidate]);
      if (value !== null) return { value, lang: candidate };
    }
  }
  return null;
}

/** The text of a project from its sources, the first being the database's. */
export function resolveTextFrom(lang: Locale, sources: ByLocale<ProjectText>[]): ResolvedText {
  return {
    tagline: pick(lang, sources, (text) => written(text.tagline)),
    description: pick(lang, sources, (text) => written(text.description)),
    role: pick(lang, sources, (text) => written(text.role)),
    features: pick(lang, sources, (text) => listed(text.features)),
  };
}

/** The success case from its sources; null when the project is not one. */
export function resolveCaseFrom(
  lang: Locale,
  position: number | null,
  sources: ByLocale<CaseText>[],
): ResolvedCase | null {
  if (position === null) return null;
  return {
    position,
    problem: pick(lang, sources, (text) => written(text.problem)),
    work: pick(lang, sources, (text) => written(text.work)),
    result: pick(lang, sources, (text) => written(text.result)),
  };
}

export function resolveCaption(lang: Locale, captions: ByLocale<string | null>): Localized<string> | null {
  return pick(lang, [captions], written);
}

/**
 * `lang` attribute for a piece of text: only when it is not written in the
 * language of the page, so a screen reader switches voice and nothing else
 * changes in the markup.
 */
export function langAttr(text: Localized<unknown> | null, page: string): Locale | undefined {
  return text && text.lang !== page ? text.lang : undefined;
}

/* ── the columns ───────────────────────────────────────────────── */

/** The text columns of `Project`; the unsuffixed ones are the English text. */
export type TextColumns = {
  tagline: string | null;
  taglinePt: string | null;
  description: string | null;
  descriptionPt: string | null;
  role: string | null;
  rolePt: string | null;
  featuresJson: string;
  featuresPtJson: string;
};

export type CaseColumns = {
  caseProblemEn: string | null;
  caseProblemPt: string | null;
  caseWorkEn: string | null;
  caseWorkPt: string | null;
  caseResultEn: string | null;
  caseResultPt: string | null;
};

export function storedText(row: TextColumns): ByLocale<ProjectText> {
  return {
    en: {
      tagline: row.tagline,
      description: row.description,
      role: row.role,
      features: decodeStringList(row.featuresJson),
    },
    "pt-BR": {
      tagline: row.taglinePt,
      description: row.descriptionPt,
      role: row.rolePt,
      features: decodeStringList(row.featuresPtJson),
    },
  };
}

export function storedCaseText(row: CaseColumns): ByLocale<CaseText> {
  return {
    en: { problem: row.caseProblemEn, work: row.caseWorkEn, result: row.caseResultEn },
    "pt-BR": { problem: row.caseProblemPt, work: row.caseWorkPt, result: row.caseResultPt },
  };
}
