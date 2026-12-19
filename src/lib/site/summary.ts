/**
 * The 1-minute summary as plain text, for its copy button. Pure: the page shows
 * the facts (src/components/n1/pages/summary/facts.ts), and this writes the
 * same facts and blocks as text.
 */

/** A line of the summary, as the page shows it. */
type Fact = { key: string; label: string; value: string };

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
