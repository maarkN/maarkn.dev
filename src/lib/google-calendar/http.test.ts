import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { getEvent, listCalendars, listEvents } from "@/lib/google-calendar/api";
import { backoffMs, GoogleApiError, googleRequest, type FetchLike } from "@/lib/google-calendar/http";
import { refreshAccessToken } from "@/lib/google-calendar/oauth";
import { calendarListSchema, eventSchema } from "@/lib/google-calendar/schemas";

/**
 * The client against recorded responses of Google (`./test/recorded`, the
 * shapes the API documents, with made-up content): what is retried, what is
 * not, what comes out as an error, and that nothing of the request leaks into
 * that error.
 */

const recorded = (name: string): string =>
  readFileSync(join(import.meta.dirname, "test", "recorded", `${name}.json`), "utf8");

type Step = { status: number; body?: string; headers?: Record<string, string> } | "network";

/** A fetch that answers the steps in order and keeps what it was asked. */
function replay(...steps: Step[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch: FetchLike = async (url, init = {}) => {
    calls.push({ url, init });
    const step = steps[Math.min(calls.length - 1, steps.length - 1)]!;
    if (step === "network") throw new TypeError(`fetch failed for ${url}`);
    return new Response(step.status === 204 || step.status === 304 ? null : (step.body ?? "{}"), {
      status: step.status,
      headers: { "content-type": "application/json", ...step.headers },
    });
  };
  return { fetch, calls };
}

const noSleep = vi.fn(async () => {});
const accessToken = `test-access-${"z".repeat(30)}`;

async function failure(promise: Promise<unknown>): Promise<GoogleApiError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(GoogleApiError);
    return err as GoogleApiError;
  }
  throw new Error("expected a failure");
}

