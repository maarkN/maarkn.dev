import "server-only";

import type { CalendarPendingAction, FunnelStage, InterviewStatus, Prisma } from "@prisma/client";
import { buildJobWhere, EMPTY_JOB_FILTERS } from "@/app/admin/jobs/jobs-query";
import { BOARD_STAGES } from "@/lib/admin/funnel";
import {
  CLOSED_LOST_STAGES,
  REPLIED_STAGES,
  dailyCounts,
  periodOf,
  reachOf,
  weeklyCounts,
  type OverviewFilters,
  type Period,
  type ReachRow,
} from "@/lib/admin/overview";
import { EMPTY_APPLICATION_FILTERS, buildApplicationWhere } from "@/lib/applications-query";
import { db, dbConfigured } from "@/lib/db";
import { localDate, weekRange, zonedMidnight } from "@/lib/google-calendar/week";
import { readConnection, type ConnectionState } from "@/lib/google-calendar/session";
import { safeDbError } from "@/lib/safe-error";

/**
 * The reads of the overview (`/admin`), one loader per section of the screen.
 *
 * Rules for the whole file:
 *
 * 1. **One aggregated query per number, never one per row.** Each loader fires
 *    one `Promise.all` of `count`/`groupBy`, or a `findMany` with a `take` for
 *    a list; the weeks and the days are counted by the database and bucketed
 *    here (`@/lib/admin/overview`, pure).
 * 2. **Each section reads on its own**, inside its own `<Suspense>`: a slow read
 *    holds only its section, and a failed one says so only there.
 * 3. **A3: no database, no throw.** Every loader returns `{ failed: true }`
 *    instead, and the section says the read failed; none shows a zero it did
 *    not measure.
 * 4. **The route is the list's.** `buildApplicationWhere` and `buildJobWhere`
 *    are the filters of the lists the numbers open, so a number and its list
 *    count the same thing.
 *
 * What the period cuts and what it does not is in the header of
 * `@/lib/admin/overview`.
 */

/** Where the screen is in time, and the route it is cut to. Built once per request. */
export type OverviewScope = {
  route: OverviewFilters["route"];
  timeZone: string;
  period: Period;
  /** Midnight of the first day of the period in the configured zone: the bound of an instant. */
  periodStart: Date;
  /** Midnight of today in the configured zone. */
  todayStart: Date;
  /** The week of today, Monday to Monday, in the configured zone. */
  week: { start: Date; end: Date };
};

export function overviewScope(filters: OverviewFilters, timeZone: string, now = new Date()): OverviewScope {
  const today = localDate(now, timeZone);
  const period = periodOf(today, filters.weeks);
  const week = weekRange(today, timeZone);
  return {
    route: filters.route,
    timeZone,
    period,
    periodStart: zonedMidnight(period.startDate, timeZone),
    todayStart: zonedMidnight(today, timeZone),
    week: { start: week.start, end: week.end },
  };
}

type Failed = { failed: true };

function failed(section: string, err: unknown): Failed {
  console.error(`[admin] overview ${section} failed`, safeDbError(err));
  return { failed: true };
}

/** The applications of the route; every application when there is none. */
function routeWhere(route: OverviewScope["route"]): Prisma.ApplicationWhereInput {
  return route ? buildApplicationWhere({ ...EMPTY_APPLICATION_FILTERS, route }) : {};
}

/** Sent in the period: a send dated by `appliedAt`, the cut of the list it opens (`sentFrom`). */
function sentWhere(scope: OverviewScope): Prisma.ApplicationWhereInput {
  return buildApplicationWhere({ ...EMPTY_APPLICATION_FILTERS, route: scope.route, sentFrom: scope.period.startDate });
}

/** A reply proven by its date, or by a stage that only a reply leads to. */
const REPLIED: Prisma.ApplicationWhereInput = {
  OR: [{ firstResponseAt: { not: null } }, { stage: { in: [...REPLIED_STAGES] } }],
};

/** The interviews of this week that happened or will: marked or done, not cancelled. */
function weekInterviewsWhere(scope: OverviewScope): Prisma.InterviewWhereInput {
  return {
    status: { in: ["scheduled", "completed"] },
    scheduledAt: { gte: scope.week.start, lt: scope.week.end },
    ...(scope.route ? { application: routeWhere(scope.route) } : {}),
  };
}

/** An application still on the board: not accepted and not closed. */
const OPEN: Prisma.ApplicationWhereInput = { stage: { in: [...BOARD_STAGES] } };

const APPLICATION_NAME = {
  id: true,
  folderName: true,
  roleTitle: true,
  stage: true,
  company: { select: { name: true } },
} satisfies Prisma.ApplicationSelect;

