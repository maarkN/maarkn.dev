import type { Dictionary } from "@/i18n/config";
import { BeamLink } from "@/components/holo/link";
import { experienceItem } from "@/components/site/career/items";
import { RECENT_EXPERIENCES } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import type { TimelineEntry } from "@/lib/timeline";
import { ExperienceList } from "./experience-list";
import type { ExperienceItem } from "./experience-types";
import { HomeSection, Shape } from "./section";
import styles from "./home.module.css";

/** The newest experiences, with what the dictionaries say about each. */
export function experienceItems(locale: string, dict: Dictionary, entries: readonly TimelineEntry[]): ExperienceItem[] {
  return entries
    .slice(0, RECENT_EXPERIENCES)
    .map((entry) => ({ ...experienceItem(locale, dict, entry), tech: entry.tech.slice(0, 4) }));
}

export function Experience({
  locale,
  dict,
  entries,
}: {
  locale: string;
  dict: Dictionary;
  entries: readonly TimelineEntry[];
}) {
  const t = dict.site.home.experience;
  const chrome = dict.career.chrome;
  const career = pageHref(locale, "career");

  return (
    <HomeSection
      locale={locale}
      id="experience"
      name={dict.site.sections.experience}
      side="left"
      visual={<Shape name="helix" />}
    >
      <h2>{t.title}</h2>
      <ExperienceList
        items={experienceItems(locale, dict, entries)}
        labels={{
          details: t.details,
          close: t.close,
          page: t.page,
          all: t.all,
          allHref: career,
          context: chrome.context,
          responsibilities: chrome.responsibilities,
          achievements: chrome.achievements,
          outcome: chrome.outcome,
          stack: dict.site.career.stack,
        }}
      />
      <p className={styles.after}>
        <BeamLink href={career}>{t.all}</BeamLink>
      </p>
    </HomeSection>
  );
}
