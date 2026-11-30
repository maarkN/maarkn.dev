import type { Dictionary } from "@/i18n/config";

type Site = Dictionary["site"];

/** The words of the screens: each page takes its own, the chrome none of them. */
type Screens = "opening" | "home" | "career" | "summary" | "notes" | "channels";

/**
 * The part of the `site` dictionary the chrome shows: top, rail, menu, foot,
 * search and assistant. The rest stays on the server: the words of the search
 * index and the text of the screens.
 */
export type SiteLabels = Omit<Site, "search" | Screens> & { search: Omit<Site["search"], "terms"> };

export function chromeLabels({
  search: { terms, ...search },
  opening,
  home,
  career,
  summary,
  notes,
  channels,
  ...site
}: Site): SiteLabels {
  void [terms, opening, home, career, summary, notes, channels];
  return { ...site, search };
}
