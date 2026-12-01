"use client";

/**
 * The buttons of the Google Calendar part of the settings. Each one calls a
 * Server Action in a transition and shows the result as a notice (AGENTS.md §5,
 * §7); the words come from the page, in the language of the screen (A4).
 *
 * Connecting is a navigation the client makes itself: the action returns
 * Google's address and `window.location.assign` goes there, so the CSP's
 * `form-action 'self'` never sees a cross-origin form submission.
 */

import { useRef, useState, useTransition } from "react";
import { CalendarCheck, CalendarX, RefreshCw, Search } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import {
  disconnectGoogleCalendar,
  findInterviewsCalendarAgain,
  saveGoogleCalendarSelection,
  startGoogleCalendarConnection,
} from "@/app/_actions/google-calendar";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { FieldHelp } from "@/components/admin/field-output";
import { submitKeepingValues } from "@/components/admin/form-submit";
import { useNotify } from "@/components/admin/notify";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { AdminDictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";

export type GoogleWords = AdminDictionary["settings"]["google"];

export function ConnectGoogleButton({ words, reconnect = false }: { words: GoogleWords; reconnect?: boolean }) {
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  const common = useCommonLabels();

  function connect() {
    startTransition(async () => {
      const res = await startGoogleCalendarConnection().catch(
        (): ActionResult<{ url: string }> => ({ ok: false, message: common.failed }),
      );
      if (!res.ok || !res.data) {
        notify.error(res.ok ? words.connectFailed : res.message, { action: { label: common.retry, onClick: connect } });
        return;
      }
      window.location.assign(res.data.url);
    });
  }

  return (
    <Button type="button" disabled={isPending} onClick={connect}>
      <CalendarCheck aria-hidden="true" />
      {isPending ? words.opening : reconnect ? words.reconnect : words.connect}
    </Button>
  );
}

export function DisconnectGoogleButton({ words, account }: { words: GoogleWords; account: string | null }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  const common = useCommonLabels();

  function run() {
    startTransition(async () => {
      const res = await disconnectGoogleCalendar().catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (!res.ok) {
        notify.error(res.message, { action: { label: common.retry, onClick: run } });
        return;
      }
      setOpen(false);
      notify.success(res.message ?? words.disconnected);
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost">
          <CalendarX aria-hidden="true" />
          {words.disconnect}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{words.disconnectTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {account ? fill(words.disconnectBody.account, { account }) : words.disconnectBody.noAccount}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{common.cancel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              // Held open to show the pending state and a refusal.
              event.preventDefault();
              run();
            }}
          >
            <CalendarX aria-hidden="true" />
            {isPending ? words.disconnecting : words.disconnect}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FindInterviewsCalendarButton({ words }: { words: GoogleWords }) {
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  const common = useCommonLabels();

  function find() {
    startTransition(async () => {
      const res = await findInterviewsCalendarAgain().catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (res.ok) notify.success(res.message ?? words.found);
      else notify.error(res.message, { action: { label: common.retry, onClick: find } });
    });
  }

  return (
    <Button type="button" variant="outline" disabled={isPending} onClick={find}>
      <Search aria-hidden="true" />
      {isPending ? words.finding : words.findAgain}
    </Button>
  );
}

export type CalendarChoice = { id: string; name: string; primary: boolean; isInterviews: boolean; selected: boolean };

export function CalendarSelectionForm({ words, calendars }: { words: GoogleWords; calendars: CalendarChoice[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  const common = useCommonLabels();

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      const res = await saveGoogleCalendarSelection(formData).catch(
        (): ActionResult => ({ ok: false, message: common.failed }),
      );
      if (!res.ok) {
        notify.error(res.message, { action: { label: common.retry, onClick: () => form.current?.requestSubmit() } });
        return;
      }
      // The action says how many calendars the week shows now.
      if (res.message) notify.success(res.message);
    });
  }

  return (
    <form ref={form} noValidate onSubmit={(event) => submitKeepingValues(event, onSubmit)} className="space-y-4">
      <fieldset className="space-y-1.5" aria-describedby="google-calendars-help">
        <legend className="pb-1 text-sm font-medium">{words.calendars}</legend>
        {calendars.map((calendar) => {
          const id = `google-calendar-${calendar.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
          return (
            <div key={calendar.id} className="flex items-start gap-3 py-1">
              <Checkbox
                id={id}
                name="calendarId"
                value={calendar.id}
                defaultChecked={calendar.selected}
                disabled={calendar.isInterviews}
                className="mt-0.5"
              />
              <Label htmlFor={id} className="min-w-0 font-normal">
                <span className="break-all">{calendar.name}</span>
                {calendar.primary && <span className="text-muted-foreground"> · {words.primary}</span>}
                {calendar.isInterviews && <span className="text-muted-foreground"> · {words.interviewsNote}</span>}
              </Label>
            </div>
          );
        })}
        <FieldHelp id="google-calendars-help">{words.calendarsHelp}</FieldHelp>
      </fieldset>
      <Button type="submit" disabled={isPending}>
        <RefreshCw aria-hidden="true" />
        {isPending ? common.saving : words.save}
      </Button>
    </form>
  );
}
