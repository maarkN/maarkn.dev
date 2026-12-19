import { radioLabels } from "@/components/n1/radio/labels";
import type { Dictionary } from "@/i18n/config";

/**
 * The words of N1's chrome, cut from the dictionary for client components:
 * only what the top, the menu, the search, the footer, the Rádio button and
 * its window say, so a client bundle never carries the whole dictionary.
 */
export function n1Labels(site: Dictionary["site"]) {
  const { chrome, overview } = site.n1;
  const { terms: _terms, ...search } = site.search;
  void _terms;
  return {
    ...chrome,
    pages: site.pages,
    cli: site.cli,
    languageNames: site.language.names,
    search: { ...search, ask: chrome.radio.ask },
    overview: { trigger: chrome.overview, ...overview },
    radioWindow: radioLabels(site.n1.radio),
  };
}

export type N1Labels = ReturnType<typeof n1Labels>;