type NamedApplication = Prisma.ApplicationGetPayload<{ select: typeof APPLICATION_NAME }>;

/** The application as the screen names it: the company, or its folder when it has none. */
export type ApplicationRef = { id: string; name: string; role: string | null; stage: FunnelStage };

function refOf(app: NamedApplication): ApplicationRef {
  return { id: app.id, name: app.company?.name ?? app.folderName, role: app.roleTitle, stage: app.stage };
}

/* ── the numbers ─────────────────────────────────────────────────────────── */

export type OverviewFigures = {
  failed: false;
  /** Jobs outside the funnel that no scan eliminated (`/admin/jobs?link=triage`). */
  toTriage: number;
  /** Applications in the "Prontas" column of the board. */
  ready: number;
  /** Sent in the period. */
  sent: number;
  /** Of those, the ones with a reply proven. */
  replied: number;
  /** Interviews of this week, marked or done. */
  interviews: number;
};

export async function loadFigures(scope: OverviewScope): Promise<OverviewFigures | Failed> {
  if (!dbConfigured) return { failed: true };
  try {
    const [toTriage, ready, sent, replied, interviews] = await Promise.all([
      db.job.count({ where: buildJobWhere({ ...EMPTY_JOB_FILTERS, link: "triage", route: scope.route }) }),
      db.application.count({
        where: buildApplicationWhere({ ...EMPTY_APPLICATION_FILTERS, column: "ready", route: scope.route }),
      }),
      db.application.count({ where: sentWhere(scope) }),
      db.application.count({ where: { AND: [sentWhere(scope), REPLIED] } }),
      db.interview.count({ where: weekInterviewsWhere(scope) }),
    ]);
    return { failed: false, toTriage, ready, sent, replied, interviews };
  } catch (err) {
    return failed("figures", err);
  }
}

/* ── sends and replies per week ──────────────────────────────────────────── */

export type OverviewWeekly = { failed: false; sends: number[]; replies: number[] };

/**
 * Two `groupBy` by date, bucketed into the weeks of the period. A reply counts
 * in the week of `firstResponseAt`, whenever the application was sent; a reply
 * proven only by the stage has no date, and is in no week.
 */
export async function loadWeekly(scope: OverviewScope): Promise<OverviewWeekly | Failed> {
  if (!dbConfigured) return { failed: true };
  const route = routeWhere(scope.route);
  const from = { gte: scope.period.start };
  try {
    const [sends, replies] = await Promise.all([
      db.application.groupBy({
        by: ["appliedAt"],
        where: { AND: [route, { appliedAt: from }] },
        _count: { _all: true },
      }),
      db.application.groupBy({
        by: ["firstResponseAt"],
        where: { AND: [route, { firstResponseAt: from }] },
        _count: { _all: true },
      }),
    ]);
    return {
      failed: false,
      sends: weeklyCounts(scope.period, sends.map((row) => ({ at: row.appliedAt, count: row._count._all }))),
      replies: weeklyCounts(
        scope.period,
        replies.map((row) => ({ at: row.firstResponseAt, count: row._count._all })),
      ),
    };
  } catch (err) {
    return failed("weekly", err);
  }
}

/* ── how far they got ────────────────────────────────────────────────────── */

export type OverviewReach = { failed: false; total: number; rows: ReachRow[] };

/** The applications that moved in the period, and how far each is proven to have got. Three queries. */
export async function loadReach(scope: OverviewScope): Promise<OverviewReach | Failed> {
  if (!dbConfigured) return { failed: true };
  const cohort: Prisma.ApplicationWhereInput = {
    AND: [routeWhere(scope.route), { updatedAt: { gte: scope.periodStart } }],
  };
  const closed: Prisma.ApplicationWhereInput = { stage: { in: [...CLOSED_LOST_STAGES] } };
  try {
    const [grouped, lostAfterReply, lostAfterSend] = await Promise.all([
      db.application.groupBy({ by: ["stage"], where: cohort, _count: { _all: true } }),
      db.application.count({ where: { AND: [cohort, closed, { firstResponseAt: { not: null } }] } }),
      db.application.count({
        where: { AND: [cohort, closed, { firstResponseAt: null }, { appliedAt: { not: null } }] },
      }),
    ]);
    const byStage: Partial<Record<FunnelStage, number>> = {};
    for (const row of grouped) byStage[row.stage] = row._count._all;
    const total = grouped.reduce((sum, row) => sum + row._count._all, 0);
    return { failed: false, total, rows: reachOf({ byStage, lostAfterReply, lostAfterSend }) };
  } catch (err) {
    return failed("reach", err);
  }
}

