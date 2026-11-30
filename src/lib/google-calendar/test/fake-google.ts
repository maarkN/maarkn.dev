import type { FetchLike } from "@/lib/google-calendar/http";

/**
 * An in-memory Google (OAuth + Calendar API) behind a `fetch`, for the tests
 * of the services. It answers in the shapes of the recorded responses in
 * `./recorded`, keeps every request for inspection, and fails on demand.
 *
 * It enforces the granted scopes as Google does: with `calendar.app.created`
 * the app creates calendars and writes only in those it created; a calendar
 * made by hand (even one the account owns, even one named "Entrevistas") is
 * only readable, through `calendar.events.readonly`.
 *
 * Tokens are made at run time and are obviously fake: no literal in the
 * repository looks like a Google credential.
 */

type Json = Record<string, unknown>;

export type RecordedRequest = {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: Json | null;
  form: URLSearchParams | null;
};

export type FakeCalendar = {
  id: string;
  summary: string;
  accessRole: string;
  primary?: boolean;
  timeZone?: string;
  /** "Ocultar da lista" in Google Calendar: left out of the list unless `showHidden=true`. */
  hidden?: boolean;
};

export type FakeEvent = Json & { id: string; etag: string; status: string };

type Failure = { status: number; body: Json; times: number; headers?: Record<string, string> };

export type Route =
  | "token"
  | "revoke"
  | "calendarList"
  | "calendarInsert"
  | "eventsList"
  | "eventGet"
  | "eventInsert"
  | "eventPatch"
  | "eventDelete";

/** What Google answers for the three scopes the app asks for, in Google's own order. */
export const SCOPES_GRANTED =
  "https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/calendar.events.readonly https://www.googleapis.com/auth/calendar.calendarlist.readonly";

