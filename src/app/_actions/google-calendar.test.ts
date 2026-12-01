import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Every action of the connection starts with the session check (A2). With a
 * session, starting the connection seals the state in a cookie scoped to the
 * callback and returns Google's address; nothing is sent to Google here.
 */

vi.mock("server-only", () => ({}));
const held = vi.hoisted(() => ({
  session: null as unknown,
  cookies: [] as { name: string; value: string; options: Record<string, unknown> }[],
  settingsCalendars: vi.fn<(options?: { create?: boolean }) => Promise<Record<string, unknown>>>(async () => ({
    ok: true,
    calendars: [],
    interviewsCalendarId: null,
    interviewsStatus: "missing",
    interviewsMessage: "Procure de novo.",
  })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "maarkn.dev", "x-forwarded-proto": "https" }),
  cookies: async () => ({
    // The messages are written in the language of the request (A4).
    get: (name: string) => (name === "admin-locale" ? { name, value: "pt-BR" } : undefined),
    set: (name: string, value: string, options: Record<string, unknown>) => held.cookies.push({ name, value, options }),
  }),
}));
vi.mock("@/lib/auth", () => ({ auth: async () => held.session }));
vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: () => ({ findUnique: async () => null, upsert: async () => ({}) }) }),
}));
vi.mock("@/lib/google-calendar/agenda", () => ({ settingsCalendars: held.settingsCalendars }));

const actions = await import("@/app/_actions/google-calendar");

beforeEach(() => {
  held.session = null;
  held.cookies = [];
  held.settingsCalendars.mockClear();
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "test-client");
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "test-secret");
  vi.stubEnv("GOOGLE_CALENDAR_TOKEN_KEY", randomBytes(32).toString("base64"));
});

afterEach(() => vi.unstubAllEnvs());

describe("the connection actions", () => {
  it("send to the login without a session, before doing anything", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(actions.startGoogleCalendarConnection()).rejects.toThrow("redirect:/admin/login");
    await expect(actions.disconnectGoogleCalendar()).rejects.toThrow("redirect:/admin/login");
    await expect(actions.saveGoogleCalendarSelection(new FormData())).rejects.toThrow("redirect:/admin/login");
    await expect(actions.findInterviewsCalendarAgain()).rejects.toThrow("redirect:/admin/login");
    expect(held.cookies).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("with a session, seal the state for the callback only and return Google's address", async () => {
    held.session = { user: { email: "admin@example.com" } };
    const result = await actions.startGoogleCalendarConnection();
    expect(result.ok).toBe(true);
    const url = new URL(result.ok ? result.data!.url : "");
    expect(url.searchParams.get("redirect_uri")).toBe("https://maarkn.dev/api/admin/google-calendar/callback");
    const [cookie] = held.cookies;
    expect(cookie).toMatchObject({
      name: "gcal_oauth",
      options: { httpOnly: true, sameSite: "lax", secure: true, path: "/api/admin/google-calendar/callback", maxAge: 600 },
    });
    expect(cookie!.value.startsWith("gcm1.")).toBe(true);
    expect(cookie!.value).not.toContain(url.searchParams.get("state")!);
  });

  it("without the key, refuse to start with the reason", async () => {
    held.session = { user: { email: "admin@example.com" } };
    vi.stubEnv("GOOGLE_CALENDAR_TOKEN_KEY", "");
    const result = await actions.startGoogleCalendarConnection();
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.message).toMatch(/GOOGLE_CALENDAR_TOKEN_KEY/);
    expect(held.cookies).toHaveLength(0);
  });

  it("only [ procurar de novo ] may create Entrevistas; saving the choice only reads the calendars", async () => {
    held.session = { user: { email: "admin@example.com" } };
    await actions.findInterviewsCalendarAgain();
    expect(held.settingsCalendars).toHaveBeenLastCalledWith({ create: true });
    await actions.saveGoogleCalendarSelection(new FormData());
    expect(held.settingsCalendars).toHaveBeenLastCalledWith();
  });
});
