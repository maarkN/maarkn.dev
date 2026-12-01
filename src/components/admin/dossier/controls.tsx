"use client";

/**
 * The small controls of the dossier: each writes at once and says the result
 * in a notice (A8). The Server Actions come by prop, as references, with the id
 * apart (AGENTS.md §6); the words come from the page, in the language of the
 * screen.
 */

import { useState, useTransition } from "react";
import { ArrowDown, ArrowRightLeft, ArrowUp, CalendarX, RefreshCw } from "lucide-react";
import type { FunnelStage } from "@prisma/client";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AdminDictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { CLOSURE_REASONS, FUNNEL_STAGE_PHASES } from "@/lib/applications";
import { useCommonLabels } from "@/components/admin/admin-locale";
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Dossier = AdminDictionary["dossier"];
type Vocab = AdminDictionary["vocab"];

/** Runs an action and says how it went; `then` runs after a success. */
function useRun() {
  const [isPending, startTransition] = useTransition();
  const notify = useNotify();
  const common = useCommonLabels();
  const run = (call: () => Promise<ActionResult<unknown>>, then?: () => void) =>
    startTransition(async () => {
      const result = await call().catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (!result.ok) {
        notify.error(result.message);
        return;
      }
      if (result.message) notify.success(result.message);
      then?.();
    });
  return { isPending, run };
}

/* ── stage ────────────────────────────────────────────────────────────── */

/**
 * Draft, then "Mover estágio": every move writes a line of the history that
 * nobody deletes, so choosing in the list is not yet moving.
 */
export function StageSelect({
  id,
  stage,
  action,
  words,
  vocab,
}: {
  id: string;
  stage: FunnelStage;
  action: (id: string, stage: string) => Promise<ActionResult>;
  words: Dossier["stage"];
  vocab: Pick<Vocab, "stage" | "phase">;
}) {
  const [draft, setDraft] = useState<string>(stage);
  const { isPending, run } = useRun();
  const dirty = draft !== stage;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={draft} onValueChange={setDraft} disabled={isPending}>
        <SelectTrigger className="w-60" aria-label={words.label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FUNNEL_STAGE_PHASES.map((phase) => (
            <SelectGroup key={phase.key}>
              <SelectLabel>{vocab.phase[phase.key]}</SelectLabel>
              {phase.stages.map((value) => (
                <SelectItem key={value} value={value}>
                  {vocab.stage[value]}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {dirty && (
        <Button type="button" onClick={() => run(() => action(id, draft), undefined)} disabled={isPending}>
          <ArrowRightLeft aria-hidden="true" />
          {isPending ? words.moving : words.move}
        </Button>
      )}
    </div>
  );
}

/* ── closure reason ───────────────────────────────────────────────────── */

const NONE = "none";

/** The reason of a rejected or withdrawn application; elsewhere it says why there is none. */
export function ClosureReasonSelect({
  id,
  value,
  action,
  words,
  reasons,
}: {
  id: string;
  value: string | null;
  action: (id: string, reason: string) => Promise<ActionResult>;
  words: Dossier["closure"];
  reasons: Vocab["closureReason"];
}) {
  const [draft, setDraft] = useState(value ?? NONE);
  const { isPending, run } = useRun();
  const field = `closure-${id}`;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-2">
        <Label htmlFor={field}>{words.label}</Label>
        <Select value={draft} onValueChange={setDraft} disabled={isPending}>
          <SelectTrigger id={field} className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{words.none}</SelectItem>
            {CLOSURE_REASONS.map((reason) => (
              <SelectItem key={reason} value={reason}>
                {reasons[reason]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {draft !== (value ?? NONE) && (
        <Button type="button" onClick={() => run(() => action(id, draft))} disabled={isPending}>
          {words.save}
        </Button>
      )}
    </div>
  );
}

/* ── checklist ────────────────────────────────────────────────────────── */

/**
 * Writes at once: the item is binary, and a wrong click costs another click.
 * No optimistic state: the value comes back from the server.
 */
export function ChecklistToggle({
  itemId,
  done,
  label,
  action,
  words,
}: {
  itemId: string;
  done: boolean;
  label: string;
  action: (itemId: string, done: boolean) => Promise<ActionResult>;
  words: Pick<Dossier["checklist"], "complete" | "reopen">;
}) {
  const { isPending, run } = useRun();
  return (
    <Checkbox
      checked={done}
      disabled={isPending}
      aria-label={fill(done ? words.reopen : words.complete, { label })}
      onCheckedChange={(next) => run(() => action(itemId, next === true))}
    />
  );
}

/* ── interviews ───────────────────────────────────────────────────────── */

/** "Enviar de novo ao Google": the interview is written; only the compromisso is sent again. */
export function RetryCalendarButton({
  id,
  action,
  words,
}: {
  id: string;
  action: (interviewId: string) => Promise<ActionResult>;
  words: Pick<Dossier["interviews"], "retry" | "retrying">;
}) {
  const { isPending, run } = useRun();
  return (
    <Button type="button" variant="outline" size="sm" disabled={isPending} onClick={() => run(() => action(id))}>
      <RefreshCw aria-hidden="true" />
      {isPending ? words.retrying : words.retry}
    </Button>
  );
}

/** Up and down in the order of the process; the ends have no button to press. */
export function MoveInterviewButtons({
  id,
  name,
  first,
  last,
  action,
  words,
}: {
  id: string;
  name: string;
  first: boolean;
  last: boolean;
  action: (interviewId: string, direction: "up" | "down") => Promise<ActionResult>;
  words: Pick<Dossier["interviews"], "moveUp" | "moveDown">;
}) {
  const { isPending, run } = useRun();
  const up = fill(words.moveUp, { name });
  const down = fill(words.moveDown, { name });
  return (
    <span className="inline-flex gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={up}
        title={up}
        disabled={first || isPending}
        onClick={() => run(() => action(id, "up"))}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={down}
        title={down}
        disabled={last || isPending}
        onClick={() => run(() => action(id, "down"))}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
    </span>
  );
}

/**
 * Unscheduling asks first: it takes the compromisso out of Google. Nothing is
 * deleted, so the name is not typed; "Cancelar" has the focus.
 */
export function UnscheduleButton({
  id,
  name,
  action,
  words,
}: {
  id: string;
  name: string;
  action: (interviewId: string) => Promise<ActionResult>;
  words: Pick<Dossier["interviews"], "unschedule" | "unscheduleTitle" | "unscheduleDescription" | "unscheduleSubmit">;
}) {
  const [open, setOpen] = useState(false);
  const { isPending, run } = useRun();
  const common = useCommonLabels();
  const label = fill(words.unschedule, { name });
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label}>
          <CalendarX aria-hidden="true" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{fill(words.unscheduleTitle, { name })}</AlertDialogTitle>
          <AlertDialogDescription>{words.unscheduleDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>{common.cancel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              run(() => action(id), () => setOpen(false));
            }}
          >
            {isPending ? common.saving : words.unscheduleSubmit}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
