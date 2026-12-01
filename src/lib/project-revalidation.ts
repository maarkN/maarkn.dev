import "server-only";
import { revalidatePath } from "next/cache";
import { locales } from "@/i18n/config";
import { terminalHref } from "@/lib/terminal/address";

/**
 * Every page that shows a project's content, after that content changed: the
 * backoffice form saves, a draft is published or a publication is undone.
 *
 * The listing and the detail render per request today, so for them this is
 * insurance against a cache added later; the home, the 1-minute summary (which
 * shows the success cases too), the CLI version (where the `projects` command
 * reads from) and the sitemap are cached for an hour, and those are the ones
 * that would show the old text. Pages are revalidated by their literal path,
 * one per language: their route patterns carry route groups.
 *
 * Called from Server Functions and from the MCP route handler; in the second,
 * Next marks the paths and rebuilds them on the next visit.
 */
export function revalidateProjectPages(slugs: readonly string[] = []): void {
  revalidatePath("/admin/projects");
  revalidatePath("/admin");
  for (const lang of locales) {
    revalidatePath(`/${lang}`);
    revalidatePath(`/${lang}/summary`);
    revalidatePath(terminalHref(lang));
    revalidatePath(`/${lang}/projects`);
    for (const slug of new Set(slugs)) revalidatePath(`/${lang}/projects/${slug}`);
  }
  revalidatePath("/sitemap.xml");
}
