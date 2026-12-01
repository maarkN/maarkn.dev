import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FetchLike } from "@/lib/google-calendar/http";
import { localDate, normalizeEvent, readWeekEvents, weekRange, zonedMidnight } from "@/lib/google-calendar/week";
import { eventListSchema } from "@/lib/google-calendar/schemas";

/**
 * The week in a time zone, all-day compromissos and recurring ones expanded
 * into their instances, against the recorded week in `./test/recorded`.
 */

const recordedWeek = readFileSync(join(import.meta.dirname, "test", "recorded", "events-week.json"), "utf8");

describe("the week", () => {
  it("goes from Monday to Monday at midnight, in São Paulo", () => {
    const range = weekRange("2026-12-03", "America/Sao_Paulo");
    expect(range.startDate).toBe("2026-11-30");
    expect(range.endDate).toBe("2026-12-07");
    expect(range.start.toISOString()).toBe("2026-11-30T03:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-07T03:00:00.000Z");
  });

  it("takes the day as seen in the zone, not in UTC", () => {
    // Sunday 23:30 in São Paulo is already Monday in UTC.
    const sundayNight = new Date("2026-12-07T02:30:00Z");
    expect(localDate(sundayNight, "America/Sao_Paulo")).toBe("2026-12-06");
    expect(weekRange(sundayNight, "America/Sao_Paulo").startDate).toBe("2026-11-30");
    expect(weekRange(sundayNight, "UTC").startDate).toBe("2026-12-07");
  });

  it("starts and ends at midnight when the offset changes inside it", () => {
    // Toronto leaves daylight time on 2026-11-01: the week is 7 days and an hour.
    const range = weekRange("2026-10-28", "America/Toronto");
    expect(range.start.toISOString()).toBe("2026-10-26T04:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-11-02T05:00:00.000Z");
    expect(zonedMidnight("2026-03-08", "America/Toronto").toISOString()).toBe("2026-03-08T05:00:00.000Z");
  });
});

describe("a compromisso of the week", () => {
  const [consulta, english1, english2, trip] = eventListSchema.parse(JSON.parse(recordedWeek)).items;
  const calendar = { id: "marco@example.com", name: "marco", isInterviews: false };

  it("timed: keeps the instant whatever offset Google wrote", () => {
    const item = normalizeEvent(consulta!, calendar, "America/Sao_Paulo")!;
    expect(item.allDay).toBe(false);
    expect(item.start.toISOString()).toBe("2026-12-01T12:00:00.000Z");
    expect(item.end.toISOString()).toBe("2026-12-01T13:00:00.000Z");
    expect(item.attendeeCount).toBe(2);
  });

  it("all day: the dates as Google writes them, and midnight in the week's zone", () => {
    const item = normalizeEvent(trip!, calendar, "America/Sao_Paulo")!;
    expect(item).toMatchObject({ allDay: true, startDate: "2026-12-05", endDate: "2026-12-07", free: true });
    expect(item.start.toISOString()).toBe("2026-12-05T03:00:00.000Z");
    expect(item.end.toISOString()).toBe("2026-12-07T03:00:00.000Z");
  });

  it("recurring: each instance is its own compromisso", () => {
    const first = normalizeEvent(english1!, calendar, "America/Sao_Paulo")!;
    const second = normalizeEvent(english2!, calendar, "America/Sao_Paulo")!;
    expect(first.recurring && second.recurring).toBe(true);
    expect(first.eventId).not.toBe(second.eventId);
    expect(second.start.toISOString()).toBe("2026-12-04T12:00:00.000Z");
  });

  it("cancelled or without a time: left out", () => {
    expect(normalizeEvent({ ...consulta!, status: "cancelled" }, calendar, "UTC")).toBeNull();
    expect(normalizeEvent({ ...consulta!, start: undefined }, calendar, "UTC")).toBeNull();
  });
});

describe("reading the week", () => {
  it("asks Google to expand recurrences, in the week's zone and window, and merges the calendars in order", async () => {
    const asked: URL[] = [];
    const fetch: FetchLike = async (url) => {
      const target = new URL(url);
      asked.push(target);
      const body = target.pathname.includes("marco%40example.com") || target.pathname.includes("marco@example.com")
        ? recordedWeek
        : JSON.stringify({
            items: [
              {
                id: "intv1",
                etag: '"1"',
                status: "confirmed",
                summary: "Entrevista: Acme (Técnica)",
                start: { dateTime: "2026-12-01T09:30:00-03:00" },
                end: { dateTime: "2026-12-01T10:30:00-03:00" },
                extendedProperties: { private: { maarknInterviewId: "interview_1" } },
              },
            ],
          });
      return new Response(body, { status: 200 });
    };
    const range = weekRange("2026-12-01", "America/Sao_Paulo");
    const week = await readWeekEvents(
      { accessToken: "test-access", fetch },
      [
        { id: "marco@example.com", name: "marco", isInterviews: false },
        { id: "c_entrevistas", name: "Entrevistas", isInterviews: true },
      ],
      range,
    );
    for (const url of asked) {
      expect(url.searchParams.get("singleEvents")).toBe("true");
      expect(url.searchParams.get("orderBy")).toBe("startTime");
      expect(url.searchParams.get("timeZone")).toBe("America/Sao_Paulo");
      expect(url.searchParams.get("timeMin")).toBe("2026-11-30T03:00:00.000Z");
      expect(url.searchParams.get("timeMax")).toBe("2026-12-07T03:00:00.000Z");
    }
    expect(week.items.map((item) => item.eventId)).toEqual([
      "a1b2c3d4e5f6g7h8i9j0",
      "intv1",
      "standup0000000000_20261202T120000Z",
      "standup0000000000_20261204T120000Z",
      "trip00000000000000",
    ]);
    expect(week.items[1]).toMatchObject({ inInterviewsCalendar: true, interviewId: "interview_1" });
    expect(week.items[0]!.interviewId).toBeNull();
  });

  it("skips a calendar that is gone and names it; fails when Google is down", async () => {
    const gone: FetchLike = async (url) =>
      url.includes("c_removed")
        ? new Response(JSON.stringify({ error: { code: 404, errors: [{ reason: "notFound" }] } }), { status: 404 })
        : new Response(recordedWeek, { status: 200 });
    const range = weekRange("2026-12-01", "America/Sao_Paulo");
    const week = await readWeekEvents(
      { accessToken: "t", fetch: gone },
      [
        { id: "marco@example.com", name: "marco", isInterviews: false },
        { id: "c_removed", name: "Old", isInterviews: false },
      ],
      range,
    );
    expect(week.skipped).toEqual([{ id: "c_removed", name: "Old" }]);
    expect(week.items).toHaveLength(4);

    const down: FetchLike = async () => new Response("{}", { status: 503 });
    await expect(
      readWeekEvents({ accessToken: "t", fetch: down, retries: 0 }, [{ id: "marco@example.com", name: "m", isInterviews: false }], range),
    ).rejects.toMatchObject({ reason: "unavailable" });
  });
});
