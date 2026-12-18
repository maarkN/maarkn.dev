/**
 * Matching of the search, the site's and the backoffice's. Pure: the site's
 * index is built on the server (search-index.ts) and the window only filters it.
 */
import type { SiteTheme } from "@/lib/site-theme";

/** In the order the results of equal weight are listed. */
export const SEARCH_KINDS = [
  "section",
  "page",
  "cli",
  "project",
  "experience",
  "theme",
  "language",
  "cv",
] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export type SearchTarget =
  | { type: "page"; href: string }
  | { type: "file"; href: string }
  | { type: "theme"; theme: SiteTheme }
  | { type: "language" };

/** What the matching looks at. */
export type Searchable = {
  title: string;
  /** One line under the title. */
  detail?: string;
  /** `lang` of the detail, when it is not the page's. */
  detailLang?: string;
  /** What else finds it: technologies, other names. */
  terms: readonly string[];
};

export type SearchItem = Searchable & {
  id: string;
  kind: SearchKind;
  terms: string[];
  /** `lang` of the title, when it is not the page's. */
  lang?: string;
  target: SearchTarget;
};

/** Lower case, without accents. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

/** `Node.js` is found as `node.js`, `nodejs` and `node`. */
const words = (text: string) =>
  fold(text)
    .split(/[^\p{L}\p{N}+#.]+/u)
    .map((word) => word.replace(/^\.+|\.+$/g, ""))
    .filter(Boolean);

const spellings = (text: string) =>
  words(text).flatMap((word) => (word.includes(".") ? [word, word.replaceAll(".", "")] : [word]));

/** A short token is a name being typed (`go`, `ci`): anywhere inside a word it would be noise. */
const SHORT = 3;

function weigh(token: string, item: Searchable): number {
  const title = spellings(item.title);
  if (title.includes(token)) return 8;
  if (title.some((word) => word.startsWith(token))) return 6;
  const terms = item.terms.flatMap((term) => [fold(term), ...spellings(term)]);
  if (terms.includes(token)) return 5;
  if (token.length < SHORT) return 0;
  if (terms.some((term) => term.startsWith(token))) return 4;
  if (fold(item.title).includes(token)) return 3;
  if (terms.some((term) => term.includes(token))) return 2;
  return words(item.detail ?? "").some((word) => word.startsWith(token)) ? 1 : 0;
}

/** Every word of the query has to be somewhere in the item. */
function score(tokens: string[], item: Searchable): number {
  let total = 0;
  for (const token of tokens) {
    const weight = weigh(token, item);
    if (weight === 0) return 0;
    total += weight;
  }
  return total;
}

/** With nothing typed: where one can go and what one can change, not the whole catalogue. */
const SUGGESTED = new Set<SearchKind>(["section", "page", "cli", "theme", "language", "cv"]);

/**
 * A section of the home that has a page's name ("Projects") is listed right
 * after that page: on equal weight, the page of its own comes first.
 */
function pagesBeforeTwins(items: readonly SearchItem[]): SearchItem[] {
  const name = (item: SearchItem) => words(item.title).join(" ");
  const pages = new Map(items.flatMap((item, index) => (item.kind === "page" ? [[name(item), index] as const] : [])));
  const place = (item: SearchItem, index: number) =>
    item.kind === "section" && pages.has(name(item)) ? pages.get(name(item))! + 0.5 : index;
  return items
    .map((item, index) => ({ item, at: place(item, index) }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

export function search(items: readonly SearchItem[], query: string): SearchItem[] {
  const typed = words(query).length > 0;
  return rank(typed ? pagesBeforeTwins(items) : items, query, ({ kind }) => SUGGESTED.has(kind));
}

/** The items that match, best first. With nothing typed, the ones worth suggesting. */
export function rank<Item extends Searchable>(
  items: readonly Item[],
  query: string,
  suggested: (item: Item) => boolean,
): Item[] {
  const tokens = words(query);
  if (tokens.length === 0) return query.trim() === "" ? items.filter(suggested) : [];
  // What is called exactly what was typed goes first: "projects" is the page
  // Projects before the section Personal projects.
  const whole = words(query).join(" ");
  const named = (item: Item) => (words(item.title).join(" ") === whole ? 1 : 0);
  return items
    .map((item, index) => ({ item, index, score: score(tokens, item) && score(tokens, item) + named(item) }))
    .filter((found) => found.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ item }) => item);
}
