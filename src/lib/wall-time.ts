/**
 * Wall time in an IANA zone, without a library: `Intl` knows the offset of any
 * zone at any instant, and that is all the week and the forms of the
 * backoffice need. Pure, so the server and the tests share it.
 *
 * A `datetime-local` field gives "2026-12-01T14:30", with no zone. The
 * backoffice reads it in the configured zone (`@/lib/admin/time-zone`), on the
 * server, never in the browser's: the two can differ, and a date that moved by
 * the browser's offset is the bug A5 of `src/app/admin/AGENTS.md` describes.
 */

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = partsFormatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, fmt);
  }
  return fmt;
}

/** Whether `Intl` knows the zone. */
export function isTimeZone(value: string): boolean {
  try {
    partsFormatter(value);
    return true;
  } catch {
    return false;
  }
}

/** Local wall time minus UTC, in ms, at `instant`. */
function offsetAt(instant: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(new Date(instant))) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const wall = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
  return wall - Math.floor(instant / 1000) * 1000;
}

/** The instant whose wall time in `timeZone` is `wall` (ms of a UTC date that holds the wall time). */
function instantOfWall(wall: number, timeZone: string): Date {
  let guess = wall - offsetAt(wall, timeZone);
  // Near a change of offset the first guess reads the wrong side of it.
  const second = wall - offsetAt(guess, timeZone);
  if (second !== guess) guess = second;
  return new Date(guess);
}

/** `YYYY-MM-DD` as seen in `timeZone` at `instant`. */
export function localDate(instant: Date, timeZone: string): string {
  const shifted = new Date(instant.getTime() + offsetAt(instant.getTime(), timeZone));
  return shifted.toISOString().slice(0, 10);
}

/** `YYYY-MM-DDTHH:mm` as seen in `timeZone` at `instant`: the value of a `datetime-local`. */
export function localDateTime(instant: Date, timeZone: string): string {
  const shifted = new Date(instant.getTime() + offsetAt(instant.getTime(), timeZone));
  return shifted.toISOString().slice(0, 16);
}

/** Minutes since midnight, as seen in `timeZone` at `instant`. */
export function localMinutes(instant: Date, timeZone: string): number {
  const shifted = new Date(instant.getTime() + offsetAt(instant.getTime(), timeZone));
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** The instant of midnight of `date` (`YYYY-MM-DD`) in `timeZone`. */
export function zonedMidnight(date: string, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return instantOfWall(Date.UTC(y, m - 1, d), timeZone);
}

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * The instant of a `datetime-local` value read in `timeZone`, or null when it
 * is not one (or names a day that does not exist, such as 2026-02-30).
 */
export function zonedDateTime(value: string, timeZone: string): Date | null {
  const match = LOCAL_DATE_TIME.exec(value.trim());
  if (!match) return null;
  const [y, mo, d, h, mi] = match.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || h > 23 || mi > 59) return null;
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const check = new Date(wall);
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return instantOfWall(wall, timeZone);
}

/** `YYYY-MM-DD` plus `days`. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
