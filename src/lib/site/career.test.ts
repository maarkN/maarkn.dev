import { describe, expect, it } from "vitest";
import { timeline, type TimelineEntry } from "@/lib/timeline";
import { experienceSpan, neighbours, parseMonth, timelineAxis } from "./career";

const NOW = new Date(Date.UTC(2026, 10, 30)); // Nov 2026

const entry = (slug: string, period: string): TimelineEntry => ({
  key: "imobitech",
  slug,
  company: slug,
  period,
  monogram: "XX",
  accent: { from: "#000000", to: "#ffffff" },
  tech: [],
});

describe("the span of an experience", () => {
  it("is read in months, both ends included", () => {
    expect(parseMonth("Apr 2026")).toBe(2026 * 12 + 3);
    expect(experienceSpan("Jan 2024 — Nov 2024", NOW)).toEqual({ start: 2024 * 12, end: 2024 * 12 + 10, open: false });
  });

  it("is open while it lasts, and ends this month", () => {
    expect(experienceSpan("Apr 2026 — Now", NOW)).toEqual({ start: 2026 * 12 + 3, end: 2026 * 12 + 10, open: true });
  });

  it("is open from this month when it has just begun", () => {
    expect(experienceSpan("Dec 2026 — Now", NOW)).toEqual({ start: 2026 * 12 + 11, end: 2026 * 12 + 11, open: true });
  });

  it("is nothing when it cannot be read, or ends before it starts", () => {
    expect(experienceSpan("2024", NOW)).toBeNull();
    expect(experienceSpan("Spring 2024 — Now", NOW)).toBeNull();
    expect(experienceSpan("May 2024 — Jan 2024", NOW)).toBeNull();
  });
});

describe("the timeline", () => {
  it("runs in whole years, from the first experience to now", () => {
    const axis = timelineAxis(timeline, NOW);
    expect([axis.from, axis.to]).toEqual([2020, 2026]);
    expect(axis.bars).toHaveLength(timeline.length);
  });

  it("puts two experiences at once one above the other", () => {
    const axis = timelineAxis(timeline, NOW);
    const lane = Object.fromEntries(axis.bars.map((bar) => [bar.slug, bar.lane]));
    // Volunteering at CollectPrime went on through Ecto, Sevencred and Nectar.
    for (const slug of ["ecto-digital-senior", "sevencred", "nectar-crm"]) {
      expect(lane[slug]).not.toBe(lane.collectprime);
    }
    // The consultancy goes on beside Imobitech.
    expect(lane.imobitech).not.toBe(lane["self-employed-freelance"]);
    expect(axis.lanes).toBe(3);
  });

  it("does not share a line between two experiences that share a month", () => {
    const axis = timelineAxis([entry("a", "Oct 2021 — Aug 2022"), entry("b", "Aug 2022 — Jan 2024")], NOW);
    expect(axis.bars.map((bar) => bar.lane)).toEqual([0, 1]);
  });

  it("uses one line for experiences one after the other", () => {
    const axis = timelineAxis([entry("a", "Feb 2020 — Jan 2021"), entry("b", "Feb 2021 — Jun 2021")], NOW);
    expect(axis.bars.map((bar) => bar.lane)).toEqual([0, 0]);
    expect(axis.lanes).toBe(1);
  });

  it("draws an open experience to the end of this month", () => {
    const axis = timelineAxis([entry("a", "Jan 2026 — Now")], NOW);
    const [bar] = axis.bars;
    expect(bar.open).toBe(true);
    // Twelve months on the axis, eleven of them up to November.
    expect(bar.left).toBe(0);
    expect(bar.width).toBeCloseTo((11 / 12) * 100);
  });

  it("places every bar inside the axis", () => {
    for (const bar of timelineAxis(timeline, NOW).bars) {
      expect(bar.left).toBeGreaterThanOrEqual(0);
      expect(bar.left + bar.width).toBeLessThanOrEqual(100 + 1e-9);
      expect(bar.width).toBeGreaterThan(0);
    }
  });

  it("leaves out what it cannot read, and is empty without experiences", () => {
    expect(timelineAxis([entry("a", "someday")], NOW).bars).toEqual([]);
    expect(timelineAxis([], NOW)).toEqual({ from: 2026, to: 2026, lanes: 0, bars: [] });
  });
});

describe("the experiences on either side", () => {
  it("are the newer and the older one, in the order of the list", () => {
    expect(neighbours(timeline, "nectar-crm")).toMatchObject({
      newer: { slug: "self-employed-freelance" },
      older: { slug: "sevencred" },
    });
  });

  it("are none past the ends", () => {
    expect(neighbours(timeline, timeline[0].slug).newer).toBeNull();
    expect(neighbours(timeline, timeline.at(-1)!.slug).older).toBeNull();
    expect(neighbours(timeline, "nowhere")).toEqual({ newer: null, older: null });
  });
});
