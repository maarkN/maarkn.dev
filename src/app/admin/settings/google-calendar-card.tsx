import { settingsCalendars } from "@/lib/google-calendar/agenda";
import { CALLBACK_MESSAGES, type CallbackOutcome } from "@/lib/google-calendar/connect";
import { GOOGLE_CALENDAR_SCOPES, INTERVIEWS_CALENDAR_NAME } from "@/lib/google-calendar/config";
import { readConnection } from "@/lib/google-calendar/session";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CalendarSelectionForm,
  ConnectGoogleButton,
  DisconnectGoogleButton,
  FindInterviewsCalendarButton,
} from "./google-calendar-controls";

/**
 * The minimum screen of the connection (the week itself is
 * `rebrand-11-admin-screens`): state, connect and disconnect, and which
 * calendars the week shows. Without the integration configured, it explains
 * what is missing and the rest of the backoffice is untouched.
 */

/** What each scope lets the backoffice do, in the words of the screen. */
const SCOPE_TEXT: Record<(typeof GOOGLE_CALENDAR_SCOPES)[number], string> = {
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly": "ver a lista de calendários",
  "https://www.googleapis.com/auth/calendar.events.readonly": "ler os compromissos, sem poder alterá-los",
  "https://www.googleapis.com/auth/calendar.app.created": `criar o calendário "${INTERVIEWS_CALENDAR_NAME}" e escrever só nos calendários que ele mesmo criou`,
};

function Notice({ outcome }: { outcome: string | undefined }) {
  if (!outcome || !Object.hasOwn(CALLBACK_MESSAGES, outcome)) return null;
  const message = CALLBACK_MESSAGES[outcome as Exclude<CallbackOutcome, "login">];
  return (
    <p role="status" className={message.ok ? "text-foreground" : "text-destructive"}>
      {message.ok ? "✓ " : "✗ "}
      {message.text}
    </p>
  );
}

export async function GoogleCalendarCard({ outcome }: { outcome?: string }) {
  const state = await readConnection();
  const calendars = state.status === "connected" ? await settingsCalendars() : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Google Calendar</CardTitle>
        <CardDescription>
          A semana do backoffice lê os compromissos ao vivo, sem copiá-los, e só escreve no calendário &quot;
          {INTERVIEWS_CALENDAR_NAME}&quot;: sem participantes e sem convite para ninguém.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Notice outcome={outcome} />

        {(state.status === "off" || state.status === "key_missing" || state.status === "no_db") && (
          <p className="text-muted-foreground">{state.message}</p>
        )}

        {state.status === "disconnected" && (
          <div className="space-y-3">
            <p className="text-muted-foreground">Nenhuma conta conectada. A conexão pede ao Google para:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {GOOGLE_CALENDAR_SCOPES.map((scope) => (
                <li key={scope}>{SCOPE_TEXT[scope]}</li>
              ))}
            </ul>
            <p className="text-muted-foreground">
              Um calendário &quot;{INTERVIEWS_CALENDAR_NAME}&quot; criado à mão não serve: o Google só deixa o
              backoffice escrever no que ele criou.
            </p>
            <ConnectGoogleButton />
          </div>
        )}

        {state.status === "reconnect" && (
          <div className="space-y-3">
            <p className="text-destructive">{state.message}</p>
            <p className="text-muted-foreground">
              As entrevistas continuam no backoffice; só a semana e os compromissos novos esperam a reconexão.
            </p>
            <div className="flex flex-wrap gap-2">
              <ConnectGoogleButton reconnect />
              <DisconnectGoogleButton account={state.accountEmail} />
            </div>
          </div>
        )}

        {state.status === "connected" && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="w-20 shrink-0 text-muted-foreground">Conta</span>
                <span className="break-all">{state.accountEmail ?? "—"}</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="w-20 shrink-0 text-muted-foreground">Desde</span>
                <span className="tabular-nums">{formatDateTime(state.connectedAt)}</span>
              </div>
            </div>

            {calendars && !calendars.ok && (
              <div className="space-y-2">
                <p className="text-destructive">{calendars.message}</p>
                {calendars.reconnect ? (
                  <ConnectGoogleButton reconnect />
                ) : (
                  <p className="text-muted-foreground">Recarregue a página para tentar de novo.</p>
                )}
              </div>
            )}

            {calendars?.ok && (
              <>
                {calendars.interviewsMessage && (
                  <div className="space-y-2">
                    <p className="text-destructive">{calendars.interviewsMessage}</p>
                    <FindInterviewsCalendarButton />
                  </div>
                )}
                <CalendarSelectionForm calendars={calendars.calendars} />
              </>
            )}

            <DisconnectGoogleButton account={state.accountEmail} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
