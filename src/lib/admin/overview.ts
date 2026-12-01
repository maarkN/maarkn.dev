/**
 * The arithmetic of the overview (`/admin`), without the database: the filters
 * of its address, the period they cut, the weeks and days of the charts, the
 * reply rate and how far the applications got. Pure and client-safe; the reads
 * are in `@/components/admin/dashboard/dashboard-data`.
 *
 * ── What the period cuts ────────────────────────────────────────────────────
 * The period is what happened: sends (`appliedAt`), replies (`firstResponseAt`),
 * how far the applications that moved in it got (`updatedAt`), the questions to
 * the assistant and the events of the applications. What is open now (jobs to
 * triage, ready applications, the interviews of the week, what needs Marco, the
 * agenda and who to follow up) shows in full: a queue has no date that places
 * it in a period, and cutting it would hide work still to do. The route cuts
 * everything that belongs to an application.
 *
 * ── Dates ───────────────────────────────────────────────────────────────────
 * `appliedAt` and `firstResponseAt` are calendar dates, stored as UTC midnight
 * (A5): they are placed in a week by their UTC day. A week starts on Monday of
 * the configured time zone, and the period starts on the Monday of the oldest
 * of its weeks; the last one holds today.
 */

import type { FunnelStage } from "@prisma/client";
import {
  FUNNEL_STAGES,
  FUNNEL_STAGE_PHASES,
  isSponsorshipRoute,
  type FunnelPhaseKey,
  type SponsorshipRoute,
} from "@/lib/applications";

/* ── the filters ─────────────────────────────────────────────────────────── */

export const OVERVIEW_WEEKS = [6, 12] as const;
export type OverviewWeeks = (typeof OVERVIEW_WEEKS)[number];
export const DEFAULT_WEEKS: OverviewWeeks = 12;

export type OverviewFilters = { weeks: OverviewWeeks; route: SponsorshipRoute | "" };

export const DEFAULT_OVERVIEW_FILTERS: OverviewFilters = { weeks: DEFAULT_WEEKS, route: "" };

type RawParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** Reads `?weeks=` and `?route=`. An unknown value is the default, never passed on. */
export function parseOverviewFilters(params: RawParams): OverviewFilters {
  const weeks = Number(one(params.weeks));
  const route = one(params.route).trim();
  return {
    weeks: (OVERVIEW_WEEKS as readonly number[]).includes(weeks) ? (weeks as OverviewWeeks) : DEFAULT_WEEKS,
    route: isSponsorshipRoute(route) ? route : "",
  };
}

/** The address of the overview with these filters; a default is left out. */
export function overviewHref(filters: OverviewFilters): string {
  const query = new URLSearchParams();
  if (filters.weeks !== DEFAULT_WEEKS) query.set("weeks", String(filters.weeks));
  if (filters.route) query.set("route", filters.route);
  return query.size ? `/admin?${query}` : "/admin";
}

/* ── the period ──────────────────────────────────────────────────────────── */

const DAY_MS = 24 * 60 * 60 * 1000;

function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export type Period = {
  /** Monday of each week, `YYYY-MM-DD`, the oldest first; the last holds today. */
  weeks: string[];
  /** The first Monday: where the period starts. */
  startDate: string;
  /** UTC midnight of `startDate`: the bound of a calendar date (`appliedAt`). */
  start: Date;
  today: string;
  /** Every day from `startDate` to today. */
  days: string[];
};

/** The period of `weeks` weeks that ends with the week of `today` (`YYYY-MM-DD`, in the configured zone). */
export function periodOf(today: string, weeks: number): Period {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const monday = addDays(today, -((weekday + 6) % 7));
  const startDate = addDays(monday, -7 * (weeks - 1));
  const span = dayNumber(today) - dayNumber(startDate);
  return {
    weeks: Array.from({ length: weeks }, (_, i) => addDays(startDate, 7 * i)),
    startDate,
    start: new Date(`${startDate}T00:00:00Z`),
    today,
    days: Array.from({ length: span + 1 }, (_, i) => addDays(startDate, i)),
  };
}

