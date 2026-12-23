import type { Dictionary } from "@/i18n/config";
import { companyName } from "@/lib/n1/career";
import { formatPeriod } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import type { TimelineEntry } from "@/lib/timeline";

/** An experience as the career shows it, in the language of the page: in the list, in its window and on its page. */
export type ExperienceItem = {
  slug: string;
  href: string;
  company: string;
  role: string;
  period: string;
  current: boolean;
  summary: string;
  figure: { value: string; label: string } | null;
  tech: string[];
  detail: {
    tagline: string;
    context: string;
    responsibilities: string[];
    achievements: string[];
    outcome: string;
  } | null;
};

/** The headings of an experience's case. */
export type DetailLabels = {
  context: string;
  responsibilities: string;
  achievements: string;
  outcome: string;
  stack: string;
};

type Roles = Record<string, { role: string; summary: string } | undefined>;
type Details = Record<string, ExperienceItem["detail"] | undefined>;
type Figures = Record<string, { value: string; label: string } | undefined>;

/**
 * An experience, from `timeline` (the facts) and the dictionaries (the words:
 * `about.timeline`, `career.details`, and the figures of `site.n1.pages`).
 */
export function experienceItem(locale: string, dict: Dictionary, entry: TimelineEntry): ExperienceItem {
  const words = dict.site.n1.pages;
  const roles = dict.about.timeline as Roles;
  const details = dict.career.details as Details;
  const figures = words.career.figures as Figures;
  return {
    slug: entry.slug,
    href: `${pageHref(locale, "career")}/${entry.slug}`,
    // "Maarkn Dev Solutions · Consulting" is "Maarkn Dev Solutions": the role says the rest, in the page's language.
    company: companyName(entry.company),
    role: roles[entry.key]?.role ?? "",
    period: formatPeriod(entry.period, locale, words.now),
    current: entry.current ?? false,
    summary: roles[entry.key]?.summary ?? "",
    figure: figures[entry.key] ?? null,
    tech: entry.tech,
    detail: details[entry.slug] ?? null,
  };
}
