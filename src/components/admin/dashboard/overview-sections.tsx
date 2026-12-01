/**
 * The sections of the overview (docs/design/backoffice.md, "Visão geral"), each
 * an async Server Component that reads on its own (`dashboard-data`), so the
 * page suspends them one by one: a slow read holds its section and no other.
 * A failed read says so where it failed, never with a zero.
 *
 * Every word comes from `admin.overview` (A4), every number and date through
 * the request's `Format` (A5). What Marco or the vault wrote (a follow-up note,
 * an event's subject) and what the Google Calendar library says (in
 * Portuguese, inside `Untranslated`) are shown as they are.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, CalendarX2, ListChecks, NotebookPen, Send } from "lucide-react";
import { Untranslated } from "@/components/admin/admin-locale";
import { BarChart, ColumnChart, LineChart, type ChartWords } from "@/components/admin/charts/chart";
import { Gauge } from "@/components/admin/charts/gauge";
import { StageLabel } from "@/components/admin/stage";
import { StateMessage } from "@/components/admin/table-pager";
import { Button } from "@/components/ui/button";
import type { AdminDictionary } from "@/i18n/config";
import { dbConfigured } from "@/lib/db";
import { EMPTY, type Format } from "@/lib/format";
import { overviewHref, responseRate, type OverviewFilters } from "@/lib/admin/overview";
import { counted, fill } from "@/lib/admin/text";
import { cn } from "@/lib/utils";
import {
  loadAssistant,
  loadFigures,
  loadReach,
  loadToday,
  loadWeekly,
  type ApplicationRef,
  type OverviewScope,
} from "./dashboard-data";
import { RetryPending } from "./retry-pending";

export type SectionProps = {
  scope: OverviewScope;
  filters: OverviewFilters;
  labels: AdminDictionary;
  format: Format;
};

/* ── pieces ──────────────────────────────────────────────────────────────── */