export function createFakeGoogle(
  options: {
    calendars?: FakeCalendar[];
    scope?: string;
    /** The ids Google gives, in order, to the calendars the app creates. */
    appCalendarIds?: string[];
  } = {},
) {
  const requests: RecordedRequest[] = [];
  const calendars = new Map<string, FakeCalendar>(
    (options.calendars ?? [
      { id: "marco@example.com", summary: "marco@example.com", accessRole: "owner", primary: true, timeZone: "America/Sao_Paulo" },
      { id: "c_pessoal@group.calendar.google.com", summary: "Pessoal", accessRole: "owner" },
    ]).map((calendar) => [calendar.id, calendar]),
  );
  /**
   * Calendars this app made through `calendars.insert`, the only ones
   * `calendar.app.created` writes in. Every calendar of the fixtures was made
   * by hand.
   */
  const appCreated = new Set<string>();
  const events = new Map<string, Map<string, FakeEvent>>();
  const failures = new Map<Route, Failure[]>();
  const validRefresh = new Set<string>();
  const validAccess = new Set<string>();
  let seq = 0;
  let scope = options.scope ?? SCOPES_GRANTED;

  const issued = {
    refreshToken: `test-refresh-${"r".repeat(24)}-${Date.now().toString(36)}`,
    accessToken: "",
    code: "test-auth-code-0001",
  };
  validRefresh.add(issued.refreshToken);

  const newAccess = () => {
    seq += 1;
    const token = `test-access-${seq}-${"a".repeat(20)}`;
    validAccess.add(token);
    issued.accessToken = token;
    return token;
  };

  const json = (status: number, body: Json, headers: Record<string, string> = {}) =>
    new Response(status === 204 || status === 304 ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json", ...headers },
    });
  const apiError = (code: number, reason: string, message = reason) =>
    json(code, { error: { code, message, errors: [{ domain: "global", reason, message }] } });
  const insufficientScope = () => apiError(403, "insufficientPermissions", "Request had insufficient authentication scopes.");
  const appCalendarIds = [...(options.appCalendarIds ?? [])];

  const granted = (...names: string[]) => {
    const set = new Set(scope.split(/\s+/));
    return names.some((name) => set.has(`https://www.googleapis.com/auth/${name}`));
  };
  const appMade = (calendar: FakeCalendar) => appCreated.has(calendar.id) && granted("calendar.app.created");
  const scopeReads = (calendar: FakeCalendar) =>
    granted("calendar", "calendar.readonly", "calendar.events", "calendar.events.readonly") || appMade(calendar);
  const scopeWrites = (calendar: FakeCalendar) => granted("calendar", "calendar.events") || appMade(calendar);

  function calendarEvents(id: string): Map<string, FakeEvent> {
    let map = events.get(id);
    if (!map) {
      map = new Map();
      events.set(id, map);
    }
    return map;
  }

  function nextEtag() {
    seq += 1;
    return `"${3_600_000_000_000_000 + seq}"`;
  }

  function route(method: string, url: URL): { route: Route; calendarId?: string; eventId?: string } | null {
    if (url.host === "oauth2.googleapis.com" && url.pathname === "/token") return { route: "token" };
    if (url.host === "oauth2.googleapis.com" && url.pathname === "/revoke") return { route: "revoke" };
    if (url.host !== "www.googleapis.com") return null;
    const path = url.pathname.replace("/calendar/v3", "");
    if (path === "/users/me/calendarList") return { route: "calendarList" };
    if (path === "/calendars" && method === "POST") return { route: "calendarInsert" };
    const m = /^\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(path);
    if (!m) return null;
    const calendarId = decodeURIComponent(m[1]!);
    const eventId = m[2] ? decodeURIComponent(m[2]) : undefined;
    if (!eventId) return { route: method === "POST" ? "eventInsert" : "eventsList", calendarId };
    if (method === "PATCH") return { route: "eventPatch", calendarId, eventId };
    if (method === "DELETE") return { route: "eventDelete", calendarId, eventId };
    return { route: "eventGet", calendarId, eventId };
  }

  const fetch: FetchLike = async (input, init = {}) => {
    const url = new URL(input);
    const method = (init.method ?? "GET").toUpperCase();
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries((init.headers ?? {}) as Record<string, string>)) {
      headers[key.toLowerCase()] = value;
    }
    const raw = typeof init.body === "string" ? init.body : null;
    const form = headers["content-type"]?.includes("x-www-form-urlencoded") && raw ? new URLSearchParams(raw) : null;
    const body = headers["content-type"]?.includes("json") && raw ? (JSON.parse(raw) as Json) : null;
    requests.push({ method, url, headers, body, form });

    const match = route(method, url);
    if (!match) return json(404, { error: "no such route in the fake" });

    const queued = failures.get(match.route);
    if (queued && queued.length > 0) {
      const failure = queued[0]!;
      failure.times -= 1;
      if (failure.times <= 0) queued.shift();
      if (failure.status === 0) throw new TypeError("fetch failed");
      return json(failure.status, failure.body, failure.headers);
    }

    if (match.route === "token") {
      const grant = form?.get("grant_type");
      if (grant === "authorization_code") {
        if (form?.get("code") !== issued.code || !form?.get("code_verifier")) {
          return json(400, { error: "invalid_grant", error_description: "Bad Request" });
        }
        return json(200, {
          access_token: newAccess(),
          expires_in: 3599,
          refresh_token: issued.refreshToken,
          scope,
          token_type: "Bearer",
        });
      }
      if (grant === "refresh_token") {
        if (!validRefresh.has(form?.get("refresh_token") ?? "")) {
          return json(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
        }
        return json(200, { access_token: newAccess(), expires_in: 3599, scope, token_type: "Bearer" });
      }
      return json(400, { error: "unsupported_grant_type" });
    }

    if (match.route === "revoke") {
      const token = form?.get("token") ?? "";
      if (!validRefresh.has(token) && !validAccess.has(token)) {
        return json(400, { error: "invalid_token", error_description: "Token expired or revoked" });
      }
      validRefresh.delete(token);
      validAccess.clear();
      return json(200, {});
    }

    const bearer = (headers.authorization ?? "").replace(/^Bearer /, "");
    if (!validAccess.has(bearer)) return apiError(401, "authError", "Invalid Credentials");

    // Every event route names a calendar: gone from the account is a 404, and
    // the scope decides what may be read or written in it.
    const calendar = match.calendarId ? calendars.get(match.calendarId) : undefined;
    if (match.calendarId) {
      if (!calendar) return apiError(404, "notFound", "Not Found");
      const writing = match.route === "eventInsert" || match.route === "eventPatch" || match.route === "eventDelete";
      if (!(writing ? scopeWrites(calendar) : scopeReads(calendar))) return insufficientScope();
      if (writing && calendar.accessRole !== "owner" && calendar.accessRole !== "writer") {
        return apiError(403, "requiredAccessLevel", "You need to have writer access to this calendar.");
      }
    }

    switch (match.route) {
      case "calendarList":
        if (!granted("calendar", "calendar.readonly", "calendar.calendarlist", "calendar.calendarlist.readonly")) {
          return insufficientScope();
        }
        return json(200, {
          kind: "calendar#calendarList",
          items: [...calendars.values()]
            .filter((entry) => !entry.hidden || url.searchParams.get("showHidden") === "true")
            .map((entry) => ({ kind: "calendar#calendarListEntry", ...entry })),
        });
      case "calendarInsert": {
        if (!granted("calendar", "calendar.calendars", "calendar.app.created")) return insufficientScope();
        const id = appCalendarIds.shift() ?? `c_created${++seq}@group.calendar.google.com`;
        const created: FakeCalendar = { id, summary: String(body?.summary ?? ""), accessRole: "owner", timeZone: String(body?.timeZone ?? "") };
        calendars.set(id, created);
        appCreated.add(id);
        return json(200, { kind: "calendar#calendar", id, summary: created.summary, timeZone: created.timeZone });
      }
      case "eventsList": {
        const property = url.searchParams.get("privateExtendedProperty");
        const min = url.searchParams.get("timeMin");
        const max = url.searchParams.get("timeMax");
        const items = [...calendarEvents(match.calendarId!).values()].filter((event) => {
          if (event.status === "cancelled") return false;
          if (property) {
            const [key, value] = property.split("=");
            return ((event.extendedProperties as Json | undefined)?.private as Json | undefined)?.[key!] === value;
          }
          const start = new Date(String((event.start as Json).dateTime ?? `${(event.start as Json).date}T00:00:00Z`));
          const end = new Date(String((event.end as Json).dateTime ?? `${(event.end as Json).date}T00:00:00Z`));
          return (!min || end > new Date(min)) && (!max || start < new Date(max));
        });
        return json(200, { kind: "calendar#events", timeZone: url.searchParams.get("timeZone") ?? "America/Sao_Paulo", items });
      }
      case "eventGet": {
        const event = calendarEvents(match.calendarId!).get(match.eventId!);
        if (!event) return apiError(404, "notFound", "Not Found");
        if (headers["if-none-match"] && headers["if-none-match"] === event.etag) return json(304, {});
        return json(200, event);
      }
      case "eventInsert": {
        const id = `evt${++seq}`;
        const event: FakeEvent = {
          kind: "calendar#event",
          ...body,
          id,
          etag: nextEtag(),
          status: "confirmed",
          htmlLink: `https://www.google.com/calendar/event?eid=${id}`,
        };
        calendarEvents(match.calendarId!).set(id, event);
        return json(200, event);
      }
      case "eventPatch": {
        const map = calendarEvents(match.calendarId!);
        const event = map.get(match.eventId!);
        if (!event) return apiError(404, "notFound", "Not Found");
        const next: FakeEvent = { ...event, ...body, id: event.id, etag: nextEtag(), status: String(body?.status ?? event.status) };
        map.set(event.id, next);
        return json(200, next);
      }
      case "eventDelete": {
        const map = calendarEvents(match.calendarId!);
        const event = map.get(match.eventId!);
        if (!event || event.status === "cancelled") return apiError(410, "deleted", "Resource has been deleted");
        map.set(event.id, { ...event, status: "cancelled", etag: nextEtag() });
        return new Response(null, { status: 204 });
      }
    }
    return json(500, {});
  };

  return {
    fetch,
    requests,
    issued,
    calendars,
    /** Made by this app through `calendars.insert`. */
    createdByApp: (calendarId: string) => appCreated.has(calendarId),
    /** Make the next `times` calls to `route` answer `status` (0 = network failure). */
    fail(routeName: Route, status: number, body: Json = { error: { code: status, errors: [{ reason: "backendError" }] } }, times = 1, headers?: Record<string, string>) {
      const list = failures.get(routeName) ?? [];
      list.push({ status, body, times, headers });
      failures.set(routeName, list);
    },
    /** What Marco does on the phone. */
    putEvent(calendarId: string, event: Json & { id: string }) {
      const stored: FakeEvent = { status: "confirmed", ...event, etag: nextEtag() } as FakeEvent;
      calendarEvents(calendarId).set(event.id, stored);
      return stored;
    },
    moveEvent(calendarId: string, eventId: string, start: string, end: string) {
      const map = calendarEvents(calendarId);
      const event = map.get(eventId)!;
      map.set(eventId, { ...event, start: { dateTime: start }, end: { dateTime: end }, etag: nextEtag() });
    },
    deleteEvent(calendarId: string, eventId: string) {
      const map = calendarEvents(calendarId);
      const event = map.get(eventId)!;
      map.set(eventId, { ...event, status: "cancelled", etag: nextEtag() });
    },
    restoreEvent(calendarId: string, eventId: string) {
      const map = calendarEvents(calendarId);
      const event = map.get(eventId)!;
      map.set(eventId, { ...event, status: "confirmed", etag: nextEtag() });
    },
    eventsOf(calendarId: string) {
      return [...calendarEvents(calendarId).values()];
    },
    /** What Marco does with "Ocultar da lista" in Google Calendar: the calendar and its compromissos stay. */
    hideCalendar(calendarId: string) {
      const calendar = calendars.get(calendarId)!;
      calendars.set(calendarId, { ...calendar, hidden: true });
    },
    /** The account removed the app at myaccount.google.com. */
    revokeFromGoogle() {
      validRefresh.clear();
      validAccess.clear();
    },
    setGrantedScope(value: string) {
      scope = value;
    },
    /** The setup is over: what the test inspects starts here. */
    clearRequests() {
      requests.length = 0;
    },
    writes() {
      return requests.filter((request) => request.method !== "GET" && request.url.host === "www.googleapis.com");
    },
  };
}

export type FakeGoogle = ReturnType<typeof createFakeGoogle>;
