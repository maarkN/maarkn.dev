import type { Dictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { DESTINATION_KEYS } from "./home";

/**
 * The 1-minute summary as facts and as plain text. Pure: the page shows the
 * facts, and its button copies the text, both built from the same sources
 * (the dictionaries, `timeline`, the success cases and `site`).
 */

/** `items`: the value as a list of technologies, which the page shows with their logos. */
type Fact = { key: string; label: string; value: string; items?: readonly string[] };

/** "Canada, Ireland, Germany, Spain and Netherlands", as the language writes a list. */
function listOf(names: string[], locale: string): string {
  return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
}

/**
 * Role, seniority, today, what Marco is looking for, format and destinations,
 * where and in what time zone, languages, stack and AI. Unavailable, the
 * summary says so in place of what he is looking for.
 */
export function summaryFacts(dict: Dictionary, locale: string, available: boolean): Fact[] {
  const t = dict.site.summary;
  const about = dict.site.home.about;
  const countries = DESTINATION_KEYS.map((key) => about.destinations.names[key]);
  const facts: [keyof typeof t.labels, string][] = [
    ["role", dict.links.role],
    ["seniority", fill(t.values.seniority, { years: dict.bigNumbers.items.years.value })],
    ["now", t.values.now],
    ["seeking", available ? t.values.seeking : t.values.unavailable],
    ["format", fill(t.values.format, { countries: listOf(countries, locale) })],
    ["place", about.facts.baseValue],
    ["languages", about.facts.languagesValue],
    ["stack", listOf(t.values.stack, locale)],
    ["ai", t.values.ai],
  ];
  return facts.map(([key, value]) =>
    key === "stack" ? { key, label: t.labels[key], value, items: t.values.stack } : { key, label: t.labels[key], value },
  );
}

type SummaryText = {
  name: string;
  role: string;
  /** The summary's own address, so whoever reads the text can open it. */
  address: string;
  facts: Fact[];
  blocks: { title: string; lines: string[] }[];
};

/**
 * The summary as text with no markup, to paste into an applicant tracking
 * system or an email: the name and role, the address, the facts, then each
 * block (deliveries, latest roles, cases, contacts) as a list.
 */
export function summaryText({ name, role, address, facts, blocks }: SummaryText): string {
  const parts = [
    `${name} — ${role}`,
    address,
    facts.map(({ label, value }) => `${label}: ${value}`).join("\n"),
    ...blocks
      .filter((block) => block.lines.length > 0)
      .map((block) => [block.title, ...block.lines.map((line) => `- ${line}`)].join("\n")),
  ];
  return parts.join("\n\n") + "\n";
}
