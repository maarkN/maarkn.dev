import "server-only";
import { getDictionary, locales, type Locale } from "@/i18n/config";
import type { PreviewLabels } from "@/components/admin/project-editor/preview";
import { seedCaseText, seedText } from "@/lib/project-text";
import type { ProjectSeed } from "@/lib/project-view";

/**
 * What the preview of the editor takes from the site, in both languages: only
 * the words the card, the top and the deliveries use, not the whole
 * dictionary of the site.
 */
export async function previewLabels(): Promise<Record<Locale, PreviewLabels>> {
  const entries = await Promise.all(
    locales.map(async (lang) => {
      const { projects } = await getDictionary(lang);
      const labels: PreviewLabels = {
        categories: projects.categories,
        statuses: projects.statuses,
        detail: {
          code: projects.detail.code,
          sections: {
            what: projects.detail.sections.what,
            role: projects.detail.sections.role,
            delivered: projects.detail.sections.delivered,
          },
        },
      };
      return [lang, labels] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<Locale, PreviewLabels>;
}

/** The text of the repository for a slug, which the site falls back to (ADR 0003). */
export function projectSeed(slug: string): ProjectSeed {
  return { text: seedText(slug), cases: seedCaseText(slug) };
}
