import "server-only";
import type { GoogleCalendarConnection } from "@prisma/client";
import { db, dbConfigured } from "@/lib/db";
import { safeDbError } from "@/lib/safe-error";
import { CONFIG_EXPLANATION, readGoogleCalendarConfig } from "@/lib/google-calendar/config";
import { GoogleApiError, type FetchLike } from "@/lib/google-calendar/http";
import { missingScopes, refreshAccessToken, revokeToken } from "@/lib/google-calendar/oauth";
import { open, seal, TokenCipherError } from "@/lib/google-calendar/token-cipher";
import type { CalendarAccess } from "@/lib/google-calendar/api";

/**
 * The connection to Google as the rest of the app sees it: one row, one
 * account, a refresh token that only exists sealed in the database and, for a
 * few minutes at a time, an access token that only exists in this process.
 *
 * Neither token is ever returned, logged or audited. Errors leave as a state
 * and a message in pt-BR.
 */

export const CONNECTION_ID = "google";

export type ConnectionState =
  | { status: "off" | "key_missing"; message: string }
  | { status: "no_db"; message: string }
  | { status: "disconnected" }
  | { status: "reconnect"; reason: ReconnectReason; message: string; accountEmail: string | null }
  | {
      status: "connected";
      accountEmail: string | null;
      selectedCalendarIds: string[];
      interviewsCalendarId: string | null;
      appOrigin: string;
      connectedAt: Date;
    };

/** Why the account has to be connected again; the screen writes it in its own language. */
export type ReconnectReason = "revoked" | "scopes" | "key";

const RECONNECT_REVOKED = "O Google recusou o acesso desta conexão: conecte a conta de novo.";
const RECONNECT_KEY = "A chave de cifra mudou desde a conexão: conecte a conta de novo.";
export const RECONNECT_SCOPES =
  'Esta conexão foi feita com permissões de antes: conecte a conta de novo para o backoffice poder criar "Entrevistas" e escrever só nele.';

function connectedState(row: GoogleCalendarConnection): ConnectionState {
  return {
    status: "connected",
    accountEmail: row.accountEmail,
    selectedCalendarIds: row.selectedCalendarIds,
    interviewsCalendarId: row.interviewsCalendarId,
    appOrigin: row.appOrigin,
    connectedAt: row.connectedAt,
  };
}

async function loadRow(): Promise<GoogleCalendarConnection | null> {
  return db.googleCalendarConnection.findUnique({ where: { id: CONNECTION_ID } });
}

/** What the connection is now, without calling Google. Never throws. */
export async function readConnection(): Promise<ConnectionState> {
  const config = readGoogleCalendarConfig();
  if (config.status !== "ready") return { status: config.status, message: CONFIG_EXPLANATION[config.status] };
  if (!dbConfigured) return { status: "no_db", message: "Banco indisponível: a conexão com o Google fica desligada." };
  let row: GoogleCalendarConnection | null;
  try {
    row = await loadRow();
  } catch (err) {
    console.error("[google-calendar] read connection failed", safeDbError(err));
    return { status: "no_db", message: "Não foi possível ler a conexão com o Google." };
  }
  if (!row) return { status: "disconnected" };
  if (row.revokedAt || !row.refreshTokenCipher) {
    return { status: "reconnect", reason: "revoked", message: RECONNECT_REVOKED, accountEmail: row.accountEmail };
  }
  // A grant of other scopes (the ones asked before `calendar.app.created`)
  // cannot create "Entrevistas": it is connected again, not half used.
  if (missingScopes((row.scopes ?? []).join(" ")).length > 0) {
    return { status: "reconnect", reason: "scopes", message: RECONNECT_SCOPES, accountEmail: row.accountEmail };
  }
  try {
    open(row.refreshTokenCipher, config.key, "refresh_token");
  } catch {
    return { status: "reconnect", reason: "key", message: RECONNECT_KEY, accountEmail: row.accountEmail };
  }
  return connectedState(row);
}

/** Why there is no session. `message` is ready for the screen and for the agent. */
export class CalendarNotReady extends Error {
  constructor(
    readonly status: Exclude<ConnectionState["status"], "connected">,
    message: string,
  ) {
    super(message);
    this.name = "CalendarNotReady";
  }
}

