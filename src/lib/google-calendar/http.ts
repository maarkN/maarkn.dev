import type { z } from "zod";

/**
 * The one way this app talks to Google: a `fetch` with a short time limit, a
 * few retries with backoff for what is worth retrying, and the response checked
 * against a schema before anyone reads it. No SDK (design: five calls do not
 * pay for `googleapis` on the server).
 *
 * What it never does: put a token, a response body or a query string in an
 * error. The errors carry a status, a stable reason and a message in pt-BR
 * ready for the screen; the request and the response stay here.
 */

export type GoogleErrorReason =
  /** 401: the access token is no longer accepted. The caller refreshes once. */
  | "unauthorized"
  /** 400 `invalid_grant` from the token endpoint: the access was revoked. */
  | "invalid_grant"
  /** 403 without quota: the scopes do not allow it, or the calendar is not writable. */
  | "forbidden"
  | "not_found"
  | "gone"
  | "rate_limited"
  /** 5xx, network failure or time limit, after the retries. */
  | "unavailable"
  | "bad_request"
  /** The body did not match the schema. */
  | "invalid_response";

const MESSAGES: Record<GoogleErrorReason, string> = {
  unauthorized: "O Google não aceitou a credencial.",
  invalid_grant: "O Google revogou o acesso: conecte a conta de novo.",
  forbidden: "O Google recusou a operação: a conta não deu essa permissão.",
  not_found: "O Google não encontrou o item pedido.",
  gone: "O item foi apagado no Google.",
  rate_limited: "O Google pediu para esperar: tente de novo em instantes.",
  unavailable: "O Google não respondeu: tente de novo em instantes.",
  bad_request: "O Google recusou a requisição.",
  invalid_response: "O Google respondeu num formato inesperado.",
};

export class GoogleApiError extends Error {
  constructor(
    readonly reason: GoogleErrorReason,
    readonly status: number | null,
    /** Google's short code (`insufficientPermissions`, `rateLimitExceeded`), never free text. */
    readonly code: string | null = null,
  ) {
    super(MESSAGES[reason]);
    this.name = "GoogleApiError";
  }

  /** Worth another attempt later: the pending stays and "tentar de novo" makes sense. */
  get retryable(): boolean {
    return this.reason === "unavailable" || this.reason === "rate_limited";
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type RequestOptions<T> = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  url: string;
  query?: Record<string, string | number | boolean | undefined>;
  accessToken?: string;
  json?: unknown;
  form?: Record<string, string>;
  /** Conditional GET: 304 comes back as `{ notModified: true }`. */
  ifNoneMatch?: string;
  schema: z.ZodType<T>;
  /** Per attempt. */
  timeoutMs?: number;
  /** Retries after the first attempt. */
  retries?: number;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

export type GoogleResponse<T> =
  | { notModified: false; status: number; data: T }
  | { notModified: true; status: 304 };

export const DEFAULT_TIMEOUT_MS = 6_000;
export const DEFAULT_RETRIES = 2;
const MAX_BACKOFF_MS = 4_000;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 250 ms, 500 ms, 1 s… with jitter, or what `Retry-After` asks for, up to 4 s. */
export function backoffMs(attempt: number, retryAfter: string | null, random = Math.random): number {
  const asked = retryAfter ? Number.parseInt(retryAfter, 10) : Number.NaN;
  if (Number.isFinite(asked) && asked >= 0) return Math.min(asked * 1000, MAX_BACKOFF_MS);
  const base = 250 * 2 ** attempt;
  return Math.min(base + Math.floor(random() * base * 0.5), MAX_BACKOFF_MS);
}

function buildUrl(url: string, query: RequestOptions<unknown>["query"]): string {
  if (!query) return url;
  const target = new URL(url);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) target.searchParams.set(key, String(value));
  }
  return target.toString();
}

/** Google's error body: `{ error: { code, errors: [{ reason }] } }` or the OAuth `{ error: "invalid_grant" }`. */
async function errorCode(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as {
      error?: string | { errors?: { reason?: unknown }[]; status?: unknown };
    };
    if (typeof body.error === "string") return body.error.slice(0, 60);
    const reason = body.error?.errors?.[0]?.reason;
    if (typeof reason === "string") return reason.slice(0, 60);
    return typeof body.error?.status === "string" ? body.error.status.slice(0, 60) : null;
  } catch {
    return null;
  }
}

const QUOTA_CODES = new Set(["rateLimitExceeded", "userRateLimitExceeded", "quotaExceeded"]);

function classify(status: number, code: string | null): GoogleErrorReason {
  if (status === 401) return "unauthorized";
  if (status === 429) return "rate_limited";
  if (status === 403) return code && QUOTA_CODES.has(code) ? "rate_limited" : "forbidden";
  if (status === 404) return "not_found";
  if (status === 410) return "gone";
  if (status === 400 && code === "invalid_grant") return "invalid_grant";
  if (status >= 500) return "unavailable";
  return "bad_request";
}

export async function googleRequest<T>(options: RequestOptions<T>): Promise<GoogleResponse<T>> {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const sleep = options.sleep ?? defaultSleep;
  const retries = options.retries ?? DEFAULT_RETRIES;
  const url = buildUrl(options.url, options.query);

  const headers: Record<string, string> = { accept: "application/json" };
  if (options.accessToken) headers.authorization = `Bearer ${options.accessToken}`;
  if (options.ifNoneMatch) headers["if-none-match"] = options.ifNoneMatch;
  let body: string | undefined;
  if (options.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if (options.form) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(options.form).toString();
  }

  let last: GoogleApiError = new GoogleApiError("unavailable", null);
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    let response: Response;
    try {
      response = await doFetch(url, {
        method: options.method ?? "GET",
        headers,
        body,
        signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      // Network failure or time limit. The error itself is dropped: it can
      // carry the URL, and the URL can carry a token (`revoke?token=`).
      last = new GoogleApiError("unavailable", null);
      if (attempt < retries) await sleep(backoffMs(attempt, null));
      continue;
    }

    if (response.status === 304) return { notModified: true, status: 304 };

    if (response.ok) {
      if (response.status === 204) {
        const parsed = options.schema.safeParse({});
        if (parsed.success) return { notModified: false, status: 204, data: parsed.data };
        throw new GoogleApiError("invalid_response", 204);
      }
      let raw: unknown;
      try {
        const text = await response.text();
        raw = text ? JSON.parse(text) : {};
      } catch {
        throw new GoogleApiError("invalid_response", response.status);
      }
      const parsed = options.schema.safeParse(raw);
      if (!parsed.success) throw new GoogleApiError("invalid_response", response.status);
      return { notModified: false, status: response.status, data: parsed.data };
    }

    const code = await errorCode(response);
    last = new GoogleApiError(classify(response.status, code), response.status, code);
    if (!last.retryable || attempt >= retries) throw last;
    await sleep(backoffMs(attempt, response.headers.get("retry-after")));
  }
  throw last;
}
