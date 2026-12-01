"use client";

import { useRef, useState, useTransition, type ReactElement, type ReactNode } from "react";
import type { ActionResult } from "@/app/_actions/action-result";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useCommonLabels } from "./admin-locale";
import { FieldError, FieldHelp, RequiredHint, describedBy } from "./field-output";
import { submitKeepingValues, useFocusFirstInvalid } from "./form-submit";
import { useNotify } from "./notify";

/**
 * The recipe (b) of `src/app/admin/AGENTS.md` (§5) as one component, for the
 * short forms of a record's screen: a window with a form that submits by
 * `onSubmit` (A15), keeps what was typed on a refusal, takes the focus to the
 * first field with a problem, closes on success only and says the result in a
 * notice. The fields come as a function of the errors, so each one can show
 * its own.
 */
export function FormDialog({
  trigger,
  title,
  description,
  submitLabel,
  action,
  children,
  className,
  onDone,
}: {
  /** The button that opens it, as an element (it becomes the `DialogTrigger`). */
  trigger: ReactElement;
  title: string;
  description: ReactNode;
  /** The verb and the object: "Marcar entrevista" (A10). */
  submitLabel: string;
  /** Composed by the caller with the id of the record: `(data) => save(id, data)`. */
  action: (data: FormData) => Promise<ActionResult<unknown>>;
  children: (errors: Record<string, string>) => ReactNode;
  className?: string;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const notify = useNotify();
  const common = useCommonLabels();
  useFocusFirstInvalid(form, errors);

  function onSubmit(data: FormData) {
    startTransition(async () => {
      const result = await action(data).catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        if (result.fieldErrors) notify.error(result.message);
        else notify.error(result.message, { action: { label: common.retry, onClick: () => form.current?.requestSubmit() } });
        return;
      }
      setErrors({});
      setOpen(false);
      notify.success(result.message ?? title);
      onDone?.();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setErrors({});
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={cn("sm:max-w-xl", className)}>
        <form ref={form} noValidate onSubmit={(event) => submitKeepingValues(event, onSubmit)} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-5">{children(errors)}</div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isPending}>
              {common.cancel}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? common.saving : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A labelled field with its help and its error, linked by `aria-describedby`
 * (A9). A text input by default, a textarea with `rows`.
 */
export function FormField({
  id,
  name,
  label,
  help,
  error,
  required,
  rows,
  className,
  ...input
}: {
  id: string;
  name: string;
  label: string;
  help?: ReactNode;
  error?: string;
  required?: boolean;
  rows?: number;
  className?: string;
  type?: string;
  defaultValue?: string | number;
  placeholder?: string;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  inputMode?: "numeric" | "text";
  accept?: string;
  lang?: string;
}) {
  const shared = {
    id,
    name,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy(help ? `${id}-help` : null, error ? `${id}-error` : null),
    "aria-required": required || undefined,
  };
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>
        {label}
        {required && <RequiredHint />}
      </Label>
      {rows ? (
        <Textarea {...shared} rows={rows} defaultValue={input.defaultValue} maxLength={input.maxLength} lang={input.lang} className="w-full" />
      ) : (
        <Input {...shared} {...input} className="w-full" />
      )}
      {help && <FieldHelp id={`${id}-help`}>{help}</FieldHelp>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}