export type CalendarSession = {
  access: CalendarAccess;
  connection: GoogleCalendarConnection;
};

/** The access token of this process. Never stored, never sent anywhere but Google. */
let cachedAccess: { sealed: string; token: string; expiresAt: number } | null = null;

/** Tests and a disconnection drop it. */
export function forgetAccessToken(): void {
  cachedAccess = null;
}

/** Refuses the token and asks to connect again. The row stays, so the screen can say so. */
export async function markRevoked(): Promise<void> {
  forgetAccessToken();
  await db.googleCalendarConnection.updateMany({
    where: { id: CONNECTION_ID },
    data: { revokedAt: new Date(), refreshTokenCipher: null },
  });
}

export type SessionOptions = {
  fetch?: FetchLike;
  timeoutMs?: number;
  retries?: number;
  /** The access token was refused: get another before trusting the cache. */
  refresh?: boolean;
};

/**
 * A working session, or `CalendarNotReady`. When Google refuses the refresh
 * token (`invalid_grant`, an access revoked from the Google account), the
 * connection is marked and the backoffice asks to connect again.
 */
export async function openSession(options: SessionOptions = {}): Promise<CalendarSession> {
  const state = await readConnection();
  if (state.status !== "connected") {
    throw new CalendarNotReady(state.status, "message" in state ? state.message : "Google Calendar não conectado.");
  }
  const config = readGoogleCalendarConfig();
  if (config.status !== "ready") throw new CalendarNotReady(config.status, CONFIG_EXPLANATION[config.status]);
  const row = await loadRow();
  if (!row?.refreshTokenCipher) throw new CalendarNotReady("reconnect", RECONNECT_REVOKED);

  const access = (token: string): CalendarSession => ({
    connection: row,
    access: { accessToken: token, fetch: options.fetch, timeoutMs: options.timeoutMs, retries: options.retries },
  });

  const now = Date.now();
  if (
    !options.refresh &&
    cachedAccess &&
    cachedAccess.sealed === row.refreshTokenCipher &&
    cachedAccess.expiresAt - 60_000 > now
  ) {
    return access(cachedAccess.token);
  }

  let refreshToken: string;
  try {
    refreshToken = open(row.refreshTokenCipher, config.key, "refresh_token");
  } catch (err) {
    throw new CalendarNotReady("reconnect", err instanceof TokenCipherError ? RECONNECT_KEY : RECONNECT_REVOKED);
  }
  try {
    const token = await refreshAccessToken({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      refreshToken,
      fetch: options.fetch,
      timeoutMs: options.timeoutMs,
      retries: options.retries,
    });
    cachedAccess = { sealed: row.refreshTokenCipher, token: token.access_token, expiresAt: now + token.expires_in * 1000 };
    return access(token.access_token);
  } catch (err) {
    // `invalid_grant` is the refresh token refused: revoked at the Google
    // account, or the password changed. A 401 here is the client id or
    // secret, which connecting again does not fix: it stays a failure.
    if (err instanceof GoogleApiError && err.reason === "invalid_grant") {
      await markRevoked();
      throw new CalendarNotReady("reconnect", RECONNECT_REVOKED);
    }
    throw err;
  }
}

/**
 * Runs `fn` with a session. A 401 in the middle (the access token was revoked
 * after it was cached) gets one more try with a fresh token; a second refusal
 * becomes "connect again".
 */
export async function withCalendar<T>(
  fn: (session: CalendarSession) => Promise<T>,
  options: SessionOptions = {},
): Promise<T> {
  const session = await openSession(options);
  try {
    return await fn(session);
  } catch (err) {
    if (!(err instanceof GoogleApiError) || err.reason !== "unauthorized") throw err;
    forgetAccessToken();
    const fresh = await openSession({ ...options, refresh: true });
    try {
      return await fn(fresh);
    } catch (again) {
      if (again instanceof GoogleApiError && again.reason === "unauthorized") {
        await markRevoked();
        throw new CalendarNotReady("reconnect", RECONNECT_REVOKED);
      }
      throw again;
    }
  }
}