/* ── questions to the assistant ──────────────────────────────────────────── */

export type OverviewAssistant = { failed: false; perDay: number[] };

/**
 * Questions per day of the configured zone, counted by the database: one row
 * per day, not one per question. The only raw SQL of the screen, because Prisma
 * has no grouping by part of a date; every value goes as a parameter.
 */
export async function loadAssistant(scope: OverviewScope): Promise<OverviewAssistant | Failed> {
  if (!dbConfigured) return { failed: true };
  try {
    const rows = await db.$queryRaw<{ day: string; count: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${scope.timeZone}, 'YYYY-MM-DD') AS day,
             count(*)::int AS count
      FROM "ChatLog"
      WHERE "createdAt" >= ${scope.periodStart}
      GROUP BY 1`;
    return { failed: false, perDay: dailyCounts(scope.period, rows) };
  } catch (err) {
    return failed("assistant", err);
  }
}

/* ── what needs Marco today ──────────────────────────────────────────────── */

export const TODAY_LIMIT = 5;
const PREP_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

type Listed<T> = { items: T[]; total: number };

export type CalendarPendingItem = {
  interviewId: string;
  application: ApplicationRef;
  kind: string;
  at: Date | null;
  action: CalendarPendingAction;
  /** Why Google refused, as the library wrote it (in Portuguese). */
  reason: string | null;
};

export type PrepItem = { interviewId: string; application: ApplicationRef; kind: string; at: Date };
export type ReadyItem = { application: ApplicationRef };
export type FollowUpNoteItem = { application: ApplicationRef; note: string };

export type OverviewToday = {
  failed: false;
  /** Appointments Google has not received: the interview is saved, the appointment is not. */
  calendar: Listed<CalendarPendingItem>;
  /** Interviews marked for the next seven days with nothing written to prepare them. */
  prep: Listed<PrepItem>;
  /** Ready to send: the "Prontas" column of the board. */
  ready: Listed<ReadyItem>;
  /** Open applications with a follow-up written down. */
  followUp: Listed<FollowUpNoteItem>;
};

/**
 * Four sources, in the order the list shows them: what broke, what has a time,
 * what is ready to go and what was written down to chase. Queues, so the period
 * does not cut them; the route does.
 */
export async function loadToday(scope: OverviewScope): Promise<OverviewToday | Failed> {
  if (!dbConfigured) return { failed: true };
  const route = routeWhere(scope.route);
  const pendingWhere: Prisma.InterviewCalendarLinkWhereInput = {
    pending: { not: null },
    ...(scope.route ? { interview: { application: route } } : {}),
  };
  const prepWhere: Prisma.InterviewWhereInput = {
    status: "scheduled",
    scheduledAt: { gte: scope.todayStart, lt: new Date(scope.todayStart.getTime() + PREP_DAYS * DAY_MS) },
    OR: [{ prepMd: null }, { prepMd: "" }],
    application: { AND: [OPEN, route] },
  };
  const readyWhere = buildApplicationWhere({ ...EMPTY_APPLICATION_FILTERS, column: "ready", route: scope.route });
  const followUpWhere: Prisma.ApplicationWhereInput = { AND: [OPEN, route, { followUp: { not: null } }] };
  const interviewSelect = {
    id: true,
    kind: true,
    scheduledAt: true,
    application: { select: APPLICATION_NAME },
  } satisfies Prisma.InterviewSelect;

  try {
    const [pending, pendingTotal, prep, prepTotal, ready, readyTotal, followUps, followUpTotal] = await Promise.all([
      db.interviewCalendarLink.findMany({
        where: pendingWhere,
        orderBy: [{ pendingSince: { sort: "asc", nulls: "last" } }, { id: "asc" }],
        take: TODAY_LIMIT,
        select: { pending: true, pendingError: true, interview: { select: interviewSelect } },
      }),
      db.interviewCalendarLink.count({ where: pendingWhere }),
      db.interview.findMany({
        where: prepWhere,
        orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
        take: TODAY_LIMIT,
        select: interviewSelect,
      }),
      db.interview.count({ where: prepWhere }),
      db.application.findMany({
        where: readyWhere,
        orderBy: [{ priority: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }, { id: "asc" }],
        take: TODAY_LIMIT,
        select: APPLICATION_NAME,
      }),
      db.application.count({ where: readyWhere }),
      db.application.findMany({
        where: followUpWhere,
        // The oldest send first: it has waited the longest. Not sent yet: last.
        orderBy: [{ appliedAt: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }, { id: "asc" }],
        take: TODAY_LIMIT,
        select: { ...APPLICATION_NAME, followUp: true },
      }),
      db.application.count({ where: followUpWhere }),
    ]);
    return {
      failed: false,
      calendar: {
        total: pendingTotal,
        items: pending.map((link) => ({
          interviewId: link.interview.id,
          application: refOf(link.interview.application),
          kind: link.interview.kind,
          at: link.interview.scheduledAt,
          action: link.pending!,
          reason: link.pendingError,
        })),
      },
      prep: {
        total: prepTotal,
        items: prep.map((row) => ({
          interviewId: row.id,
          application: refOf(row.application),
          kind: row.kind,
          at: row.scheduledAt!,
        })),
      },
      ready: { total: readyTotal, items: ready.map((row) => ({ application: refOf(row) })) },
      followUp: {
        total: followUpTotal,
        items: followUps.map((row) => ({ application: refOf(row), note: row.followUp ?? "" })),
      },
    };
  } catch (err) {
    return failed("today", err);
  }
}

/* ── the side panel ──────────────────────────────────────────────────────── */

export type AgendaItem = {
  interviewId: string;
  application: ApplicationRef;
  kind: string;
  status: InterviewStatus;
  at: Date;
};

export type OverviewAgenda = {
  failed: false;
  /** The same interviews the number "Entrevistas" counts. */
  items: AgendaItem[];
  /** The connection to Google, read from the database alone: the overview never calls Google. */
  google: ConnectionState["status"];
};

export async function loadAgenda(scope: OverviewScope): Promise<OverviewAgenda | Failed> {
  if (!dbConfigured) return { failed: true };
  try {
    const [rows, connection] = await Promise.all([
      db.interview.findMany({
        where: weekInterviewsWhere(scope),
        orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          kind: true,
          status: true,
          scheduledAt: true,
          application: { select: APPLICATION_NAME },
        },
      }),
      readConnection(),
    ]);
    return {
      failed: false,
      google: connection.status,
      items: rows.map((row) => ({
        interviewId: row.id,
        application: refOf(row.application),
        kind: row.kind,
        status: row.status,
        at: row.scheduledAt!,
      })),
    };
  } catch (err) {
    return failed("agenda", err);
  }
}

export const PANEL_LIMIT = 8;

export type AwaitingItem = { application: ApplicationRef; sentOn: Date | null; note: string | null };
export type OverviewAwaiting = { failed: false } & Listed<AwaitingItem>;

/** Who to follow up: sent and still without a reply, the oldest send first. */
export async function loadAwaiting(scope: OverviewScope): Promise<OverviewAwaiting | Failed> {
  if (!dbConfigured) return { failed: true };
  const where: Prisma.ApplicationWhereInput = {
    AND: [routeWhere(scope.route), { stage: "applied", firstResponseAt: null }],
  };
  try {
    const [rows, total] = await Promise.all([
      db.application.findMany({
        where,
        orderBy: [{ appliedAt: { sort: "asc", nulls: "last" } }, { id: "asc" }],
        take: PANEL_LIMIT,
        select: { ...APPLICATION_NAME, appliedAt: true, followUp: true },
      }),
      db.application.count({ where }),
    ]);
    return {
      failed: false,
      total,
      items: rows.map((row) => ({ application: refOf(row), sentOn: row.appliedAt, note: row.followUp })),
    };
  } catch (err) {
    return failed("awaiting", err);
  }
}

export type HappenedItem = {
  id: string;
  at: Date;
  type: string;
  toStage: FunnelStage | null;
  subject: string | null;
  application: ApplicationRef;
};
export type OverviewHappened = { failed: false; items: HappenedItem[] };

/** The latest events of the applications in the period. One query, with the application's name. */
export async function loadHappened(scope: OverviewScope): Promise<OverviewHappened | Failed> {
  if (!dbConfigured) return { failed: true };
  try {
    const rows = await db.applicationEvent.findMany({
      where: {
        occurredAt: { gte: scope.periodStart },
        ...(scope.route ? { application: routeWhere(scope.route) } : {}),
      },
      orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
      take: PANEL_LIMIT,
      select: {
        id: true,
        occurredAt: true,
        type: true,
        toStage: true,
        subject: true,
        application: { select: APPLICATION_NAME },
      },
    });
    return {
      failed: false,
      items: rows.map((row) => ({
        id: row.id,
        at: row.occurredAt,
        type: row.type,
        toStage: row.toStage,
        subject: row.subject,
        application: refOf(row.application),
      })),
    };
  } catch (err) {
    return failed("happened", err);
  }
}
