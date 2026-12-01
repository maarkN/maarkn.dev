import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { createFakeGoogle, type FakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * Disconnecting revokes at Google and deletes the token; an access revoked
 * from the Google account leads to "connect again", and the interviews stay.
 */

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));

const { disconnect, readConnection, openSession, forgetAccessToken, CalendarNotReady, RECONNECT_SCOPES } = await import(
  "@/lib/google-calendar/session"
);
const { readAgendaWeek } = await import("@/lib/google-calendar/agenda");
const { configure, connect } = await import("@/lib/google-calendar/test/harness");

let db: FakeDb;
let google: FakeGoogle;
let key: Buffer;

beforeEach(async () => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  google = createFakeGoogle({
    calendars: [{ id: "marco@example.com", summary: "marco@example.com", accessRole: "owner", primary: true }],
  });
  key = configure();
  vi.stubGlobal("fetch", google.fetch);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await connect(google, key)).toBe("connected");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("disconnecting", () => {
  it("revokes the grant at Google, with the token in the body, and deletes it here", async () => {
    expect(await disconnect()).toEqual({ revoked: true });
    const revoke = google.requests.filter((request) => request.url.pathname === "/revoke").at(-1)!;
    expect(revoke.method).toBe("POST");
    expect(revoke.form?.get("token")).toBe(google.issued.refreshToken);
    expect(revoke.url.search).toBe("");
    expect(db.rows.googleCalendarConnection()).toHaveLength(0);
    expect((await readConnection()).status).toBe("disconnected");
    // The token no longer works at Google either.
    await expect(openSession()).rejects.toBeInstanceOf(CalendarNotReady);
  });

  it("deletes the token here even when Google does not answer, and says so", async () => {
    google.fail("revoke", 503, {}, 5);
    expect(await disconnect()).toEqual({ revoked: false });
    expect(db.rows.googleCalendarConnection()).toHaveLength(0);
  });

  it("after a revocation at Google, still counts as revoked", async () => {
    google.revokeFromGoogle();
    await expect(openSession()).rejects.toBeInstanceOf(CalendarNotReady);
    expect(await disconnect()).toEqual({ revoked: true });
  });
});

describe("an access revoked at the Google account", () => {
  it("asks to connect again and forgets the useless token", async () => {
    google.revokeFromGoogle();
    const err = await openSession().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CalendarNotReady);
    expect((err as InstanceType<typeof CalendarNotReady>).status).toBe("reconnect");
    const state = await readConnection();
    expect(state.status).toBe("reconnect");
    expect(state.status === "reconnect" && state.accountEmail).toBe("marco@example.com");
    expect(db.rows.googleCalendarConnection()[0]!.refreshTokenCipher).toBeNull();
  });

  it("keeps the interviews visible in the week", async () => {
    const app = await db.application.create({ data: { folderName: "acme--engineer" } });
    await db.interview.create({
      data: { applicationId: app.id, kind: "technical", status: "scheduled", scheduledAt: new Date("2026-12-02T17:00:00Z") },
    });
    google.revokeFromGoogle();
    const week = await readAgendaWeek({ anchor: "2026-12-01" });
    expect(week.google).toMatchObject({ ok: false, reason: "reconnect" });
    expect(week.interviews).toHaveLength(1);
    expect(week.interviews[0]).toMatchObject({ folderName: "acme--engineer", status: "scheduled" });
  });

  it("is told apart from a key that changed", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_TOKEN_KEY", Buffer.alloc(32, 7).toString("base64"));
    const state = await readConnection();
    expect(state.status).toBe("reconnect");
    expect(state.status === "reconnect" && state.message).toMatch(/chave de cifra mudou/);
  });
});

describe("a connection granted with the scopes of before", () => {
  it("asks to connect again instead of being half used", async () => {
    // Read the list and write every calendar: what the app asked before `calendar.app.created`.
    await db.googleCalendarConnection.update({
      where: { id: "google" },
      data: {
        scopes: [
          "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
          "https://www.googleapis.com/auth/calendar.events",
        ],
      },
    });
    const state = await readConnection();
    expect(state).toMatchObject({ status: "reconnect", message: RECONNECT_SCOPES, accountEmail: "marco@example.com" });
    await expect(openSession()).rejects.toMatchObject({ status: "reconnect" });
    // Nothing was asked of Google, and the row stays for the screen to explain.
    expect(db.rows.googleCalendarConnection()).toHaveLength(1);
  });
});

describe("the time limit of the caller", () => {
  it("also holds for getting a new access token", async () => {
    forgetAccessToken();
    let tokenCalls = 0;
    // The token endpoint never answers; only the time limit ends the call.
    vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
      if (String(input).startsWith("https://oauth2.googleapis.com/token")) {
        tokenCalls += 1;
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      }
      return google.fetch(input, init);
    });
    const started = Date.now();
    await expect(openSession({ timeoutMs: 50, retries: 0 })).rejects.toMatchObject({ reason: "unavailable" });
    expect(tokenCalls).toBe(1);
    expect(Date.now() - started).toBeLessThan(1_000);
  }, 30_000);
});
