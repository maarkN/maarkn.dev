import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GOOGLE_CALENDAR_SCOPES,
  parseTokenKey,
  readGoogleCalendarConfig,
  redirectUriFor,
} from "@/lib/google-calendar/config";

/**
 * Without the client id and secret the integration is off and the app runs as
 * before; without the key it says what is missing instead of storing the
 * credential in the clear.
 */

const key = randomBytes(32).toString("base64");

describe("the configuration", () => {
  it("is off without the client id and secret, whatever else is set", () => {
    expect(readGoogleCalendarConfig({})).toEqual({ status: "off" });
    expect(readGoogleCalendarConfig({ GOOGLE_CALENDAR_CLIENT_ID: "id", GOOGLE_CALENDAR_TOKEN_KEY: key })).toEqual({ status: "off" });
    expect(readGoogleCalendarConfig({ GOOGLE_CALENDAR_CLIENT_SECRET: "s" }).status).toBe("off");
  });

  it("is unavailable, not in the clear, without a usable key", () => {
    const base = { GOOGLE_CALENDAR_CLIENT_ID: "id", GOOGLE_CALENDAR_CLIENT_SECRET: "secret" };
    expect(readGoogleCalendarConfig(base).status).toBe("key_missing");
    expect(readGoogleCalendarConfig({ ...base, GOOGLE_CALENDAR_TOKEN_KEY: "short" }).status).toBe("key_missing");
    expect(readGoogleCalendarConfig({ ...base, GOOGLE_CALENDAR_TOKEN_KEY: randomBytes(16).toString("base64") }).status).toBe(
      "key_missing",
    );
  });

  it("is ready with the three, and the redirect stays optional", () => {
    const config = readGoogleCalendarConfig({
      GOOGLE_CALENDAR_CLIENT_ID: "id",
      GOOGLE_CALENDAR_CLIENT_SECRET: "secret",
      GOOGLE_CALENDAR_TOKEN_KEY: key,
    });
    expect(config.status).toBe("ready");
    if (config.status !== "ready") return;
    expect(config.key).toHaveLength(32);
    expect(config.redirectUri).toBeNull();
  });

  it("takes the key as base64 or hex", () => {
    const bytes = randomBytes(32);
    expect(parseTokenKey(bytes.toString("base64"))?.equals(bytes)).toBe(true);
    expect(parseTokenKey(bytes.toString("hex"))?.equals(bytes)).toBe(true);
    expect(parseTokenKey(bytes.toString("base64url"))?.equals(bytes)).toBe(true);
    expect(parseTokenKey("not a key at all")).toBeNull();
  });

  it("returns to the backoffice, or to the address the environment fixes", () => {
    expect(redirectUriFor({ redirectUri: null }, "https://maarkn.dev")).toBe(
      "https://maarkn.dev/api/admin/google-calendar/callback",
    );
    expect(redirectUriFor({ redirectUri: null }, "http://localhost:5050")).toBe(
      "http://localhost:5050/api/admin/google-calendar/callback",
    );
    const fixed = readGoogleCalendarConfig({
      GOOGLE_CALENDAR_CLIENT_ID: "id",
      GOOGLE_CALENDAR_CLIENT_SECRET: "secret",
      GOOGLE_CALENDAR_TOKEN_KEY: key,
      GOOGLE_CALENDAR_REDIRECT_URI: "https://maarkn.dev/api/admin/google-calendar/callback",
    });
    expect(fixed.status === "ready" && redirectUriFor(fixed, "https://evil.example")).toBe(
      "https://maarkn.dev/api/admin/google-calendar/callback",
    );
  });

  it("asks Google to read calendars and compromissos and to write only in the calendars it creates, nothing more", () => {
    expect([...GOOGLE_CALENDAR_SCOPES].sort()).toEqual([
      "https://www.googleapis.com/auth/calendar.app.created",
      "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
      "https://www.googleapis.com/auth/calendar.events.readonly",
    ]);
    // No scope that writes in a calendar the app did not create.
    for (const broad of ["calendar", "calendar.events", "calendar.calendars", "calendar.events.owned"]) {
      expect(GOOGLE_CALENDAR_SCOPES).not.toContain(`https://www.googleapis.com/auth/${broad}`);
    }
  });
});
