import { Untranslated } from "@/components/admin/admin-locale";
import { StateMessage } from "@/components/admin/table-pager";
import { HoloNotice } from "@/components/holo/notice";
import { dbConfigured } from "@/lib/db";
import { EMPTY, type Format } from "@/lib/format";
import { settingsCalendars } from "@/lib/google-calendar/agenda";
import { CALLBACK_MESSAGES, type CallbackOutcome } from "@/lib/google-calendar/connect";
import { GOOGLE_CALENDAR_SCOPES } from "@/lib/google-calendar/config";
import { readConnection } from "@/lib/google-calendar/session";
import {
  CalendarSelectionForm,
  ConnectGoogleButton,
  DisconnectGoogleButton,
  FindInterviewsCalendarButton,
  type GoogleWords,
} from "./google-calendar-controls";

/**
 * The minimum screen of the connection (the week itself is
 * `rebrand-11-admin-screens`): state, connect and disconnect, and which
 * calendars the week shows. Without the integration configured, it explains
 * what is missing and the rest of the backoffice is untouched.
 *
 * Its words are the settings' own, in the language of the screen (A4). What
 * Google or the connection answers when it fails (`calendars.message`,
 * `interviewsMessage`) comes from the library in Portuguese, the language the
 * agent reads too, and is marked as such.
 */

/** What each scope lets the backoffice do, in the words of the screen. */
const SCOPE_WORD: Record<(typeof GOOGLE_CALENDAR_SCOPES)[number], keyof GoogleWords["scopes"]> = {
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly": "calendarList",
  "https://www.googleapis.com/auth/calendar.events.readonly": "eventsRead",
  "https://www.googleapis.com/auth/calendar.app.created": "appCreated",
};

/** Where the OAuth return landed (`?google=`), as a notice. An unknown value shows nothing. */
function Outcome({ outcome, words }: { outcome: string | undefined; words: GoogleWords }) {
  if (!outcome || !Object.hasOwn(CALLBACK_MESSAGES, outcome)) return null;
  const known = outcome as Exclude<CallbackOutcome, "login">;
  return <HoloNotice tone={CALLBACK_MESSAGES[known].ok ? "ok" : "bad"} title={words.outcome[known]} />;
}

/** A failure the library wrote, in Portuguese. */
function LibraryReason({ message }: { message: string }) {
  return (
    <Untranslated>
      <StateMessage state="failed" message={message} />
    </Untranslated>
  );
}

export async function GoogleCalendarCard({
  outcome,
  words,
  format,
}: {
  outcome?: string;
  words: GoogleWords;
  /** The page's, in the language and time zone of the backoffice (A5). */
  format: Format;
}) {
  const state = await readConnection();
  const calendars = state.status === "connected" ? await settingsCalendars() : null;

  return (
    <div className="space-y-4">
      <Outcome outcome={outcome} words={words} />

      {(state.status === "off" || state.status === "key_missing") && (
        <p className="max-w-[64ch] text-muted-foreground">{words.config[state.status]}</p>
      )}

      {state.status === "no_db" && (
        <p className="max-w-[64ch] text-muted-foreground">{dbConfigured ? words.readFailed : words.noDatabase}</p>
      )}

      {state.status === "disconnected" && (
        <div className="space-y-3">
          <p className="text-muted-foreground">{words.asks}</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {GOOGLE_CALENDAR_SCOPES.map((scope) => (
              <li key={scope}>{words.scopes[SCOPE_WORD[scope]]}</li>
            ))}
          </ul>
          <p className="max-w-[64ch] text-muted-foreground">{words.handMade}</p>
          <ConnectGoogleButton words={words} />
        </div>
      )}

      {state.status === "reconnect" && (
        <div className="space-y-3">
          <StateMessage state="failed" message={words.reconnectReason[state.reason]} />
          <p className="max-w-[64ch] text-muted-foreground">{words.waiting}</p>
          <div className="flex flex-wrap gap-2">
            <ConnectGoogleButton words={words} reconnect />
            <DisconnectGoogleButton words={words} account={state.accountEmail} />
          </div>
        </div>
      )}

      {state.status === "connected" && (
        <div className="space-y-5">
          <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
            <dt className="text-muted-foreground">{words.account}</dt>
            <dd className="font-label text-sm break-all">{state.accountEmail ?? EMPTY}</dd>
            <dt className="text-muted-foreground">{words.since}</dt>
            <dd className="font-label text-sm">{format.formatDateTime(state.connectedAt)}</dd>
          </dl>

          {calendars && !calendars.ok && (
            <div className="space-y-3">
              <LibraryReason message={calendars.message} />
              {calendars.reconnect ? (
                <ConnectGoogleButton words={words} reconnect />
              ) : (
                <p className="text-muted-foreground">{words.reload}</p>
              )}
            </div>
          )}

          {calendars?.ok && (
            <>
              {calendars.interviewsMessage && (
                <div className="space-y-3">
                  <LibraryReason message={calendars.interviewsMessage} />
                  <FindInterviewsCalendarButton words={words} />
                </div>
              )}
              <CalendarSelectionForm words={words} calendars={calendars.calendars} />
            </>
          )}

          <DisconnectGoogleButton words={words} account={state.accountEmail} />
        </div>
      )}
    </div>
  );
}
