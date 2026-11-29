import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { createFakeGoogle, type FakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * The OAuth return, end to end on the in-memory database and the fake Google:
 * nothing is exchanged or stored unless the session, the sealed cookie and the
 * `state` agree; a refusal leaves nothing connected; and the refresh token is
 * stored sealed, and nowhere in the clear: not in the rows, not in the log.
 */

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({ db: {} as Record<string, unknown>, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => held.db[model as string] }),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => held.session }));

const { completeConnection } = await import("@/lib/google-calendar/connect");
const { GOOGLE_CALENDAR_SCOPES } = await import("@/lib/google-calendar/config");
const { readConnection } = await import("@/lib/google-calendar/session");
const { ADMIN, configure, connect, startedFlow } = await import("@/lib/google-calendar/test/harness");
const { GET } = await import("@/app/api/admin/google-calendar/callback/route");
const { NextRequest } = await import("next/server");

const APP_ENTREVISTAS = "c_entrevistas@group.calendar.google.com";

let db: FakeDb;
let google: FakeGoogle;
let key: Buffer;
let logged: string[];

beforeEach(() => {
  db = createFakeDb();
  held.db = db as unknown as Record<string, unknown>;
  held.session = { user: { email: ADMIN } };
  google = createFakeGoogle({
    calendars: [
      { id: "marco@example.com", summary: "marco@example.com", accessRole: "owner", primary: true },
      // Made by hand: the app does not write in it, so it does not adopt it.
      { id: "c_by_hand@group.calendar.google.com", summary: "Entrevistas", accessRole: "owner" },
    ],
    appCalendarIds: [APP_ENTREVISTAS],
  });
  key = configure();
  logged = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg) ?? String(arg))).join(" "));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const exchanged = () => google.requests.filter((request) => request.url.pathname === "/token");
const rows = () => db.rows.googleCalendarConnection();

