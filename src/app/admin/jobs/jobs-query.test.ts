import { describe, expect, it, vi } from "vitest";

/**
 * "A triar", the queue the overview counts as "Vagas a triar" and opens the
 * list of jobs with: outside the funnel, and eliminated by no scan.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ dbConfigured: false, db: {} }));

const { buildJobWhere, parseJobFilters, EMPTY_JOB_FILTERS } = await import("./jobs-query");

describe("the jobs to triage", () => {
  it("are outside the funnel and not eliminated by the radar", () => {
    expect(parseJobFilters({ link: "triage" }).link).toBe("triage");
    expect(buildJobWhere({ ...EMPTY_JOB_FILTERS, link: "triage" })).toEqual({
      AND: [{ applications: { none: {} } }, { radarHits: { none: { verdict: "eliminated" } } }],
    });
  });

  it("are cut by the route like every other job", () => {
    expect(buildJobWhere({ ...EMPTY_JOB_FILTERS, link: "triage", route: "remote_b2b" })).toEqual({
      AND: [
        { sponsorship: { in: ["not_applicable_b2b"] } },
        { applications: { none: {} } },
        { radarHits: { none: { verdict: "eliminated" } } },
      ],
    });
  });
});
