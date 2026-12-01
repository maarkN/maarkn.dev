import { createHash, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GOOGLE_CALENDAR_SCOPES } from "@/lib/google-calendar/config";
import {
  authorizationUrl,
  checkState,
  codeChallenge,
  missingScopes,
  newCodeVerifier,
  newState,
  sealState,
  type OAuthStatePayload,
} from "@/lib/google-calendar/oauth";

const key = randomBytes(32);

function payload(overrides: Partial<OAuthStatePayload> = {}): OAuthStatePayload {
  return {
    state: newState(),
    verifier: newCodeVerifier(),
    redirectUri: "https://maarkn.dev/api/admin/google-calendar/callback",
    user: "admin@example.com",
    expiresAt: Date.now() + 600_000,
    ...overrides,
  };
}

describe("the authorization address", () => {
  it("asks for the code with PKCE S256, the state, offline access and the consent screen", () => {
    const verifier = newCodeVerifier();
    const url = new URL(
      authorizationUrl({ clientId: "client-1", redirectUri: "https://maarkn.dev/api/admin/google-calendar/callback", state: "st", verifier }),
    );
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client-1",
      redirect_uri: "https://maarkn.dev/api/admin/google-calendar/callback",
      response_type: "code",
      access_type: "offline",
      prompt: "consent",
      state: "st",
      code_challenge_method: "S256",
      code_challenge: codeChallenge(verifier),
    });
    expect(url.searchParams.get("scope")!.split(" ")).toEqual([...GOOGLE_CALENDAR_SCOPES]);
    // The verifier itself never leaves.
    expect(url.toString()).not.toContain(verifier);
  });

  it("derives the challenge as RFC 7636 says", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(codeChallenge(verifier)).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(codeChallenge(verifier)).toBe(createHash("sha256").update(verifier).digest("base64url"));
    expect(newCodeVerifier()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("knows a partial grant", () => {
    expect(missingScopes(GOOGLE_CALENDAR_SCOPES.join(" "))).toEqual([]);
    // Google lists them in any order.
    expect(missingScopes([...GOOGLE_CALENDAR_SCOPES].reverse().join(" "))).toEqual([]);
    expect(missingScopes("https://www.googleapis.com/auth/calendar.calendarlist.readonly")).toEqual([
      "https://www.googleapis.com/auth/calendar.events.readonly",
      "https://www.googleapis.com/auth/calendar.app.created",
    ]);
    // The grant of before (read the list, write every calendar) cannot create Entrevistas.
    expect(
      missingScopes(
        "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly",
      ),
    ).toEqual([
      "https://www.googleapis.com/auth/calendar.events.readonly",
      "https://www.googleapis.com/auth/calendar.app.created",
    ]);
  });
});

describe("the return", () => {
  it("is accepted with the same state, from the same session, in time", () => {
    const value = payload();
    const check = checkState({ cookie: sealState(value, key), state: value.state, user: "ADMIN@example.com", key });
    expect(check).toEqual({ ok: true, payload: value });
  });

  it("is refused without the cookie", () => {
    expect(checkState({ cookie: undefined, state: "x", user: "admin@example.com", key })).toEqual({ ok: false, reason: "missing" });
  });

  it("is refused with another state (a forged return)", () => {
    const value = payload();
    expect(checkState({ cookie: sealState(value, key), state: newState(), user: "admin@example.com", key })).toEqual({
      ok: false,
      reason: "mismatch",
    });
    expect(checkState({ cookie: sealState(value, key), state: null, user: "admin@example.com", key }).ok).toBe(false);
  });

  it("is refused when the cookie was written by someone else", () => {
    const forged = Buffer.from(JSON.stringify(payload())).toString("base64url");
    expect(checkState({ cookie: forged, state: "x", user: "admin@example.com", key }).ok).toBe(false);
    const value = payload();
    expect(checkState({ cookie: sealState(value, randomBytes(32)), state: value.state, user: "admin@example.com", key })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("is refused after ten minutes", () => {
    const value = payload({ expiresAt: Date.now() - 1 });
    expect(checkState({ cookie: sealState(value, key), state: value.state, user: "admin@example.com", key })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("is refused for another session than the one that left", () => {
    const value = payload();
    expect(checkState({ cookie: sealState(value, key), state: value.state, user: "other@example.com", key })).toEqual({
      ok: false,
      reason: "other_session",
    });
  });
});
