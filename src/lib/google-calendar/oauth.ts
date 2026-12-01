import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  GOOGLE_AUTHORIZE_URL,
  GOOGLE_CALENDAR_SCOPES,
  GOOGLE_REVOKE_URL,
  GOOGLE_TOKEN_URL,
} from "@/lib/google-calendar/config";
import { emptySchema, tokenResponseSchema, type TokenResponse } from "@/lib/google-calendar/schemas";
import { googleRequest, type FetchLike } from "@/lib/google-calendar/http";
import { open, seal } from "@/lib/google-calendar/token-cipher";

/**
 * The OAuth flow (authorization code + PKCE), started by a Server Action and
 * finished by a route that requires the backoffice session.
 *
 * The `state`, the PKCE verifier, the callback address and who started it live
 * in one cookie, sealed with the integration key (AES-GCM: unreadable and
 * tamper-proof), valid for ten minutes and for one return only. The callback
 * accepts it only if the `state` Google echoes is the one inside it and the
 * session that comes back is the one that left.
 */

export const OAUTH_STATE_COOKIE = "gcal_oauth";
export const OAUTH_STATE_TTL_SECONDS = 600;

const base64url = (bytes: Buffer) => bytes.toString("base64url");

/** 43 characters: the minimum length RFC 7636 allows, 256 bits of entropy. */
export function newCodeVerifier(): string {
  return base64url(randomBytes(32));
}

export function codeChallenge(verifier: string): string {
  return base64url(createHash("sha256").update(verifier, "ascii").digest());
}

export function newState(): string {
  return base64url(randomBytes(32));
}

const statePayloadSchema = z.object({
  state: z.string().min(16),
  verifier: z.string().min(43).max(128),
  redirectUri: z.string().url(),
  /** E-mail of the session that started the flow. */
  user: z.string().min(1),
  /** Epoch ms. */
  expiresAt: z.number(),
});
export type OAuthStatePayload = z.infer<typeof statePayloadSchema>;

export function sealState(payload: OAuthStatePayload, key: Buffer): string {
  return seal(JSON.stringify(payload), key, "oauth_state");
}

export type StateCheck =
  | { ok: true; payload: OAuthStatePayload }
  | { ok: false; reason: "missing" | "invalid" | "expired" | "mismatch" | "other_session" };

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Every reason to refuse a return, in the order they are checked. */
export function checkState(args: {
  cookie: string | undefined;
  state: string | null;
  user: string;
  key: Buffer;
  now?: number;
}): StateCheck {
  if (!args.cookie) return { ok: false, reason: "missing" };
  let payload: OAuthStatePayload;
  try {
    const parsed = statePayloadSchema.safeParse(JSON.parse(open(args.cookie, args.key, "oauth_state")));
    if (!parsed.success) return { ok: false, reason: "invalid" };
    payload = parsed.data;
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if ((args.now ?? Date.now()) > payload.expiresAt) return { ok: false, reason: "expired" };
  if (!args.state || !sameText(args.state, payload.state)) return { ok: false, reason: "mismatch" };
  if (!sameText(args.user.toLowerCase(), payload.user.toLowerCase())) {
    return { ok: false, reason: "other_session" };
  }
  return { ok: true, payload };
}

export function authorizationUrl(args: {
  clientId: string;
  redirectUri: string;
  state: string;
  verifier: string;
  loginHint?: string | null;
}): string {
  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.searchParams.set("client_id", args.clientId);
  url.searchParams.set("redirect_uri", args.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_CALENDAR_SCOPES.join(" "));
  // `offline` + `consent`: Google only sends a refresh token on a consent
  // screen, and a reconnection without one would leave nothing to store.
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("state", args.state);
  url.searchParams.set("code_challenge", codeChallenge(args.verifier));
  url.searchParams.set("code_challenge_method", "S256");
  if (args.loginHint) url.searchParams.set("login_hint", args.loginHint);
  return url.toString();
}

/** Granted scopes, as Google lists them in the token response. */
export function missingScopes(granted: string): string[] {
  const set = new Set(granted.split(/\s+/).filter(Boolean));
  return GOOGLE_CALENDAR_SCOPES.filter((scope) => !set.has(scope));
}

type ClientCredentials = { clientId: string; clientSecret: string; fetch?: FetchLike };

export async function exchangeCode(
  args: ClientCredentials & { code: string; verifier: string; redirectUri: string },
): Promise<TokenResponse> {
  const result = await googleRequest({
    method: "POST",
    url: GOOGLE_TOKEN_URL,
    form: {
      client_id: args.clientId,
      client_secret: args.clientSecret,
      code: args.code,
      code_verifier: args.verifier,
      grant_type: "authorization_code",
      redirect_uri: args.redirectUri,
    },
    schema: tokenResponseSchema,
    // A code is good for one exchange: a retry after a lost answer would only
    // get `invalid_grant`.
    retries: 0,
    fetch: args.fetch,
  });
  if (result.notModified) throw new Error("unreachable");
  return result.data;
}

/**
 * A new access token. `timeoutMs` and `retries` are those of the call that
 * needs it: a page that waits one short try waits one short try here too.
 */
export async function refreshAccessToken(
  args: ClientCredentials & { refreshToken: string; timeoutMs?: number; retries?: number },
): Promise<TokenResponse> {
  const result = await googleRequest({
    method: "POST",
    url: GOOGLE_TOKEN_URL,
    form: {
      client_id: args.clientId,
      client_secret: args.clientSecret,
      refresh_token: args.refreshToken,
      grant_type: "refresh_token",
    },
    schema: tokenResponseSchema,
    fetch: args.fetch,
    timeoutMs: args.timeoutMs,
    retries: args.retries,
  });
  if (result.notModified) throw new Error("unreachable");
  return result.data;
}

/**
 * Revokes the grant at Google (a refresh token revokes every access token of
 * the same grant). The token goes in the body, never in the URL: URLs end up
 * in logs.
 */
export async function revokeToken(args: { token: string; fetch?: FetchLike }): Promise<void> {
  await googleRequest({
    method: "POST",
    url: GOOGLE_REVOKE_URL,
    form: { token: args.token },
    schema: emptySchema,
    fetch: args.fetch,
  });
}
