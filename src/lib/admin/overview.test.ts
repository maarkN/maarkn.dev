import { describe, expect, it } from "vitest";
import {
  DEFAULT_OVERVIEW_FILTERS,
  dailyCounts,
  overviewHref,
  parseOverviewFilters,
  periodOf,
  reachOf,
  responseRate,
  weeklyCounts,
} from "./overview";

/**
 * The arithmetic of the overview (spec admin-overview): the filters of the
 * address, the weeks and days of the period, the reply rate and the reach.
 */

describe("the filters of the address", () => {
  it("read the period and the route, and drop what is not one of them", () => {
    expect(parseOverviewFilters({ weeks: "6", route: "remote_b2b" })).toEqual({ weeks: 6, route: "remote_b2b" });
    expect(parseOverviewFilters({ weeks: "7", route: "' OR 1=1" })).toEqual(DEFAULT_OVERVIEW_FILTERS);
    expect(parseOverviewFilters({ weeks: ["12", "6"] })).toEqual({ weeks: 12, route: "" });
  });

  it("write the address back without the defaults", () => {
    expect(overviewHref(DEFAULT_OVERVIEW_FILTERS)).toBe("/admin");
    expect(overviewHref({ weeks: 6, route: "relocation" })).toBe("/admin?weeks=6&route=relocation");
    expect(overviewHref({ weeks: 12, route: "remote_b2b" })).toBe("/admin?route=remote_b2b");
  });
});

describe("the period", () => {
  // Tuesday, 1 December 2026.
  const period = periodOf("2026-12-01", 6);

  it("is whole weeks from Monday, the last one holding today", () => {
    expect(period.weeks).toEqual(["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(period.start.toISOString()).toBe("2026-10-26T00:00:00.000Z");
    expect(period.days[0]).toBe("2026-10-26");
    expect(period.days.at(-1)).toBe("2026-12-01");
    expect(period.days).toHaveLength(37);
  });

  it("starts on the same Monday when today is Sunday", () => {
    expect(periodOf("2026-12-06", 1).weeks).toEqual(["2026-11-30"]);
    expect(periodOf("2026-11-30", 1).weeks).toEqual(["2026-11-30"]);
  });

  it("puts each calendar date in its week, and the sum of the weeks is what the period holds", () => {
    const rows = [
      { at: new Date("2026-10-26T00:00:00Z"), count: 2 }, // the first Monday
      { at: new Date("2026-11-01T00:00:00Z"), count: 1 }, // the first Sunday
      { at: new Date("2026-11-02T00:00:00Z"), count: 3 },
      { at: new Date("2026-12-01T00:00:00Z"), count: 4 }, // today
      { at: new Date("2026-10-25T00:00:00Z"), count: 9 }, // before the period
      { at: new Date("2026-12-07T00:00:00Z"), count: 9 }, // after this week
      { at: null, count: 9 },
    ];
    const weeks = weeklyCounts(period, rows);
    expect(weeks).toEqual([3, 3, 0, 0, 0, 4]);
    expect(weeks.reduce((a, b) => a + b, 0)).toBe(10);
  });

  it("puts each day's count on its day, and nothing outside the period", () => {
    const days = dailyCounts(period, [
      { day: "2026-10-26", count: 5 },
      { day: "2026-12-01", count: 2 },
      { day: "2026-12-02", count: 7 },
    ]);
    expect(days[0]).toBe(5);
    expect(days.at(-1)).toBe(2);
    expect(days.reduce((a, b) => a + b, 0)).toBe(7);
  });
});

describe("the reply rate", () => {
  it("has no value without a send, instead of 0%", () => {
    expect(responseRate(0, 0)).toBeNull();
    expect(responseRate(20, 11)).toBeCloseTo(0.55);
    expect(responseRate(4, 0)).toBe(0);
  });
});

describe("how far they got", () => {
  const reached = (rows: ReturnType<typeof reachOf>, stage: string) => rows.find((row) => row.stage === stage)!;

  it("counts as sent only what proves it: a discarded application without a send is not one", () => {
    const rows = reachOf({ byStage: { skipped: 1, applied: 2 }, lostAfterReply: 0, lostAfterSend: 0 });
    expect(reached(rows, "radar").reached).toBe(3);
    expect(reached(rows, "applied").reached).toBe(2);
  });

  it("credits a closed application with what its dates prove, once", () => {
    // Two rejected: one with a reply, one only sent. One ghosted, never sent.
    const rows = reachOf({
      byStage: { rejected: 2, ghosted: 1, interview: 1 },
      lostAfterReply: 1,
      lostAfterSend: 1,
    });
    expect(reached(rows, "radar").reached).toBe(4);
    expect(reached(rows, "applied").reached).toBe(3);
    expect(reached(rows, "recruiter_contact").reached).toBe(2);
    expect(reached(rows, "interview").reached).toBe(1);
    expect(reached(rows, "offer").reached).toBe(0);
  });

  it("writes no conversion where the previous stage reached no one", () => {
    const rows = reachOf({ byStage: { radar: 2 }, lostAfterReply: 0, lostAfterSend: 0 });
    expect(rows[0].conversion).toBeNull();
    expect(reached(rows, "shortlisted")).toMatchObject({ reached: 0, conversion: 0 });
    expect(reached(rows, "package_drafting")).toMatchObject({ reached: 0, conversion: null });
    expect(rows.every((row) => row.stage !== "rejected")).toBe(true);
  });

  it("with no application at all, has no conversion anywhere", () => {
    const rows = reachOf({ byStage: {}, lostAfterReply: 0, lostAfterSend: 0 });
    expect(rows.every((row) => row.reached === 0 && row.conversion === null)).toBe(true);
  });
});
