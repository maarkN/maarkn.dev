import type { Dictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";

type Words = Dictionary["site"]["n1"]["pages"]["summary"];

/** A line of the summary; `items` is the value as a list of technologies, shown with their logos. */
export type SummaryFact = { key: keyof Words["labels"]; label: string; value: string; items?: readonly string[] };

/**
 * Role, seniority, today, what Marco is looking for, format, where and in what
 * time zone, languages, stack and AI. Unavailable, the summary says so in
 * place of what he is looking for. Pure: the page shows these, and the copy
 * button writes the same as text (`summaryText`).
 */
export function summaryFacts(t: Words, years: string, locale: string, available: boolean): SummaryFact[] {
  const v = t.values;
  const facts: [SummaryFact["key"], string][] = [
    ["role", v.role],
    ["seniority", fill(v.seniority, { years })],
    ["now", v.now],
    ["seeking", available ? v.seeking : v.unavailable],
    ["format", v.format],
    ["place", v.place],
    ["languages", v.languages],
    ["stack", new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(v.stack)],
    ["ai", v.ai],
  ];
  return facts.map(([key, value]) =>
    key === "stack" ? { key, label: t.labels[key], value, items: v.stack } : { key, label: t.labels[key], value },
  );
}
