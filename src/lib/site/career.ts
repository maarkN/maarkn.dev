import type { TimelineEntry } from "@/lib/timeline";

/**
 * The career as time: where each experience starts and ends, on which line of
 * the timeline it goes so that two at once sit one above the other, and which
 * experience comes before and after another. Pure, so the drawing is tested
 * without a page. The words are in the dictionaries; the facts in `timeline`.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Months since year 0: "Apr 2026" is 2026 × 12 + 3. */
export const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth();

/** "Apr 2026", as `timeline` writes it, in months since year 0; null when it cannot be read. */
export function parseMonth(text: string): number | null {
  const [name, year] = text.trim().split(/\s+/);
  const month = MONTHS.indexOf(name ?? "");
  const value = Number(year);
  if (month === -1 || !Number.isInteger(value)) return null;
  return value * 12 + month;
}

/**
 * When an experience starts and ends, both months included. One that is still
 * going ("Now") is open, and ends in the month of `now`. Null when the period
 * cannot be read: that experience stays out of the drawing, never out of the list.
 */
export function experienceSpan(period: string, now: Date): { start: number; end: number; open: boolean } | null {
  const [from, to] = period.split("—");
  const start = parseMonth(from ?? "");
  if (start === null || to === undefined) return null;
  const open = to.trim() === "Now";
  const end = open ? Math.max(start, monthIndex(now)) : parseMonth(to);
  if (end === null || end < start) return null;
  return { start, end, open };
}

export type TimelineBar = {
  slug: string;
  start: number;
  end: number;
  open: boolean;
  /** The line it goes on, from 0, the top one. */
  lane: number;
  /** Where it starts and how long it is, in % of the axis. */
  left: number;
  width: number;
};

export type TimelineAxis = {
  /** First and last years on the axis, both whole. */
  from: number;
  to: number;
  lanes: number;
  bars: TimelineBar[];
};

/**
 * The timeline: whole years, from the first experience to `now`, and a bar per
 * experience, oldest first. A bar goes on the first line where nothing else is
 * going on in any month of it, so two experiences that share even a month are
 * one above the other.
 */
export function timelineAxis(entries: readonly TimelineEntry[], now: Date): TimelineAxis {
  const spans = entries
    .map((entry) => ({ slug: entry.slug, span: experienceSpan(entry.period, now) }))
    .flatMap(({ slug, span }) => (span ? [{ slug, ...span }] : []))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const firstYear = spans.length ? Math.floor(Math.min(...spans.map((s) => s.start)) / 12) : now.getUTCFullYear();
  const lastYear = Math.max(now.getUTCFullYear(), ...spans.map((s) => Math.floor(s.end / 12)));
  const axisStart = firstYear * 12;
  const months = (lastYear + 1) * 12 - axisStart;

  const ends: number[] = [];
  const bars = spans.map((span) => {
    let lane = ends.findIndex((end) => end < span.start);
    if (lane === -1) lane = ends.push(span.end) - 1;
    else ends[lane] = span.end;
    return {
      ...span,
      lane,
      left: ((span.start - axisStart) / months) * 100,
      width: ((span.end + 1 - span.start) / months) * 100,
    };
  });

  return { from: firstYear, to: lastYear, lanes: ends.length, bars };
}

/**
 * The experiences on either side of one, in the order of the list, newest
 * first: `newer` is the one above it, `older` the one below. Null at the ends.
 */
export function neighbours<E extends { slug: string }>(
  entries: readonly E[],
  slug: string,
): { newer: E | null; older: E | null } {
  const index = entries.findIndex((entry) => entry.slug === slug);
  if (index === -1) return { newer: null, older: null };
  return { newer: entries[index - 1] ?? null, older: entries[index + 1] ?? null };
}