/** The day of a calendar date as it was written: its UTC day (A5). */
export function calendarDay(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/**
 * How many of `rows` fell in each week of the period, by their calendar day.
 * A date outside the period (before it, or after this week) is in no week.
 */
export function weeklyCounts(period: Period, rows: { at: Date | null; count: number }[]): number[] {
  const counts = period.weeks.map(() => 0);
  const first = dayNumber(period.startDate);
  for (const { at, count } of rows) {
    if (!at) continue;
    const index = Math.floor((dayNumber(calendarDay(at)) - first) / 7);
    if (index >= 0 && index < counts.length) counts[index] += count;
  }
  return counts;
}

/** How many of `rows` fell on each day of the period (`day` is already the local `YYYY-MM-DD`). */
export function dailyCounts(period: Period, rows: { day: string; count: number }[]): number[] {
  const index = new Map(period.days.map((day, i) => [day, i]));
  const counts = period.days.map(() => 0);
  for (const { day, count } of rows) {
    const at = index.get(day);
    if (at !== undefined) counts[at] += count;
  }
  return counts;
}

/**
 * The share of the sends that got a reply. `null` without a send: there is no
 * base, and the screen writes "—", never 0%, which would say every send went
 * unanswered.
 */
export function responseRate(sent: number, replied: number): number | null {
  return sent > 0 ? replied / sent : null;
}

/* ── how far they got ────────────────────────────────────────────────────── */

/**
 * Outcomes in which the application left the track before its end. They stay
 * out of the bars because the order of the enum puts them after `accepted`,
 * which is the order of declaration and not progress: a rejected application
 * did not get further than one with an offer.
 */
export const CLOSED_LOST_STAGES = [
  "rejected",
  "withdrawn",
  "no_response",
  "ghosted",
  "skipped",
] as const satisfies readonly FunnelStage[];

/** The linear track (radar to accepted), in the order of the enum. */
export const PIPELINE_STAGES: readonly FunnelStage[] = FUNNEL_STAGES.filter(
  (stage) => !(CLOSED_LOST_STAGES as readonly FunnelStage[]).includes(stage),
);

const SENT_INDEX = PIPELINE_STAGES.indexOf("applied");
const REPLIED_INDEX = PIPELINE_STAGES.indexOf("recruiter_contact");

/**
 * The stages that prove a reply by themselves: from the recruiter's contact on.
 * An application there got an answer, dated or not; a closed one only proves it
 * with `firstResponseAt`.
 */
export const REPLIED_STAGES: readonly FunnelStage[] = PIPELINE_STAGES.slice(REPLIED_INDEX);

const PHASE_OF = new Map<FunnelStage, FunnelPhaseKey>(
  FUNNEL_STAGE_PHASES.flatMap((phase) => phase.stages.map((stage) => [stage, phase.key] as const)),
);

/** What the reach is computed from: where each application is, and what the closed ones prove. */
export type ReachSnapshot = {
  /** How many applications are in each stage now. */
  byStage: Partial<Record<FunnelStage, number>>;
  /** Closed, with a reply proven by `firstResponseAt`. */
  lostAfterReply: number;
  /** Closed, without a reply, with a send proven by `appliedAt`. */
  lostAfterSend: number;
};

export type ReachRow = {
  stage: FunnelStage;
  phase: FunnelPhaseKey;
  /** How many are proven to have got at least this far. */
  reached: number;
  /** Share of the previous stage that got here, 0 to 1. `null`: the previous stage has no one. */
  conversion: number | null;
};

/**
 * How far the applications got, stage by stage. **Pure.**
 *
 * Where an application is now answers "where is it", not "how far did it get":
 * one in an interview is no longer counted in "Enviada". So:
 *
 *   reached(i) = applications now in a stage of the track at i or after it
 *              + the closed ones whose progress a column proves:
 *                  · `firstResponseAt` → got to the recruiter's contact
 *                  · else `appliedAt`  → got to "Enviada"
 *                  · else              → only the top ("Radar")
 *
 * Nothing is inferred: a discarded application without `appliedAt` does not
 * count as sent, and a rejected one with `firstResponseAt` stays in the
 * denominator. `conversion` is `null` when the previous stage reached no one,
 * and the screen writes "—", never 0%.
 */
export function reachOf(snapshot: ReachSnapshot): ReachRow[] {
  const closed = (CLOSED_LOST_STAGES as readonly FunnelStage[]).reduce(
    (total, stage) => total + (snapshot.byStage[stage] ?? 0),
    0,
  );
  const lostBeforeSend = Math.max(0, closed - snapshot.lostAfterReply - snapshot.lostAfterSend);

  const reached: number[] = new Array(PIPELINE_STAGES.length);
  let running = 0;
  for (let i = PIPELINE_STAGES.length - 1; i >= 0; i -= 1) {
    running += snapshot.byStage[PIPELINE_STAGES[i]] ?? 0;
    // Three disjoint sets: nothing is counted twice.
    reached[i] =
      running +
      (i <= REPLIED_INDEX ? snapshot.lostAfterReply : 0) +
      (i <= SENT_INDEX ? snapshot.lostAfterSend : 0) +
      (i === 0 ? lostBeforeSend : 0);
  }

  return PIPELINE_STAGES.map((stage, i) => {
    const previous = i === 0 ? null : reached[i - 1];
    return {
      stage,
      phase: PHASE_OF.get(stage)!,
      reached: reached[i],
      conversion: previous ? reached[i] / previous : null,
    };
  });
}
