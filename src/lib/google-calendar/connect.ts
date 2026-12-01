import "server-only";
import { readGoogleCalendarConfig, GOOGLE_CALLBACK_PATH } from "@/lib/google-calendar/config";
import { listCalendars } from "@/lib/google-calendar/api";
import { ensureInterviewsCalendar } from "@/lib/google-calendar/entrevistas";
import type { FetchLike } from "@/lib/google-calendar/http";
import {
  checkState,
  exchangeCode,
  missingScopes,
  revokeToken,
} from "@/lib/google-calendar/oauth";
import { db } from "@/lib/db";
import { CONNECTION_ID, rememberedInterviewsCalendarIds, saveConnection } from "@/lib/google-calendar/session";

/**
 * The end of the OAuth flow, apart from the route so it can be tested without
 * Next: given the session, the sealed cookie and what Google put in the
 * address, it either stores a connection or says why not. The route only turns
 * the answer into a redirect.
 *
 * Nothing is exchanged, stored or revoked before the session, the cookie and
 * the `state` agree.
 */

/** The `google=` value the settings screen explains. */
export type CallbackOutcome =
  | "login"
  | "connected"
  | "connected_no_interviews"
  | "denied"
  | "invalid_state"
  | "scopes"
  | "no_refresh"
  | "off"
  | "key_missing"
  | "error";

export const CALLBACK_MESSAGES: Record<Exclude<CallbackOutcome, "login">, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Conta Google conectada. Escolha abaixo os calendários que a semana mostra." },
  connected_no_interviews: {
    ok: true,
    text: 'Conta Google conectada, mas o Google não criou o calendário "Entrevistas" agora: clique em procurar de novo para o backoffice tentar outra vez.',
  },
  denied: {
    ok: false,
    text: "Você recusou o acesso na tela do Google. Nada foi conectado; o resto do backoffice segue igual.",
  },
  invalid_state: {
    ok: false,
    text: "O retorno do Google não corresponde a uma conexão iniciada nesta sessão (ou expirou). Nada foi conectado: comece de novo.",
  },
  scopes: {
    ok: false,
    text: "O Google concedeu só parte das três permissões pedidas. Nada foi conectado: conecte de novo e marque todas as caixas.",
  },
  no_refresh: {
    ok: false,
    text: "O Google não enviou a credencial de longo prazo. Remova o acesso do app na sua conta Google e conecte de novo.",
  },
  off: { ok: false, text: "A integração com o Google Calendar está desligada neste ambiente." },
  key_missing: {
    ok: false,
    text: "Falta a chave de cifra GOOGLE_CALENDAR_TOKEN_KEY: sem ela a credencial não é guardada, nem em claro.",
  },
  error: { ok: false, text: "O Google não completou a conexão. Nada foi conectado: tente de novo." },
};

export type CallbackInput = {
  sessionUser: string | null;
  cookie: string | undefined;
  params: URLSearchParams;
  fetch?: FetchLike;
};

const describe = (err: unknown) =>
  err instanceof Error ? `${err.name}${"reason" in err ? `(${String(err.reason)})` : ""}` : "erro";

export async function completeConnection(input: CallbackInput): Promise<CallbackOutcome> {
  if (!input.sessionUser) return "login";
  const config = readGoogleCalendarConfig();
  if (config.status !== "ready") return config.status;

  const check = checkState({
    cookie: input.cookie,
    state: input.params.get("state"),
    user: input.sessionUser,
    key: config.key,
  });
  if (!check.ok) return "invalid_state";

  const error = input.params.get("error");
  if (error) return error === "access_denied" ? "denied" : "error";
  const code = input.params.get("code");
  if (!code) return "invalid_state";

  const { redirectUri, verifier } = check.payload;
  if (new URL(redirectUri).pathname !== GOOGLE_CALLBACK_PATH) return "invalid_state";

  let tokens;
  try {
    tokens = await exchangeCode({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      verifier,
      redirectUri,
      fetch: input.fetch,
    });
  } catch (err) {
    console.warn("[google-calendar] code exchange failed", describe(err));
    return "error";
  }

  // What a partial grant gave is handed back: nothing stays connected.
  const giveBack = async () => {
    try {
      await revokeToken({ token: tokens.refresh_token ?? tokens.access_token, fetch: input.fetch });
    } catch (err) {
      console.warn("[google-calendar] revoke after refusal failed", describe(err));
    }
  };
  if (missingScopes(tokens.scope).length > 0) {
    await giveBack();
    return "scopes";
  }
  if (!tokens.refresh_token) {
    await giveBack();
    return "no_refresh";
  }

  const previous = await db.googleCalendarConnection.findUnique({ where: { id: CONNECTION_ID } });
  const access = { accessToken: tokens.access_token, fetch: input.fetch, timeoutMs: 5_000, retries: 1 };
  let accountEmail: string | null = null;
  let interviewsCalendarId: string | null = null;
  let primaryId: string | null = null;
  try {
    const calendars = await listCalendars(access);
    primaryId = calendars.find((entry) => entry.primary)?.id ?? null;
    accountEmail = primaryId;
    // The "Entrevistas" the app created before (kept by the connection, or by
    // the links after a disconnection), or a new one: never one by its name.
    const found = await ensureInterviewsCalendar(access, await rememberedInterviewsCalendarIds(previous), calendars);
    interviewsCalendarId = found.status === "missing" ? null : found.id;
  } catch (err) {
    // The connection still holds: the calendars are read again in settings.
    console.warn("[google-calendar] first read after connecting failed", describe(err));
  }

  // Connecting the same account again (after a revocation, a new key) keeps
  // the calendars chosen before; another account starts from its primary.
  const selectedCalendarIds =
    previous?.accountEmail && previous.accountEmail === accountEmail && previous.selectedCalendarIds.length > 0
      ? previous.selectedCalendarIds
      : primaryId
        ? [primaryId]
        : [];

  try {
    await saveConnection({
      refreshToken: tokens.refresh_token,
      scopes: tokens.scope.split(/\s+/).filter(Boolean),
      accountEmail,
      interviewsCalendarId,
      appOrigin: new URL(redirectUri).origin,
      selectedCalendarIds,
    });
  } catch (err) {
    console.error("[google-calendar] save connection failed", describe(err));
    await giveBack();
    return "error";
  }
  return interviewsCalendarId ? "connected" : "connected_no_interviews";
}
