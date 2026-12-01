"use client";

/**
 * The week of the backoffice (spec admin-agenda), drawn by its own grid: a
 * column per day, the hours down, the all-day band on top. The server sends
 * the layout already in the configured zone (`@/lib/agenda/layout`), so this
 * file never computes a time.
 *
 * Keyboard: the free half hours are one stop, moved by the arrows (up and down
 * in a day, left and right across days, Home and End), and Enter opens the
 * form to schedule there. Each compromisso is a button of its own, which opens
 * it: those of "Entrevistas" can be moved and removed, the others only read.
 * On a phone, one day at a time, chosen above the grid.
 */

import Link from "next/link";
import { useRef, useState, useTransition, type KeyboardEvent } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AgendaItem, AgendaView } from "@/app/admin/agenda/agenda-data";
import type { AdminDictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { clock, slotsOf } from "@/lib/agenda/layout";
import { cn } from "@/lib/utils";
import { useCommonLabels } from "@/components/admin/admin-locale";
import { FieldError, FieldHelp, describedBy } from "@/components/admin/field-output";
import { FormField } from "@/components/admin/form-dialog";
import { submitKeepingValues, useFocusFirstInvalid } from "@/components/admin/form-submit";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Words = AdminDictionary["agenda"];
type Save = (data: FormData) => Promise<ActionResult>;

export type AgendaActions = { create: Save; move: Save; remove: Save };

/** Height of half an hour, in px. */
const SLOT = 28;
const STEP = 30;

const KIND_CLASS: Record<AgendaItem["kind"], string> = {
  interview: "border-l-4 border-l-primary bg-accent text-foreground",
  appointment: "border-l-4 border-l-primary bg-card text-foreground",
  personal: "border-l-4 border-l-border bg-muted text-foreground",
};

export function AgendaWeekView({
  view,
  words,
  timeZone,
  actions,
  openNew = false,
}: {
  view: AgendaView;
  words: Words;
  timeZone: string;
  actions: AgendaActions;
  openNew?: boolean;
}) {
  const { layout, dayNames } = view;
  const days = layout.days;
  const slots = slotsOf(layout.firstMinute, layout.lastMinute, STEP);
  const todayIndex = Math.max(0, days.findIndex((day) => day.today));
  const [shownDay, setShownDay] = useState(todayIndex);
  const [focus, setFocus] = useState({ day: todayIndex, slot: Math.max(0, slots.indexOf(9 * 60)) });
  const grid = useRef<HTMLDivElement>(null);
  const [creating, setCreating] = useState<{ start: string } | null>(openNew ? { start: "" } : null);
  const [opened, setOpened] = useState<AgendaItem | null>(null);
  const writable = view.google.ok;
  const empty = days.every((day) => day.allDay.length === 0 && day.timed.length === 0);

  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>) => {
    const delta: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    let next = focus;
    if (event.key in delta) {
      const [dx, dy] = delta[event.key];
      next = {
        day: Math.min(days.length - 1, Math.max(0, focus.day + dx)),
        slot: Math.min(slots.length - 1, Math.max(0, focus.slot + dy)),
      };
    } else if (event.key === "Home") next = { ...focus, slot: 0 };
    else if (event.key === "End") next = { ...focus, slot: slots.length - 1 };
    else return;
    event.preventDefault();
    setFocus(next);
    setShownDay(next.day);
    grid.current?.querySelector<HTMLButtonElement>(`[data-slot-key="${next.day}:${next.slot}"]`)?.focus();
  };

  const height = slots.length * SLOT;
  // The all-day band is as tall on every day, so the hours line up across them.
  const allDayHeight = Math.max(1, ...days.map((day) => day.allDay.length)) * (SLOT + 4) + 4;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label={view.heading} className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="icon">
            <Link href={`/admin/agenda?week=${view.previousWeek}`} aria-label={words.previous} title={words.previous}>
              <ChevronLeft aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/admin/agenda">{words.today}</Link>
          </Button>
          <Button asChild variant="outline" size="icon">
            <Link href={`/admin/agenda?week=${view.nextWeek}`} aria-label={words.next} title={words.next}>
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
          <h2 className="font-title text-xl font-[560]">{view.heading}</h2>
        </nav>
        {writable && (
          <Button onClick={() => setCreating({ start: "" })} data-agenda-create="">
            <CalendarPlus aria-hidden="true" />
            {words.form.create}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{fill(words.timeZone, { timeZone })}</p>

      {view.google.ok && view.google.skipped && <p className="text-sm">{view.google.skipped}</p>}
      {view.google.ok && empty && <p data-agenda-empty="">{words.empty}</p>}

      {/* On a phone, one day at a time. */}
      <div role="group" aria-label={words.days} className="flex flex-wrap gap-2 md:hidden">
        {days.map((day, index) => (
          <Button
            key={day.date}
            type="button"
            variant={index === shownDay ? "default" : "outline"}
            size="sm"
            aria-pressed={index === shownDay}
            aria-label={fill(words.showDay, { day: dayNames[day.date].long })}
            onClick={() => {
              setShownDay(index);
              setFocus((current) => ({ ...current, day: index }));
            }}
          >
            {dayNames[day.date].short}
          </Button>
        ))}
      </div>

      <p id="agenda-slot-hint" className="sr-only">
        {words.slotHint}
      </p>
      <div ref={grid} className="flex min-w-0 gap-2" data-agenda-grid="">
        <div aria-hidden="true" className="w-12 shrink-0">
          <div className="h-10" />
          <div style={{ height: allDayHeight }} />
          <div className="relative" style={{ height }}>
            {slots
              .filter((minute) => minute % 60 === 0)
              .map((minute) => (
                <span
                  key={minute}
                  className="absolute right-0 -translate-y-1/2 font-label text-xs text-muted-foreground"
                  style={{ top: ((minute - layout.firstMinute) / STEP) * SLOT }}
                >
                  {clock(minute)}
                </span>
              ))}
          </div>
        </div>

        {days.map((day, dayIndex) => (
          <section
            key={day.date}
            aria-label={dayNames[day.date].long}
            data-day={day.date}
            className={cn("min-w-0 flex-1", dayIndex === shownDay ? "block" : "hidden md:block")}
          >
            <h3 className={cn("flex h-10 items-end pb-1 text-sm", day.today ? "font-semibold" : "text-muted-foreground")}>
              {dayNames[day.date].long}
            </h3>
            <ul aria-label={words.allDay} className="space-y-1 overflow-hidden border-b border-border pb-1" style={{ height: allDayHeight }}>
              {day.allDay.map((item) => (
                <li key={item.key}>
                  <ItemButton item={item} words={words} onOpen={setOpened} className="w-full" />
                </li>
              ))}
            </ul>
            <div className="relative border-l border-border" style={{ height }}>
              <div role="group" aria-label={fill(words.grid, { day: dayNames[day.date].long })}>
                {slots.map((minute, slotIndex) => {
                  const active = focus.day === dayIndex && focus.slot === slotIndex;
                  const label = fill(words.slot, { day: dayNames[day.date].long, time: clock(minute) });
                  return (
                    <button
                      key={minute}
                      type="button"
                      data-slot-key={`${dayIndex}:${slotIndex}`}
                      tabIndex={active ? 0 : -1}
                      aria-label={label}
                      aria-describedby="agenda-slot-hint"
                      disabled={!writable}
                      onFocus={() => setFocus({ day: dayIndex, slot: slotIndex })}
                      onKeyDown={moveFocus}
                      onClick={() => setCreating({ start: `${day.date}T${clock(minute)}` })}
                      className={cn(
                        "absolute inset-x-0 block border-t border-border outline-none hover:bg-accent focus-visible:z-20 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:hover:bg-transparent",
                        minute % 60 === 0 ? "border-border" : "border-dashed",
                      )}
                      style={{ top: slotIndex * SLOT, height: SLOT }}
                    />
                  );
                })}
              </div>
              {day.timed.map((placed) => (
                <ItemButton
                  key={`${placed.entry.key}:${day.date}`}
                  item={placed.entry}
                  words={words}
                  onOpen={setOpened}
                  continues={placed.continuesBefore || placed.continuesAfter}
                  className="absolute z-10 overflow-hidden"
                  style={{
                    top: ((Math.max(placed.from, layout.firstMinute) - layout.firstMinute) / STEP) * SLOT,
                    height: Math.max(SLOT - 2, ((Math.min(placed.to, layout.lastMinute) - Math.max(placed.from, layout.firstMinute)) / STEP) * SLOT - 2),
                    left: `calc(${(placed.column / placed.columns) * 100}% + 2px)`,
                    width: `calc(${100 / placed.columns}% - 4px)`,
                  }}
                />
              ))}
              {layout.now && layout.now.date === day.date && layout.now.minute >= layout.firstMinute && layout.now.minute < layout.lastMinute && (
                <div
                  data-agenda-now=""
                  className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-destructive"
                  style={{ top: ((layout.now.minute - layout.firstMinute) / STEP) * SLOT }}
                >
                  <span className="sr-only">{fill(words.now, { time: clock(layout.now.minute) })}</span>
                </div>
              )}
            </div>
          </section>
        ))}
      </div>

      {creating && (
        <CreateDialog
          start={creating.start}
          view={view}
          words={words}
          timeZone={timeZone}
          action={actions.create}
          onClose={() => setCreating(null)}
        />
      )}
      {opened && (
        <ItemDialog item={opened} words={words} timeZone={timeZone} actions={actions} onClose={() => setOpened(null)} />
      )}
    </div>
  );
}

function ItemButton({
  item,
  words,
  onOpen,
  continues,
  className,
  style,
}: {
  item: AgendaItem;
  words: Words;
  onOpen: (item: AgendaItem) => void;
  continues?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      data-agenda-item={item.kind}
      data-pending={item.pending ? "" : undefined}
      aria-label={fill(words.open, { title: `${item.title}, ${item.when}` })}
      onClick={() => onOpen(item)}
      className={cn(
        "block border border-border px-1.5 py-0.5 text-left text-xs leading-tight outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
        KIND_CLASS[item.kind],
        item.pending && "border-dashed",
        className,
      )}
      style={style}
    >
      <span className="block truncate font-medium">{item.title}</span>
      <span className="block truncate font-label">
        {item.when}
        {continues && ` · ${words.continues}`}
      </span>
    </button>
  );
}

const LOOSE = "loose";
const INTERVIEW = "interview";

function CreateDialog({
  start,
  view,
  words,
  timeZone,
  action,
  onClose,
}: {
  start: string;
  view: AgendaView;
  words: Words;
  timeZone: string;
  action: Save;
  onClose: () => void;
}) {
  const f = words.form;
  const [link, setLink] = useState(view.planned.length > 0 ? INTERVIEW : LOOSE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const notify = useNotify();
  const common = useCommonLabels();
  useFocusFirstInvalid(form, errors);

  function onSubmit(data: FormData) {
    data.set("link", link);
    startTransition(async () => {
      const result = await action(data).catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        notify.error(result.message);
        return;
      }
      notify.success(result.message ?? f.created);
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form ref={form} noValidate onSubmit={(event) => submitKeepingValues(event, onSubmit)} className="grid gap-6">
          <DialogHeader>
            <DialogTitle>{f.title}</DialogTitle>
            <DialogDescription>{f.description}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="agenda-link">{f.link}</Label>
              <Select value={link} onValueChange={setLink}>
                <SelectTrigger id="agenda-link" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={INTERVIEW}>{f.interview}</SelectItem>
                  <SelectItem value={LOOSE}>{f.loose}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {link === INTERVIEW ? (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="agenda-interview">{f.choose}</Label>
                {view.planned.length > 0 ? (
                  <Select name="interviewId" defaultValue={view.planned[0].id}>
                    <SelectTrigger
                      id="agenda-interview"
                      className="w-full"
                      aria-invalid={Boolean(errors.interviewId)}
                      aria-describedby={describedBy("agenda-interview-help", errors.interviewId && "agenda-interview-error")}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {view.planned.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p id="agenda-interview">{f.noPlanned}</p>
                )}
                <FieldHelp id="agenda-interview-help">{f.chooseHelp}</FieldHelp>
                <FieldError id="agenda-interview-error">{errors.interviewId}</FieldError>
              </div>
            ) : (
              <FormField
                id="agenda-subject"
                name="subject"
                label={f.subject}
                help={f.subjectHelp}
                required
                maxLength={200}
                error={errors.subject}
                className="sm:col-span-2"
              />
            )}
            <FormField
              id="agenda-when"
              name="scheduledAt"
              type="datetime-local"
              required
              label={f.when}
              help={fill(f.whenHelp, { timeZone })}
              defaultValue={start}
              error={errors.scheduledAt}
            />
            <FormField
              id="agenda-duration"
              name="durationMin"
              type="number"
              inputMode="numeric"
              min={5}
              max={1440}
              step={5}
              label={f.duration}
              defaultValue={60}
              error={errors.durationMin}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
              {common.cancel}
            </Button>
            <Button type="submit" disabled={isPending || (link === INTERVIEW && view.planned.length === 0)}>
              {isPending ? common.saving : f.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ItemDialog({
  item,
  words,
  timeZone,
  actions,
  onClose,
}: {
  item: AgendaItem;
  words: Words;
  timeZone: string;
  actions: AgendaActions;
  onClose: () => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const notify = useNotify();
  const common = useCommonLabels();
  useFocusFirstInvalid(form, errors);

  const ids = (data: FormData) => {
    if (item.interviewId) data.set("interviewId", item.interviewId);
    if (item.eventId) data.set("eventId", item.eventId);
    if (item.calendarId) data.set("calendarId", item.calendarId);
    return data;
  };
  const run = (call: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await call().catch((): ActionResult => ({ ok: false, message: common.failed }));
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        notify.error(result.message);
        return;
      }
      if (result.message) notify.success(result.message);
      onClose();
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl" data-agenda-open={item.kind}>
        <DialogHeader>
          <DialogTitle>{item.title}</DialogTitle>
          <DialogDescription>
            {item.when}
            {item.pending && ` · ${words.pendingMark}`}
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">{words.calendar}</dt>
            <dd>{item.calendarName}</dd>
          </div>
          {item.location && (
            <div>
              <dt className="text-xs text-muted-foreground">{words.where}</dt>
              <dd className="break-words">{item.location}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap gap-2">
          {item.applicationId && (
            <Button asChild variant="outline">
              <Link href={`/admin/applications/${item.applicationId}`}>{words.openDossier}</Link>
            </Button>
          )}
          {item.htmlLink && /^https:\/\//.test(item.htmlLink) && (
            <Button asChild variant="outline">
              <a href={item.htmlLink} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden="true" />
                {words.openInGoogle}
              </a>
            </Button>
          )}
        </div>

        {item.editable ? (
          <form
            ref={form}
            noValidate
            onSubmit={(event) => submitKeepingValues(event, (data) => run(() => actions.move(ids(data))))}
            className="grid gap-5 border-t border-border pt-5"
          >
            <h3 className="font-medium">{words.move.title}</h3>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                id="agenda-move-when"
                name="scheduledAt"
                type="datetime-local"
                required
                label={words.form.when}
                help={fill(words.form.whenHelp, { timeZone })}
                defaultValue={item.startLocal}
                error={errors.scheduledAt}
              />
              <FormField
                id="agenda-move-duration"
                name="durationMin"
                type="number"
                inputMode="numeric"
                min={5}
                max={1440}
                step={5}
                label={words.form.duration}
                defaultValue={item.durationMin}
                error={errors.durationMin}
              />
            </div>
            <DialogFooter className="sm:justify-between">
              <RemoveButton item={item} words={words} pending={isPending} onRemove={() => run(() => actions.remove(ids(new FormData())))} />
              <Button type="submit" disabled={isPending}>
                {isPending ? common.saving : words.move.submit}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <p className="border-t border-border pt-4 text-sm">{fill(words.readOnly, { calendar: item.calendarName })}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RemoveButton({
  item,
  words,
  pending,
  onRemove,
}: {
  item: AgendaItem;
  words: Words;
  pending: boolean;
  onRemove: () => void;
}) {
  const common = useCommonLabels();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="destructive" disabled={pending}>
          {words.remove.trigger}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{fill(words.remove.title, { title: item.title })}</AlertDialogTitle>
          <AlertDialogDescription>
            {item.interviewId ? words.remove.interviewDescription : words.remove.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel autoFocus>{common.cancel}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onRemove}>
            {words.remove.submit}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
