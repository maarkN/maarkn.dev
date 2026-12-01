/**
 * Configuration of the Google Calendar integration (ADR 0004).
 *
 * Everything comes from the environment. Without the client id and secret the
 * integration is off and nothing else in the backoffice changes; without the
 * encryption key it stays unavailable, with the reason, instead of storing the
 * credential in the clear.
 *
 * Pure on purpose: no database, no `server-only`, so the tests read it directly.
 */

/**
 * What the code asks Google for, and nothing more (design):
 * - `calendar.calendarlist.readonly`: the list of calendars, to choose the week;
 * - `calendar.events.readonly`: the compromissos of every calendar, read only;
 * - `calendar.app.created`: create a calendar and write in the calendars this
 *   app created, and in no other.
 *
 * So "write only in Entrevistas" (ADR 0004) holds twice: the app creates
 * "Entrevistas" and Google refuses a write anywhere else, and the server only
 * writes through `asWritableCalendar`. A calendar named "Entrevistas" made by
 * hand is not writable with these scopes, so it is never adopted.
 */
export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/calendar.app.created",
] as const;

/** Where the OAuth flow comes back. Relative to the origin of the backoffice. */
export const GOOGLE_CALLBACK_PATH = "/api/admin/google-calendar/callback";

export const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
export const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

/** The one calendar the backoffice writes to. */
export const INTERVIEWS_CALENDAR_NAME = "Entrevistas";

/** The zone of the week when nobody asks for another, the same as `@/lib/format`. */
export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

export type GoogleCalendarConfig =
  | { status: "off" }
  | { status: "key_missing"; clientId: string; clientSecret: string }
  | {
      status: "ready";
      clientId: string;
      clientSecret: string;
      /** 32 bytes. */
      key: Buffer;
      /** Fixed by the environment; otherwise derived from the request. */
      redirectUri: string | null;
    };

/** Accepts the output of `openssl rand -base64 32` or 64 hex characters. */
export function parseTokenKey(raw: string | undefined): Buffer | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) return Buffer.from(value, "hex");
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return bytes.length === 32 ? bytes : null;
}

function validRedirect(raw: string | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function readGoogleCalendarConfig(
  env: Record<string, string | undefined> = process.env,
): GoogleCalendarConfig {
  const clientId = (env.GOOGLE_CALENDAR_CLIENT_ID ?? "").trim();
  const clientSecret = (env.GOOGLE_CALENDAR_CLIENT_SECRET ?? "").trim();
  if (!clientId || !clientSecret) return { status: "off" };
  const key = parseTokenKey(env.GOOGLE_CALENDAR_TOKEN_KEY);
  if (!key) return { status: "key_missing", clientId, clientSecret };
  return {
    status: "ready",
    clientId,
    clientSecret,
    key,
    redirectUri: validRedirect(env.GOOGLE_CALENDAR_REDIRECT_URI),
  };
}

/**
 * The callback address for a request that came from `origin`. The environment
 * wins when set: Google only accepts the addresses registered in the client, so
 * an address derived from a forged `Host` would only fail there.
 */
export function redirectUriFor(config: { redirectUri: string | null }, origin: string): string {
  return config.redirectUri ?? new URL(GOOGLE_CALLBACK_PATH, origin).toString();
}

/** Text for the settings screen, per state of the configuration. */
export const CONFIG_EXPLANATION: Record<Exclude<GoogleCalendarConfig["status"], "ready">, string> = {
  off:
    "Integração desligada: defina GOOGLE_CALENDAR_CLIENT_ID e GOOGLE_CALENDAR_CLIENT_SECRET no ambiente para conectar uma conta.",
  key_missing:
    "Conexão indisponível: falta a chave de cifra GOOGLE_CALENDAR_TOKEN_KEY (32 bytes, gere com `openssl rand -base64 32`). Sem ela a credencial não é guardada, nem em claro.",
};
