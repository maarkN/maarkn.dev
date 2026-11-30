import type { Dictionary } from "@/i18n/config";
import type { ExperienceItem } from "@/components/site/home/experience-types";
import { formatPeriod } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import type { TimelineEntry } from "@/lib/timeline";

type Roles = Record<string, { role: string; summary: string } | undefined>;
type Details = Record<string, ExperienceItem["detail"] | undefined>;
type Figures = Record<string, { value: string; label: string } | undefined>;

/**
 * An experience as the site shows it, in the language of the page: on the
 * home, in the career, in its window and on its own page. The facts come from
 * `timeline`, the words from the dictionaries.
 */
export function experienceItem(locale: string, dict: Dictionary, entry: TimelineEntry): ExperienceItem {
  const roles = dict.about.timeline as Roles;
  const details = dict.career.details as Details;
  const figures = dict.site.home.experience.figures as Figures;
  return {
    slug: entry.slug,
    href: `${pageHref(locale, "career")}/${entry.slug}`,
    company: entry.company,
    role: roles[entry.key]?.role ?? "",
    period: formatPeriod(entry.period, locale, dict.site.home.experience.now),
    current: entry.current ?? false,
    summary: roles[entry.key]?.summary ?? "",
    figure: figures[entry.key] ?? null,
    tech: entry.tech,
    detail: details[entry.slug] ?? null,
  };
}