describe("a return that is not ours", () => {
  it("with another state: nothing is exchanged and nothing is stored", async () => {
    const { cookie } = startedFlow(key);
    const params = new URLSearchParams({ state: "forged-state-from-an-attacker", code: google.issued.code });
    expect(await completeConnection({ sessionUser: ADMIN, cookie, params, fetch: google.fetch })).toBe("invalid_state");
    expect(exchanged()).toHaveLength(0);
    expect(rows()).toHaveLength(0);
  });

  it("without the cookie (another browser): refused", async () => {
    const { state } = startedFlow(key);
    const params = new URLSearchParams({ state, code: google.issued.code });
    expect(await completeConnection({ sessionUser: ADMIN, cookie: undefined, params, fetch: google.fetch })).toBe("invalid_state");
    expect(exchanged()).toHaveLength(0);
  });

  it("started by another session: refused", async () => {
    const { state, cookie } = startedFlow(key, { user: "someone-else@example.com" });
    const params = new URLSearchParams({ state, code: google.issued.code });
    expect(await completeConnection({ sessionUser: ADMIN, cookie, params, fetch: google.fetch })).toBe("invalid_state");
    expect(rows()).toHaveLength(0);
  });

  it("without the backoffice session, even with the right cookie and state: nothing is exchanged and nothing is stored", async () => {
    const { state, cookie } = startedFlow(key);
    const params = new URLSearchParams({ state, code: google.issued.code });
    expect(await completeConnection({ sessionUser: null, cookie, params, fetch: google.fetch })).toBe("login");
    expect(google.requests).toHaveLength(0);
    expect(rows()).toHaveLength(0);
  });

  it("without the backoffice session: the route sends to the login and asks Google nothing", async () => {
    held.session = null;
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { state, cookie } = startedFlow(key);
    const request = new NextRequest(
      `https://backoffice.example/api/admin/google-calendar/callback?state=${state}&code=${google.issued.code}`,
      { headers: { cookie: `gcal_oauth=${cookie}` } },
    );
    const response = await GET(request);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/admin/login");
    // The single-use cookie goes away too.
    expect(response.headers.get("set-cookie")).toMatch(/gcal_oauth=;.*Max-Age=0/i);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});

describe("consent refused at Google", () => {
  it("comes back to settings with the explanation, and nothing is connected", async () => {
    const { state, cookie } = startedFlow(key);
    const params = new URLSearchParams({ state, error: "access_denied" });
    expect(await completeConnection({ sessionUser: ADMIN, cookie, params, fetch: google.fetch })).toBe("denied");
    expect(exchanged()).toHaveLength(0);
    expect(rows()).toHaveLength(0);
    expect((await readConnection()).status).toBe("disconnected");
  });

  it("through the route, lands on the explanation", async () => {
    vi.stubGlobal("fetch", google.fetch);
    const { state, cookie } = startedFlow(key);
    const request = new NextRequest(
      `https://backoffice.example/api/admin/google-calendar/callback?state=${state}&error=access_denied`,
      { headers: { cookie: `gcal_oauth=${cookie}` } },
    );
    const response = await GET(request);
    expect(response.headers.get("location")).toBe("/admin/settings?google=denied");
    vi.unstubAllGlobals();
  });

  it("a partial grant is handed back to Google, and nothing is connected", async () => {
    google.setGrantedScope("https://www.googleapis.com/auth/calendar.calendarlist.readonly");
    expect(await connect(google, key)).toBe("scopes");
    expect(rows()).toHaveLength(0);
    const revoke = google.requests.find((request) => request.url.pathname === "/revoke");
    expect(revoke?.form?.get("token")).toBe(google.issued.refreshToken);
  });

  it("the grant of before (calendar.events, no calendar.app.created) is not enough: handed back", async () => {
    google.setGrantedScope(
      "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    );
    expect(await connect(google, key)).toBe("scopes");
    expect(rows()).toHaveLength(0);
    expect(google.writes()).toHaveLength(0);
  });
});

describe("a connection", () => {
  it("stores the refresh token sealed, creates Entrevistas (not the one made by hand) and starts with the primary calendar", async () => {
    expect(await connect(google, key)).toBe("connected");
    const [row] = rows();
    expect(row).toMatchObject({
      id: "google",
      accountEmail: "marco@example.com",
      interviewsCalendarId: APP_ENTREVISTAS,
      selectedCalendarIds: ["marco@example.com"],
      appOrigin: "https://backoffice.example",
    });
    expect(google.createdByApp(APP_ENTREVISTAS)).toBe(true);
    expect(row!.scopes).toEqual(expect.arrayContaining([...GOOGLE_CALENDAR_SCOPES]));
    expect(String(row!.refreshTokenCipher)).toMatch(/^gcm1\./);
    const exchange = exchanged()[0]!;
    expect(exchange.form?.get("code_verifier")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(exchange.form?.get("redirect_uri")).toBe("https://backoffice.example/api/admin/google-calendar/callback");
  });

  it("never has the token in the clear: not in the database, not in the log", async () => {
    await connect(google, key);
    const { refreshToken, accessToken } = google.issued;
    const everything = JSON.stringify(db.rows) + JSON.stringify(Object.fromEntries(Object.entries(db.rows).map(([k, f]) => [k, f()])));
    expect(everything).not.toContain(refreshToken);
    expect(everything).not.toContain(accessToken);
    expect(logged.join("\n")).not.toContain(refreshToken);
    expect(logged.join("\n")).not.toContain(accessToken);
    expect((await readConnection()).status).toBe("connected");
  });

  it("without the key, is unavailable instead of storing in the clear", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_TOKEN_KEY", "");
    const { state, cookie } = startedFlow(key);
    const params = new URLSearchParams({ state, code: google.issued.code });
    expect(await completeConnection({ sessionUser: ADMIN, cookie, params, fetch: google.fetch })).toBe("key_missing");
    expect(rows()).toHaveLength(0);
    expect(exchanged()).toHaveLength(0);
    expect((await readConnection()).status).toBe("key_missing");
  });

  it("connecting again (after a revocation) finds the Entrevistas it created, and creates none", async () => {
    expect(await connect(google, key)).toBe("connected");
    google.revokeFromGoogle();
    expect(await connect(google, key)).toBe("connected");
    expect(rows()[0]!.interviewsCalendarId).toBe(APP_ENTREVISTAS);
    expect(google.writes().filter((request) => request.url.pathname === "/calendar/v3/calendars")).toHaveLength(1);
  });

  it("when Google does not create Entrevistas, connects and says how to try again", async () => {
    google.fail("calendarInsert", 403, { error: { code: 403, errors: [{ reason: "insufficientPermissions" }] } }, 1);
    expect(await connect(google, key)).toBe("connected_no_interviews");
    expect(rows()[0]!.interviewsCalendarId).toBeNull();
  });
});
