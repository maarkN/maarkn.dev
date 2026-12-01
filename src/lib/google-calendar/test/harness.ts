import { randomBytes } from "node:crypto";
import { vi } from "vitest";
import { completeConnection } from "@/lib/google-calendar/connect";
import { newCodeVerifier, newState, sealState } from "@/lib/google-calendar/oauth";
import { forgetAccessToken } from "@/lib/google-calendar/session";
import type { FakeGoogle } from "@/lib/google-calendar/test/fake-google";

/**
 * What every service test does first: the integration configured with a key
 * made for the test, `fetch` answered by the fake Google, and a connection made
 * through the real callback code. The test file mocks `server-only` and
 * `@/lib/db` itself (mocks are hoisted per file).
 */

export const ADMIN = "admin@example.com";
export const ORIGIN = "https://backoffice.example";
export const REDIRECT = `${ORIGIN}/api/admin/google-calendar/callback`;

export function configure(): Buffer {
  const key = randomBytes(32);
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_ID", "test-client.apps.googleusercontent.com");
  vi.stubEnv("GOOGLE_CALENDAR_CLIENT_SECRET", "test-client-secret");
  vi.stubEnv("GOOGLE_CALENDAR_TOKEN_KEY", key.toString("base64"));
  forgetAccessToken();
  return key;
}

/** The cookie the start of the flow sets, and the address Google comes back to. */
export function startedFlow(key: Buffer, overrides: { user?: string } = {}) {
  const state = newState();
  const cookie = sealState(
    { state, verifier: newCodeVerifier(), redirectUri: REDIRECT, user: overrides.user ?? ADMIN, expiresAt: Date.now() + 600_000 },
    key,
  );
  return { state, cookie };
}

/** Connects through `completeConnection`, as the callback route does. */
export async function connect(google: FakeGoogle, key: Buffer) {
  const { state, cookie } = startedFlow(key);
  const params = new URLSearchParams({ state, code: google.issued.code, scope: "x" });
  const outcome = await completeConnection({ sessionUser: ADMIN, cookie, params, fetch: google.fetch });
  forgetAccessToken();
  return outcome;
}