/** A section with its title in sight, the title being what names it. */
export function Section({
  id,
  title,
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("min-w-0 space-y-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 id={id} className="font-title text-2xl font-[560] [font-stretch:108%]">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** While a section reads. */
export function SectionLoading({ labels }: { labels: AdminDictionary }) {
  return <StateMessage state="loading" message={labels.common.states.loading} />;
}

/** A read that failed, with the way to try again; without a database, the sentence that says so. */
export function SectionFailed({ message, filters, labels }: { message: string; filters: OverviewFilters; labels: AdminDictionary }) {
  if (!dbConfigured) return <StateMessage state="failed" message={labels.common.noDatabase} />;
  return (
    <StateMessage
      state="failed"
      message={message}
      action={{ href: overviewHref(filters), label: labels.common.retry }}
    />
  );
}

/** The address of an application's dossier. */
export const dossierHref = (application: ApplicationRef) => `/admin/applications/${application.id}`;

/** The words every chart needs, for the section `words`. */
function chartWords(labels: AdminDictionary, keys: string): ChartWords {
  return { table: labels.overview.chart.table, keys };
}

/** A list of the backoffice, filtered by the route of the overview and by `extra`. */
function listHref(path: string, filters: OverviewFilters, extra: Record<string, string>): string {
  const query = new URLSearchParams(extra);
  if (filters.route) query.set("route", filters.route);
  return `${path}?${query}`;
}

const calendarDay = (day: string) => `${day}T00:00:00Z`;

/* ── the numbers ─────────────────────────────────────────────────────────── */

/**
 * The numbers, without a box, each a link to the list that counts the same
 * thing: the jobs to triage, the "Prontas" column, the sends of the period
 * (also the base of the rate) and the agenda of the week, beside them.
 */
export async function FiguresSection({ scope, filters, labels, format }: SectionProps) {
  const words = labels.overview.figures;
  const result = await loadFigures(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;

  const { formatNumber, formatPercent } = format;
  const rate = responseRate(result.sent, result.replied);
  const sentHref = listHref("/admin/applications", filters, { sentFrom: scope.period.startDate });
  const figure = (key: string, value: number, label: string, href: string, hint?: string) => ({
    key,
    value: formatNumber(value),
    label,
    href,
    hint,
  });

  const before = [
    figure("toTriage", result.toTriage, words.toTriage, listHref("/admin/jobs", filters, { link: "triage" })),
    figure("ready", result.ready, words.ready, listHref("/admin/applications", filters, { column: "ready" })),
  ];
  const after = [
    figure("interviews", result.interviews, words.interviews, "#proximos-passos", words.interviewsHint),
    figure("sent", result.sent, words.sent, sentHref),
  ];

  return (
    <ul
      aria-label={labels.figures.label}
      className="grid grid-cols-2 items-end gap-x-6 gap-y-8 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)]"
    >
      {before.map(({ key, ...item }) => (
        <FigureLink key={key} {...item} />
      ))}
      <li className="col-span-2 sm:col-span-1" data-figure="rate">
        <Link href={sentHref} className="group flex flex-col items-center gap-1 text-center">
          {/* The number sits in the hollow of the half ring, clear of its ticks. */}
          <span className="relative block w-40">
            <Gauge rate={rate} className="w-full" />
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 font-text text-3xl leading-none font-[640]">
              {rate === null ? EMPTY : formatPercent(rate, 0)}
            </span>
          </span>
          <span className="admin-row-link pt-1 text-sm group-hover:decoration-2">{words.rate}</span>
          <span className="font-label text-xs text-muted-foreground">
            {rate === null
              ? words.rateNone
              : fill(words.rateOf, { replied: formatNumber(result.replied), sent: formatNumber(result.sent) })}
          </span>
        </Link>
      </li>
      {after.map(({ key, ...item }) => (
        <FigureLink key={key} {...item} />
      ))}
    </ul>
  );
}

/** A number and its name, which is a link to the list behind it (the beam under the name). */
function FigureLink({ value, label, href, hint }: { value: string; label: string; href: string; hint?: string }) {
  return (
    <li className="min-w-0">
      <Link href={href} className="group flex flex-col items-center gap-1 text-center">
        <span className="font-text text-4xl leading-none font-[640]">{value}</span>
        <span className="admin-row-link pt-1 text-sm group-hover:decoration-2">{label}</span>
        {hint && <span className="font-label text-xs text-muted-foreground">{hint}</span>}
      </Link>
    </li>
  );
}

/* ── sends and replies per week ──────────────────────────────────────────── */

export async function WeeklySection({ scope, filters, labels, format, titleId }: SectionProps & { titleId: string }) {
  const words = labels.overview.weekly;
  const result = await loadWeekly(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;

  const { formatDate, formatNumber, formatShortDate } = format;
  const weeks = scope.period.weeks;
  const { sends, replies } = result;
  return (
    <LineChart
      titleId={titleId}
      categories={weeks.map((week) => formatShortDate(calendarDay(week)))}
      series={[
        { name: words.sends, values: sends },
        { name: words.replies, values: replies },
      ]}
      readouts={weeks.map((week, i) =>
        fill(words.readout, {
          date: formatDate(calendarDay(week)),
          sends: counted(words.sendsCount, sends[i], formatNumber(sends[i])),
          replies: counted(words.repliesCount, replies[i], formatNumber(replies[i])),
        }),
      )}
      table={{
        headers: [words.week, words.sends, words.replies],
        rows: weeks.map((week, i) => [formatDate(calendarDay(week)), formatNumber(sends[i]), formatNumber(replies[i])]),
      }}
      empty={words.empty}
      words={chartWords(labels, words.keys)}
    />
  );
}

/* ── how far they got ────────────────────────────────────────────────────── */

export async function ReachSection({ scope, filters, labels, format, titleId }: SectionProps & { titleId: string }) {
  const words = labels.overview.reach;
  const result = await loadReach(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;

  const { formatNumber, formatPercent } = format;
  const { stage: stageWords } = labels.vocab;
  const conversion = (value: number | null) => (value === null ? EMPTY : formatPercent(value, 0));
  const rows = result.total === 0 ? [] : result.rows;
  return (
    <BarChart
      titleId={titleId}
      rows={rows.map((row, i) => ({
        key: row.stage,
        label: <StageLabel stage={row.stage} words={labels.vocab} />,
        value: row.reached,
        note: i === 0 ? formatNumber(row.reached) : `${formatNumber(row.reached)} · ${conversion(row.conversion)}`,
      }))}
      readouts={rows.map((row, i) => {
        const reached = counted(words.reachedCount, row.reached, formatNumber(row.reached));
        return i === 0
          ? fill(words.readoutTop, { stage: stageWords[row.stage], reached })
          : fill(words.readout, { stage: stageWords[row.stage], reached, conversion: conversion(row.conversion) });
      })}
      table={{
        headers: [words.stage, words.reached, words.conversion],
        rows: rows.map((row) => [stageWords[row.stage], formatNumber(row.reached), conversion(row.conversion)]),
      }}
      empty={words.empty}
      words={chartWords(labels, words.keys)}
    />
  );
}

/* ── questions to the assistant ──────────────────────────────────────────── */

/**
 * The questions have no route: they are not of an application. With a route
 * chosen, the section says so and offers every route, instead of showing
 * numbers the route did not cut.
 */
export async function AssistantSection({ scope, filters, labels, format, titleId }: SectionProps & { titleId: string }) {
  const words = labels.overview.assistant;
  if (filters.route) {
    return (
      <div className="space-y-3">
        <p className="max-w-[60ch] text-foreground">{words.noRoute}</p>
        <Button asChild variant="outline">
          <Link href={overviewHref({ ...filters, route: "" })} scroll={false}>
            {words.allRoutes}
          </Link>
        </Button>
      </div>
    );
  }
  const result = await loadAssistant(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;

  const { formatDate, formatNumber, formatShortDate } = format;
  const days = scope.period.days;
  return (
    <ColumnChart
      titleId={titleId}
      categories={days.map((day) => formatShortDate(calendarDay(day)))}
      values={result.perDay}
      readouts={days.map((day, i) =>
        fill(words.readout, {
          date: formatDate(calendarDay(day)),
          questions: counted(words.questionsCount, result.perDay[i], formatNumber(result.perDay[i])),
        }),
      )}
      table={{
        headers: [words.day, words.questions],
        rows: days.map((day, i) => [formatDate(calendarDay(day)), formatNumber(result.perDay[i])]),
      }}
      empty={words.empty}
      words={chartWords(labels, words.keys)}
    />
  );
}

/* ── what needs Marco today ──────────────────────────────────────────────── */

type TodayEntry = {
  key: string;
  application: ApplicationRef;
  detail: ReactNode;
  action?: ReactNode;
};

/**
 * What depends on Marco, each with the way to solve it: the dossier, and for an
 * appointment Google has not received, trying again right here. Four sources,
 * each cut to a few, with how many more there are.
 */
export async function TodaySection({ scope, filters, labels, format }: SectionProps) {
  const words = labels.overview.today;
  const result = await loadToday(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;

  const { formatTime, formatWeekday } = format;
  const kind = (value: string) => labels.vocab.interviewKind[value as keyof AdminDictionary["vocab"]["interviewKind"]] ?? value;
  const when = (value: string, at: Date | null) =>
    at
      ? fill(words.interview, { kind: kind(value), day: formatWeekday(at), time: formatTime(at) })
      : fill(words.noDate, { kind: kind(value) });

  const groups: { key: keyof typeof words.kinds; icon: ReactNode; total: number; entries: TodayEntry[]; more?: string }[] = [
    {
      key: "calendar",
      icon: <CalendarX2 aria-hidden="true" className="size-5 text-warn" />,
      total: result.calendar.total,
      entries: result.calendar.items.map((item) => ({
        key: `calendar:${item.interviewId}`,
        application: item.application,
        detail: (
          <>
            <span className="block">
              {when(item.kind, item.at)} · {words.pending[item.action]}
            </span>
            {item.reason && (
              <Untranslated className="block text-muted-foreground">{item.reason}</Untranslated>
            )}
          </>
        ),
        action: (
          <RetryPending
            interviewId={item.interviewId}
            words={{
              retry: words.retry,
              retryFor: fill(words.retryFor, { name: item.application.name }),
              retrying: words.retrying,
            }}
          />
        ),
      })),
    },
    {
      key: "prep",
      icon: <NotebookPen aria-hidden="true" className="size-5 text-beam-2" />,
      total: result.prep.total,
      entries: result.prep.items.map((item) => ({
        key: `prep:${item.interviewId}`,
        application: item.application,
        detail: when(item.kind, item.at),
      })),
    },
    {
      key: "ready",
      icon: <Send aria-hidden="true" className="size-5 text-ok" />,
      total: result.ready.total,
      entries: result.ready.items.map((item) => ({
        key: `ready:${item.application.id}`,
        application: item.application,
        detail: <StageLabel stage={item.application.stage} words={labels.vocab} />,
      })),
      more: listHref("/admin/applications", filters, { column: "ready" }),
    },
    {
      key: "followUp",
      icon: <ListChecks aria-hidden="true" className="size-5 text-ink-3" />,
      total: result.followUp.total,
      entries: result.followUp.items.map((item) => ({
        key: `followUp:${item.application.id}`,
        application: item.application,
        detail: item.note,
      })),
    },
  ];
  const shown = groups.filter((group) => group.total > 0);

  if (shown.length === 0) {
    return (
      <p data-today="clear" className="flex items-center gap-3 text-foreground">
        <CalendarClock aria-hidden="true" className="size-5 shrink-0 text-ok" />
        {words.clear}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {shown.map((group) => (
        <section key={group.key} aria-labelledby={`today-${group.key}`} className="space-y-2" data-today={group.key}>
          <h3 id={`today-${group.key}`} className="flex items-center gap-2 font-text text-base font-[560]">
            {group.icon}
            {words.kinds[group.key]}
            <span className="font-label text-sm font-normal text-muted-foreground">({group.total})</span>
          </h3>
          <ul className="divide-y divide-border">
            {group.entries.map((entry) => (
              <li key={entry.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <Link href={dossierHref(entry.application)} className="admin-row-link wrap-anywhere">
                    {entry.application.name}
                  </Link>
                  {entry.application.role && <span className="text-muted-foreground"> · {entry.application.role}</span>}
                  <div className="text-sm wrap-anywhere">{entry.detail}</div>
                </div>
                {entry.action}
              </li>
            ))}
          </ul>
          {group.total > group.entries.length && (
            <p className="text-sm text-muted-foreground">
              {group.more ? (
                <Link href={group.more} className="admin-row-link font-normal">
                  {counted(words.more, group.total - group.entries.length)} · {words.seeReady}
                </Link>
              ) : (
                counted(words.more, group.total - group.entries.length)
              )}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