describe("a successful answer", () => {
  it("is read through its schema: the calendar list", async () => {
    const { fetch, calls } = replay({ status: 200, body: recorded("calendar-list") });
    const calendars = await listCalendars({ accessToken, fetch });
    expect(calendars.map((entry) => entry.id)).toEqual([
      "marco@example.com",
      "c_personal0000000000000000@group.calendar.google.com",
      "pt.brazilian#holiday@group.v.calendar.google.com",
    ]);
    expect(calendars[0]).toMatchObject({ primary: true, accessRole: "owner", timeZone: "America/Sao_Paulo" });
    // Fields this app does not read are not carried along.
    expect(calendars[0]).not.toHaveProperty("defaultReminders");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${accessToken}`);
  });

  it("is read through its schema: a week of compromissos", async () => {
    const { fetch } = replay({ status: 200, body: recorded("events-week") });
    const events = await listEvents(
      { accessToken, fetch },
      {
        calendarId: "marco@example.com",
        timeMin: new Date("2026-11-30T03:00:00Z"),
        timeMax: new Date("2026-12-07T03:00:00Z"),
        timeZone: "America/Sao_Paulo",
      },
    );
    expect(events).toHaveLength(4);
    expect(events[1]).toMatchObject({ recurringEventId: "standup0000000000" });
    expect(events[3]!.start).toEqual({ date: "2026-12-05" });
  });

  it("refuses a body that does not have the shape", async () => {
    const { fetch } = replay({ status: 200, body: JSON.stringify({ items: [{ summary: "no id" }] }) });
    const err = await failure(listCalendars({ accessToken, fetch }));
    expect(err.reason).toBe("invalid_response");
  });

  it("refuses a body that is not JSON", async () => {
    const { fetch } = replay({ status: 200, body: "<html>proxy error</html>" });
    expect((await failure(googleRequest({ url: "https://www.googleapis.com/x", schema: eventSchema, fetch }))).reason).toBe(
      "invalid_response",
    );
  });

  it("is a 304 when the version mark did not change", async () => {
    const { fetch, calls } = replay({ status: 304 });
    const lookup = await getEvent({ accessToken, fetch }, "cal", "evt", '"3500000000000000"');
    expect(lookup).toEqual({ found: false, reason: "not_modified" });
    expect((calls[0]!.init.headers as Record<string, string>)["if-none-match"]).toBe('"3500000000000000"');
  });
});

describe("a failure", () => {
  it("401 is not retried: the caller refreshes the token", async () => {
    const { fetch, calls } = replay({ status: 401, body: recorded("error-401") });
    const err = await failure(listCalendars({ accessToken, fetch }));
    expect(err).toMatchObject({ reason: "unauthorized", status: 401, code: "authError" });
    expect(calls).toHaveLength(1);
  });

  it("403 for missing permission is not retried", async () => {
    const { fetch, calls } = replay({ status: 403, body: recorded("error-403-insufficient") });
    const err = await failure(
      googleRequest({ url: "https://www.googleapis.com/calendar/v3/calendars", method: "POST", schema: calendarListSchema, fetch, sleep: noSleep }),
    );
    expect(err).toMatchObject({ reason: "forbidden", status: 403, code: "insufficientPermissions" });
    expect(err.retryable).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("403 for quota is retried, and succeeds when Google recovers", async () => {
    const { fetch, calls } = replay(
      { status: 403, body: recorded("error-403-rate") },
      { status: 200, body: recorded("calendar-list") },
    );
    const result = await googleRequest({ url: "https://www.googleapis.com/x", schema: calendarListSchema, fetch, sleep: noSleep });
    expect(result.notModified).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it("429 waits what Retry-After asks, within a cap", async () => {
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
    const { fetch, calls } = replay(
      { status: 429, body: recorded("error-429"), headers: { "retry-after": "2" } },
      { status: 200, body: recorded("calendar-list") },
    );
    await googleRequest({ url: "https://www.googleapis.com/x", schema: calendarListSchema, fetch, sleep });
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(calls).toHaveLength(2);
    expect(backoffMs(0, "120")).toBe(4000);
  });

  it("5xx is retried with growing waits, then gives up as unavailable", async () => {
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
    const { fetch, calls } = replay(
      { status: 500, body: recorded("error-500") },
      { status: 503, body: recorded("error-503") },
      { status: 503, body: recorded("error-503") },
    );
    const err = await failure(googleRequest({ url: "https://www.googleapis.com/x", schema: calendarListSchema, fetch, sleep, retries: 2 }));
    expect(err).toMatchObject({ reason: "unavailable", status: 503 });
    expect(err.retryable).toBe(true);
    expect(calls).toHaveLength(3);
    const waits = sleep.mock.calls.map(([ms]) => ms);
    expect(waits).toHaveLength(2);
    expect(waits[1]!).toBeGreaterThan(waits[0]!);
  });

  it("a network failure is retried and never carries the URL", async () => {
    const { fetch, calls } = replay("network", "network");
    const err = await failure(
      googleRequest({ url: "https://oauth2.googleapis.com/revoke", method: "POST", form: { token: accessToken }, schema: calendarListSchema, fetch, sleep: noSleep, retries: 1 }),
    );
    expect(err.reason).toBe("unavailable");
    expect(calls).toHaveLength(2);
    expect(`${err.message} ${JSON.stringify(err)} ${String(err.stack)}`).not.toContain(accessToken);
  });

  it("the time limit ends a request that does not answer", async () => {
    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "TimeoutError")));
      });
    const started = Date.now();
    const err = await failure(
      googleRequest({ url: "https://www.googleapis.com/x", schema: calendarListSchema, fetch: hanging, timeoutMs: 30, retries: 1, sleep: noSleep }),
    );
    expect(err.reason).toBe("unavailable");
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("404 and 410 of a compromisso mean it is gone", async () => {
    for (const name of ["error-404", "error-410"]) {
      const status = name === "error-404" ? 404 : 410;
      const { fetch } = replay({ status, body: recorded(name) });
      expect(await getEvent({ accessToken, fetch }, "cal", "evt")).toEqual({ found: false, reason: "gone" });
    }
  });

  it("invalid_grant on refresh means the access was revoked, and the token stays out of the error", async () => {
    const refreshToken = `test-refresh-${"q".repeat(30)}`;
    const { fetch, calls } = replay({ status: 400, body: recorded("error-invalid-grant") });
    const err = await failure(refreshAccessToken({ clientId: "id", clientSecret: "secret", refreshToken, fetch }));
    expect(err.reason).toBe("invalid_grant");
    expect(calls).toHaveLength(1);
    // In the body, never in the address.
    expect(calls[0]!.url).not.toContain(refreshToken);
    expect(String(calls[0]!.init.body)).toContain("grant_type=refresh_token");
    expect(`${err.message} ${JSON.stringify(err)}`).not.toContain(refreshToken);
  });
});
