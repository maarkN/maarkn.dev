import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A read of the overview that fails says it failed (spec admin-overview,
 * "Banco indisponível"): every section gets `failed`, never a zero it did not
 * measure, and the log carries no data of the query.
 */

const held = vi.hoisted(() => ({ configured: true, fail: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/google-calendar/session", () => ({ readConnection: async () => ({ status: "disconnected" }) }));
vi.mock("@/lib/db", () => {
  const answer = async () => {
    if (held.fail) throw Object.assign(new Error("connect ECONNREFUSED salary 15000"), { code: "P1001" });
    return [];
  };
  const model = new Proxy({}, { get: () => answer });
  return {
    get dbConfigured() {
      return held.configured;
    },
    db: new Proxy({ $queryRaw: answer }, { get: (target, key) => (key === "$queryRaw" ? target.$queryRaw : model) }),
  };
});

const data = await import("./dashboard-data");
const { parseOverviewFilters } = await import("@/lib/admin/overview");

const scope = data.overviewScope(parseOverviewFilters({}), "America/Sao_Paulo", new Date("2026-12-01T15:00:00Z"));
const LOADERS = {
  figures: data.loadFigures,
  weekly: data.loadWeekly,
  reach: data.loadReach,
  assistant: data.loadAssistant,
  today: data.loadToday,
  agenda: data.loadAgenda,
  awaiting: data.loadAwaiting,
  happened: data.loadHappened,
};

beforeEach(() => {
  held.configured = true;
  held.fail = false;
});

describe("every section of the overview", () => {
  it.each(Object.entries(LOADERS))("%s says it failed without a database, instead of zeros", async (_name, load) => {
    held.configured = false;
    expect(await load(scope)).toEqual({ failed: true });
  });

  it.each(Object.entries(LOADERS))("%s says it failed when the database does not answer", async (name, load) => {
    held.fail = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await load(scope)).toEqual({ failed: true });
    expect(error).toHaveBeenCalledWith(`[admin] overview ${name} failed`, expect.anything());
    // The class and the code, never the message, which may carry what was queried.
    expect(JSON.stringify(error.mock.calls)).not.toContain("15000");
    error.mockRestore();
  });
});

describe("the scope of a request", () => {
  it("starts the period and the week at midnight of the configured zone", () => {
    expect(scope.period.weeks).toHaveLength(12);
    expect(scope.period.startDate).toBe("2026-09-14");
    expect(scope.periodStart.toISOString()).toBe("2026-09-14T03:00:00.000Z");
    expect(scope.todayStart.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(scope.week).toEqual({
      start: new Date("2026-11-30T03:00:00.000Z"),
      end: new Date("2026-12-07T03:00:00.000Z"),
    });
  });
});