export type SaveConnectionInput = {
  refreshToken: string;
  scopes: string[];
  accountEmail: string | null;
  interviewsCalendarId: string | null;
  appOrigin: string;
  /** Kept from the previous connection, when there was one. */
  selectedCalendarIds?: string[];
};

/** Seals the refresh token and stores the connection. The plain token goes nowhere else. */
export async function saveConnection(input: SaveConnectionInput): Promise<void> {
  const config = readGoogleCalendarConfig();
  if (config.status !== "ready") throw new CalendarNotReady(config.status, CONFIG_EXPLANATION[config.status]);
  const data = {
    accountEmail: input.accountEmail,
    refreshTokenCipher: seal(input.refreshToken, config.key, "refresh_token"),
    scopes: input.scopes,
    interviewsCalendarId: input.interviewsCalendarId,
    appOrigin: input.appOrigin,
    connectedAt: new Date(),
    revokedAt: null,
    selectedCalendarIds: input.selectedCalendarIds ?? [],
  };
  forgetAccessToken();
  await db.googleCalendarConnection.upsert({
    where: { id: CONNECTION_ID },
    create: { id: CONNECTION_ID, ...data },
    update: data,
  });
}

export type DisconnectResult = { revoked: boolean };

/**
 * Revokes the grant at Google and deletes the connection, token included. If
 * Google does not answer, the token is still deleted here: it stops being
 * usable by this app, and the account page at Google lists the app for a
 * manual removal. `revoked` says which of the two happened.
 */
export async function disconnect(options: { fetch?: FetchLike } = {}): Promise<DisconnectResult> {
  const config = readGoogleCalendarConfig();
  const row = await loadRow();
  let revoked = false;
  if (row?.refreshTokenCipher && config.status === "ready") {
    try {
      const token = open(row.refreshTokenCipher, config.key, "refresh_token");
      await revokeToken({ token, fetch: options.fetch });
      revoked = true;
    } catch (err) {
      // 400 `invalid_token`: Google had already dropped it.
      revoked = err instanceof GoogleApiError && err.reason === "bad_request" && err.code === "invalid_token";
      if (!revoked) {
        console.warn(
          "[google-calendar] revoke failed",
          err instanceof GoogleApiError ? `${err.reason}(${err.status ?? "-"})` : (err as Error)?.name ?? "erro",
        );
      }
    }
  } else if (row?.revokedAt) {
    revoked = true;
  }
  forgetAccessToken();
  await db.googleCalendarConnection.deleteMany({ where: { id: CONNECTION_ID } });
  return { revoked };
}

/** Which calendars the week shows, besides "Entrevistas". */
export async function saveSelectedCalendars(ids: string[]): Promise<void> {
  await db.googleCalendarConnection.update({
    where: { id: CONNECTION_ID },
    data: { selectedCalendarIds: ids },
  });
}

/**
 * The ids "Entrevistas" had, newest first: the one the connection keeps, then
 * those its compromissos were written in. Disconnecting deletes the
 * connection but not the links, so connecting the same account again finds
 * the calendar the app created instead of making a second one. Never throws:
 * without the links, the connection's id is what there is.
 */
export async function rememberedInterviewsCalendarIds(
  connection: { interviewsCalendarId: string | null } | null,
): Promise<string[]> {
  let linked: (string | null)[] = [];
  try {
    const links = await db.interviewCalendarLink.findMany({
      where: { calendarId: { not: null } },
      orderBy: { updatedAt: "desc" },
      select: { calendarId: true },
      take: 50,
    });
    linked = links.map((link) => link.calendarId);
  } catch (err) {
    console.error("[google-calendar] read linked calendars failed", safeDbError(err));
  }
  const ids = [connection?.interviewsCalendarId ?? null, ...linked];
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && id.length > 0))];
}

export async function saveInterviewsCalendarId(id: string | null): Promise<void> {
  await db.googleCalendarConnection.update({
    where: { id: CONNECTION_ID },
    data: { interviewsCalendarId: id },
  });
}
