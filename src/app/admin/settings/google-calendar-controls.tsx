"use client";

/**
 * The buttons of the Google Calendar card. Each one calls a Server Action in a
 * transition and shows the result as a toast (AGENTS.md §5, §7).
 *
 * Connecting is a navigation the client makes itself: the action returns
 * Google's address and `window.location.assign` goes there, so the CSP's
 * `form-action 'self'` never sees a cross-origin form submission.
 */

import { useState, useTransition } from "react";
import { CalendarCheck, CalendarX, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import {
  disconnectGoogleCalendar,
  findInterviewsCalendarAgain,
  saveGoogleCalendarSelection,
  startGoogleCalendarConnection,
} from "@/app/_actions/google-calendar";
import { FieldHelp } from "@/components/admin/field-output";
import { submitKeepingValues } from "@/components/admin/form-submit";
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

export function ConnectGoogleButton({ reconnect = false }: { reconnect?: boolean }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const res = await startGoogleCalendarConnection();
          if (!res.ok || !res.data) {
            toast.error(res.ok ? "Não foi possível iniciar a conexão." : res.message);
            return;
          }
          window.location.assign(res.data.url);
        })
      }
    >
      <CalendarCheck className="size-4" />
      {isPending ? "[ abrindo o google… ]" : reconnect ? "[ reconectar conta google ]" : "[ conectar conta google ]"}
    </Button>
  );
}

export function DisconnectGoogleButton({ account }: { account: string | null }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost">
          <CalendarX className="size-4" />
          [ desconectar ]
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desconectar a conta Google</AlertDialogTitle>
          <AlertDialogDescription>
            O acesso {account ? `de ${account} ` : ""}é revogado no Google e a credencial é apagada daqui. As
            entrevistas e os compromissos já criados em &quot;Entrevistas&quot; continuam onde estão.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>[ cancelar ]</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              startTransition(async () => {
                const res = await disconnectGoogleCalendar();
                if (!res.ok) {
                  toast.error(res.message);
                  return;
                }
                setOpen(false);
                toast.success(res.message ?? "Conta Google desconectada.");
              });
            }}
          >
            {isPending ? "[ desconectando… ]" : "[ desconectar ]"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function FindInterviewsCalendarButton() {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const res = await findInterviewsCalendarAgain();
          if (res.ok) toast.success(res.message ?? "Calendário encontrado.");
          else toast.error(res.message);
        })
      }
    >
      <Search className="size-4" />
      {isPending ? "[ procurando… ]" : "[ procurar de novo ]"}
    </Button>
  );
}

export type CalendarChoice = { id: string; name: string; primary: boolean; isInterviews: boolean; selected: boolean };

export function CalendarSelectionForm({ calendars }: { calendars: CalendarChoice[] }) {
  const [isPending, startTransition] = useTransition();

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      const res = await saveGoogleCalendarSelection(formData);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Calendários salvos.");
    });
  }

  return (
    <form onSubmit={(event) => submitKeepingValues(event, onSubmit)} className="space-y-3">
      <fieldset className="space-y-1.5" aria-describedby="google-calendars-help">
        <legend className="pb-1 text-muted-foreground">Calendários exibidos na semana</legend>
        {calendars.map((calendar) => {
          const id = `google-calendar-${calendar.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
          return (
            <div key={calendar.id} className="flex items-start gap-2 py-0.5">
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
                {calendar.primary && <span className="text-muted-foreground"> · principal</span>}
                {calendar.isInterviews && (
                  <span className="text-muted-foreground"> · sempre exibido; o único em que o backoffice escreve</span>
                )}
              </Label>
            </div>
          );
        })}
        <FieldHelp id="google-calendars-help">
          Só a leitura passa por aqui: nada destes calendários é gravado no banco, e os agentes veem um compromisso
          pessoal apenas como &quot;ocupado&quot;.
        </FieldHelp>
      </fieldset>
      <Button type="submit" size="sm" disabled={isPending}>
        <RefreshCw className="size-4" />
        {isPending ? "[ salvando… ]" : "[ salvar calendários ]"}
      </Button>
    </form>
  );
}
