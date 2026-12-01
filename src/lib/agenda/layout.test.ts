import { describe, expect, it } from "vitest";
import { clock, layoutWeek, slotsOf, type AgendaEntry } from "./layout";

/**
 * The grid of the week (task 3.1 of rebrand-11-admin-screens), on fixtures: the
 * week of 30 November 2026 in São Paulo (UTC−3), Monday to Friday.
 */

const TZ = "America/Sao_Paulo";
const WEEK = "2026-11-30";

function timed(key: string, start: string, end: string): AgendaEntry {
  return { key, start: new Date(start), end: new Date(end), allDay: false, startDate: null, endDate: null };
}

function allDay(key: string, startDate: string, endDate: string): AgendaEntry {
  return { key, start: new Date(`${startDate}T03:00:00Z`), end: new Date(`${endDate}T03:00:00Z`), allDay: true, startDate, endDate };
}

const layout = (entries: AgendaEntry[], now = new Date("2026-12-02T13:15:00Z"), timeZone = TZ) =>
  layoutWeek({ weekStart: WEEK, timeZone, entries, now });

describe("the week", () => {
  it("goes Monday to Friday when the weekend is empty, with today and the time now", () => {
    const week = layout([]);
    expect(week.days.map((day) => day.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(week.days.find((day) => day.today)?.date).toBe("2026-12-02");
    // 13:15 UTC is 10:15 in São Paulo.
    expect(week.now).toEqual({ date: "2026-12-02", minute: 615 });
    expect([week.firstMinute, week.lastMinute]).toEqual([420, 1260]);
  });

  it("has no time now in another week", () => {
    expect(layout([], new Date("2026-12-20T12:00:00Z")).now).toBeNull();
  });

  it("shows Saturday when something is on it", () => {
    const week = layout([timed("sat", "2026-12-05T13:00:00Z", "2026-12-05T14:00:00Z")]);
    expect(week.days.map((day) => day.weekday)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("places a compromisso by its minutes in the configured zone", () => {
    const week = layout([timed("a", "2026-12-01T12:00:00Z", "2026-12-01T13:30:00Z")]);
    const tuesday = week.days[1];
    expect(tuesday.timed.map((item) => [item.entry.key, item.from, item.to, item.column, item.columns])).toEqual([
      ["a", 540, 630, 0, 1],
    ]);
    // The same instants in Lisbon (UTC+0) are three hours later on the wall.
    const lisbon = layout([timed("a", "2026-12-01T12:00:00Z", "2026-12-01T13:30:00Z")], undefined, "Europe/Lisbon");
    expect(lisbon.days[1].timed[0].from).toBe(720);
  });

  it("puts two simultaneous compromissos side by side, both visible", () => {
    const week = layout([
      timed("a", "2026-12-01T12:00:00Z", "2026-12-01T13:00:00Z"),
      timed("b", "2026-12-01T12:00:00Z", "2026-12-01T13:00:00Z"),
      timed("c", "2026-12-01T12:30:00Z", "2026-12-01T14:00:00Z"),
      timed("d", "2026-12-01T17:00:00Z", "2026-12-01T18:00:00Z"),
    ]);
    const cells = Object.fromEntries(week.days[1].timed.map((item) => [item.entry.key, [item.column, item.columns]]));
    // a, b and c overlap: three columns; d is alone afterwards.
    expect(cells).toEqual({ a: [0, 3], b: [1, 3], c: [2, 3], d: [0, 1] });
  });

  it("reuses a column freed inside a cluster", () => {
    const week = layout([
      timed("long", "2026-12-01T12:00:00Z", "2026-12-01T16:00:00Z"),
      timed("first", "2026-12-01T12:00:00Z", "2026-12-01T13:00:00Z"),
      timed("second", "2026-12-01T13:00:00Z", "2026-12-01T14:00:00Z"),
    ]);
    const cells = Object.fromEntries(week.days[1].timed.map((item) => [item.entry.key, [item.column, item.columns]]));
    expect(cells).toEqual({ long: [0, 2], first: [1, 2], second: [1, 2] });
  });

  it("puts an all-day compromisso in the band of each day it covers, and not in the hours", () => {
    const week = layout([allDay("trip", "2026-12-02", "2026-12-04")]);
    expect(week.days.map((day) => day.allDay.map((entry) => entry.key))).toEqual([[], [], ["trip"], ["trip"], []]);
    expect(week.days.every((day) => day.timed.length === 0)).toBe(true);
  });

  it("clips one that crosses midnight to each day, saying it goes on", () => {
    // 23:00 Thursday to 01:00 Friday in São Paulo.
    const week = layout([timed("late", "2026-12-04T02:00:00Z", "2026-12-04T04:00:00Z")]);
    const [thursday, friday] = [week.days[3], week.days[4]];
    expect(thursday.timed.map((item) => [item.from, item.to, item.continuesAfter])).toEqual([[1380, 1440, true]]);
    expect(friday.timed.map((item) => [item.from, item.to, item.continuesBefore])).toEqual([[0, 60, true]]);
    // The hours stretch to show both.
    expect([week.firstMinute, week.lastMinute]).toEqual([0, 1440]);
  });

  it("stretches the hours to an early compromisso, on the hour", () => {
    const week = layout([timed("early", "2026-12-01T09:30:00Z", "2026-12-01T10:00:00Z")]);
    expect(week.firstMinute).toBe(360);
  });
});

describe("the slots", () => {
  it("are half hours from the first to the last minute", () => {
    expect(slotsOf(420, 540).map(clock)).toEqual(["07:00", "07:30", "08:00", "08:30"]);
  });
});
