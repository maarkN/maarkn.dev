import { addDays, localDate, localMinutes, zonedMidnight } from "@/lib/wall-time";

/**
 * Where each compromisso goes on the week of the backoffice (design of
 * `rebrand-11-admin-screens`: the agenda draws its own grid). Pure, so the
 * layout is tested with fixtures and the server sends the browser positions,
 * never instants to compute again in another zone.
 *
 * - Monday to Friday; Saturday or Sunday only when something is on it.
 * - An all-day compromisso goes in the band above the hours, on every day it
 *   covers.
 * - Timed ones are placed by their minutes in the configured zone. Those that
 *   overlap share the width of the day, one column each, so two at the same
 *   time are both visible and legible.
 * - One that crosses midnight shows on each day, clipped to it.
 * - The hours go from 07:00 to 21:00, and stretch to fit what is earlier or
 *   later.
 */

export type AgendaEntry = {
  /** Unique on the week: the compromisso, or the interview without one. */
  key: string;
  start: Date;
  end: Date;
  allDay: boolean;
  /** For all-day: `YYYY-MM-DD`, end exclusive. */
  startDate: string | null;
  endDate: string | null;
};

export type PlacedEntry<T> = {
  entry: T;
  /** Minutes from midnight of the day, clipped to it. */
  from: number;
  to: number;
  /** Its column among the ones it overlaps, from 0, and how many there are. */
  column: number;
  columns: number;
  /** It started the day before, or goes on into the next. */
  continuesBefore: boolean;
  continuesAfter: boolean;
};

export type AgendaDay<T> = {
  date: string;
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  allDay: T[];
  timed: PlacedEntry<T>[];
  today: boolean;
};

export type AgendaLayout<T> = {
  days: AgendaDay<T>[];
  /** The hours shown, in minutes from midnight: a multiple of 60. */
  firstMinute: number;
  lastMinute: number;
  /** Where "now" is, when the week holds today. */
  now: { date: string; minute: number } | null;
};

export const DEFAULT_FIRST_MINUTE = 7 * 60;
export const DEFAULT_LAST_MINUTE = 21 * 60;
const DAY = 24 * 60;

/** Puts overlapping intervals side by side: a cluster shares its width. */
function columns<T>(items: Omit<PlacedEntry<T>, "column" | "columns">[]): PlacedEntry<T>[] {
  const sorted = [...items].sort((a, b) => a.from - b.from || b.to - a.to);
  const placed: PlacedEntry<T>[] = [];
  let cluster: PlacedEntry<T>[] = [];
  let clusterEnd = -1;
  const close = () => {
    const width = Math.max(1, ...cluster.map((item) => item.column + 1));
    for (const item of cluster) item.columns = width;
    cluster = [];
  };
  for (const item of sorted) {
    if (item.from >= clusterEnd && cluster.length > 0) close();
    // The first column whose last item ended before this one starts.
    const taken = new Set(cluster.filter((other) => other.to > item.from).map((other) => other.column));
    let column = 0;
    while (taken.has(column)) column += 1;
    const next = { ...item, column, columns: 1 };
    cluster.push(next);
    placed.push(next);
    clusterEnd = Math.max(clusterEnd, item.to);
  }
  if (cluster.length > 0) close();
  return placed;
}

export function layoutWeek<T extends AgendaEntry>(args: {
  /** Monday, `YYYY-MM-DD`. */
  weekStart: string;
  timeZone: string;
  entries: T[];
  now: Date;
}): AgendaLayout<T> {
  const { weekStart, timeZone, entries, now } = args;
  const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const today = localDate(now, timeZone);

  const allDay = new Map<string, T[]>(dates.map((date) => [date, []]));
  const timed = new Map<string, Omit<PlacedEntry<T>, "column" | "columns">[]>(dates.map((date) => [date, []]));

  for (const entry of entries) {
    if (entry.allDay && entry.startDate && entry.endDate) {
      for (const date of dates) {
        if (date >= entry.startDate && date < entry.endDate) allDay.get(date)!.push(entry);
      }
      continue;
    }
    if (entry.end <= entry.start) continue;
    for (const date of dates) {
      const dayStart = zonedMidnight(date, timeZone);
      const dayEnd = zonedMidnight(addDays(date, 1), timeZone);
      if (entry.end <= dayStart || entry.start >= dayEnd) continue;
      const before = entry.start < dayStart;
      const after = entry.end > dayEnd;
      const from = before ? 0 : localMinutes(entry.start, timeZone);
      const to = after ? DAY : Math.max(from + 1, localMinutes(entry.end, timeZone) || DAY);
      timed.get(date)!.push({ entry, from, to, continuesBefore: before, continuesAfter: after });
    }
  }

  const days: AgendaDay<T>[] = dates
    .map((date, weekday) => ({
      date,
      weekday,
      allDay: allDay.get(date)!,
      timed: columns(timed.get(date)!),
      today: date === today,
    }))
    .filter((day) => day.weekday < 5 || day.allDay.length > 0 || day.timed.length > 0);

  const all = days.flatMap((day) => day.timed);
  const earliest = Math.min(DEFAULT_FIRST_MINUTE, ...all.map((item) => item.from));
  const latest = Math.max(DEFAULT_LAST_MINUTE, ...all.map((item) => item.to));
  const nowMinute = localMinutes(now, timeZone);

  return {
    days,
    firstMinute: Math.floor(earliest / 60) * 60,
    lastMinute: Math.min(DAY, Math.ceil(latest / 60) * 60),
    now: dates.includes(today) ? { date: today, minute: nowMinute } : null,
  };
}

/** The free slots of a day: half hours from the first to the last minute. */
export function slotsOf(firstMinute: number, lastMinute: number, step = 30): number[] {
  const out: number[] = [];
  for (let minute = firstMinute; minute < lastMinute; minute += step) out.push(minute);
  return out;
}

/** `09:30` for 570. */
export function clock(minute: number): string {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
