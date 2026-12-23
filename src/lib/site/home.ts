/**
 * The experiences the site shows that are not text: how many of the newest,
 * and their periods in the language of the page. The experiences come from
 * `timeline`. Pure, so the choices are tested without a page.
 */

/** How many experiences the 1-minute summary shows: the newest ones. */
export const RECENT_EXPERIENCES = 3;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Apr 2026" in the language of the page: "abr 2026". */
function month(text: string, locale: string): string {
  const [name, year] = text.trim().split(/\s+/);
  const index = MONTHS.indexOf(name ?? "");
  if (index === -1 || !year) return text.trim();
  const short = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(2000, index, 1)))
    .replace(/\.$/, "");
  return `${short} ${year}`;
}

/**
 * The period of an experience ("Apr 2026 — Now", as `timeline` writes it) in
 * the language of the page. Anything it cannot read is shown as it is.
 */
export function formatPeriod(period: string, locale: string, now: string): string {
  const [from, to] = period.split("—");
  if (!from || !to) return period;
  const end = to.trim() === "Now" ? now : month(to, locale);
  return `${month(from, locale)} – ${end}`;
}
