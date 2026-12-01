"use client";

/**
 * The windows of the dossier, each a `FormDialog` (recipe (b) of AGENTS.md §5):
 * record an event, edit the fields of decision, the company text and the
 * project context, record and schedule an interview, attach the sent document.
 * Dates and times are typed as wall time and read on the server, in the
 * configured zone (A5).
 */

import { useState } from "react";
import { CalendarClock, CalendarPlus, FilePlus2, Pencil, Plus } from "lucide-react";
import type { SponsorshipSignal } from "@prisma/client";
import type { ActionResult } from "@/app/_actions/action-result";
import type { AdminDictionary } from "@/i18n/config";
import { counted, fill } from "@/lib/admin/text";
import { APPLICATION_SOURCES, INTERVIEW_KIND_LABELS, SPONSORSHIP_SIGNALS } from "@/lib/applications";
import { SENT_DOCUMENT_KINDS, SENT_DOCUMENT_LIMIT_LABEL, SENT_DOCUMENT_MAX_BYTES } from "@/lib/sent-documents";
import { FieldError, FieldHelp, RequiredHint, describedBy } from "@/components/admin/field-output";
import { FormDialog, FormField } from "@/components/admin/form-dialog";
import { useAdminFormat } from "@/components/admin/admin-locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Dossier = AdminDictionary["dossier"];
type Vocab = AdminDictionary["vocab"];
type Save = (id: string, data: FormData) => Promise<ActionResult<unknown>>;

/** A select whose value travels in the form under `name`, with its label and error. */
function SelectField({
  id,
  name,
  label,
  options,
  defaultValue,
  error,
  help,
  required,
}: {
  id: string;
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue: string;
  error?: string;
  help?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {required && <RequiredHint />}
      </Label>
      <Select name={name} defaultValue={defaultValue}>
        <SelectTrigger
          id={id}
          className="w-full"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(help ? `${id}-help` : null, error ? `${id}-error` : null)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {help && <FieldHelp id={`${id}-help`}>{help}</FieldHelp>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

const NONE = "none";
const INHERIT = "inherit";

/* ── event ────────────────────────────────────────────────────────────── */

const LOGGABLE = [
  "note",
  "email_sent",
  "email_received",
  "reply_received",
  "application_sent",
  "follow_up",
  "call",
  "rejection_received",
  "offer_received",
  "other",
] as const;

const CHANNELS = ["email", "linkedin", "phone", "portal", "whatsapp", "other"] as const;

export function EventDialog({
  id,
  action,
  contacts,
  timeZone,
  words,
  vocab,
}: {
  id: string;
  action: Save;
  contacts: { id: string; name: string }[];
  timeZone: string;
  words: Dossier["event"];
  vocab: Pick<Vocab, "eventType" | "eventDirection" | "eventChannel">;
}) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" data-dossier-action="event">
          <CalendarPlus aria-hidden="true" />
          {words.open}
        </Button>
      }
      title={words.title}
      description={words.description}
      submitLabel={words.submit}
      action={(data) => action(id, data)}
      className="sm:max-w-2xl"
    >
      {(errors) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            id="event-type"
            name="type"
            label={words.type}
            required
            defaultValue="note"
            error={errors.type}
            options={LOGGABLE.map((value) => ({ value, label: vocab.eventType[value] }))}
          />
          <FormField
            id="event-when"
            name="occurredAt"
            type="datetime-local"
            label={words.when}
            help={fill(words.whenHelp, { timeZone })}
            error={errors.occurredAt}
          />
          <SelectField
            id="event-direction"
            name="direction"
            label={words.direction}
            defaultValue={NONE}
            options={[
              { value: NONE, label: words.noDirection },
              { value: "inbound", label: vocab.eventDirection.inbound },
              { value: "outbound", label: vocab.eventDirection.outbound },
            ]}
          />
          <SelectField
            id="event-channel"
            name="channel"
            label={words.channel}
            defaultValue={NONE}
            options={[{ value: NONE, label: words.noChannel }, ...CHANNELS.map((value) => ({ value, label: vocab.eventChannel[value] }))]}
          />
          {contacts.length > 0 && (
            <div className="sm:col-span-2">
              <SelectField
                id="event-contact"
                name="contactId"
                label={words.contact}
                defaultValue={NONE}
                error={errors.contactId}
                options={[{ value: NONE, label: words.noContact }, ...contacts.map((c) => ({ value: c.id, label: c.name }))]}
              />
            </div>
          )}
          <FormField id="event-subject" name="subject" label={words.subject} maxLength={300} error={errors.subject} className="sm:col-span-2" />
          <FormField id="event-body" name="bodyMd" label={words.body} rows={5} maxLength={20000} error={errors.bodyMd} className="sm:col-span-2" />
        </div>
      )}
    </FormDialog>
  );
}

/* ── fields of decision ───────────────────────────────────────────────── */

export type FieldsInitial = {
  roleTitle: string | null;
  market: string | null;
  source: string | null;
  sponsorship: SponsorshipSignal | null;
  priority: number | null;
  fit: string | null;
  targetSalary: string | null;
  /** `YYYY-MM-DD` (`toDateInputValue`). */
  appliedAt: string;
  followUp: string | null;
  outcomeReason: string | null;
  notesMd: string | null;
};

export function FieldsDialog({
  id,
  action,
  initial,
  inheritedVisa,
  words,
  vocab,
}: {
  id: string;
  action: Save;
  initial: FieldsInitial;
  inheritedVisa: SponsorshipSignal | null;
  words: Dossier["fields"];
  vocab: Pick<Vocab, "source" | "visa">;
}) {
  const sources: string[] = [...APPLICATION_SOURCES];
  if (initial.source && !sources.includes(initial.source)) sources.push(initial.source);
  const sourceLabel = (value: string) => (vocab.source as Record<string, string>)[value] ?? value;
  return (
    <FormDialog
      trigger={
        <Button variant="outline" data-dossier-action="fields">
          <Pencil aria-hidden="true" />
          {words.open}
        </Button>
      }
      title={words.title}
      description={words.description}
      submitLabel={words.submit}
      action={(data) => action(id, data)}
      className="sm:max-w-2xl"
    >
      {(errors) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="kf-role" name="roleTitle" label={words.role} defaultValue={initial.roleTitle ?? ""} maxLength={160} className="sm:col-span-2" />
          <FormField id="kf-market" name="market" label={words.market} defaultValue={initial.market ?? ""} maxLength={60} />
          <SelectField
            id="kf-source"
            name="source"
            label={words.source}
            defaultValue={initial.source ?? NONE}
            options={[{ value: NONE, label: words.noSource }, ...sources.map((value) => ({ value, label: sourceLabel(value) }))]}
          />
          <div className="sm:col-span-2">
            <SelectField
              id="kf-visa"
              name="sponsorship"
              label={words.visa}
              help={words.visaHelp}
              defaultValue={initial.sponsorship ?? INHERIT}
              options={[
                {
                  value: INHERIT,
                  label: inheritedVisa ? fill(words.inheritFrom, { value: vocab.visa[inheritedVisa] }) : words.inherit,
                },
                ...SPONSORSHIP_SIGNALS.map((value) => ({ value, label: vocab.visa[value] })),
              ]}
            />
          </div>
          <FormField
            id="kf-priority"
            name="priority"
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            label={words.priority}
            help={words.priorityHelp}
            defaultValue={initial.priority ?? ""}
            error={errors.priority}
          />
          <FormField id="kf-fit" name="fit" label={words.fit} defaultValue={initial.fit ?? ""} maxLength={60} />
          <FormField id="kf-applied" name="appliedAt" type="date" label={words.appliedAt} defaultValue={initial.appliedAt} error={errors.appliedAt} />
          <FormField id="kf-salary" name="targetSalary" label={words.targetSalary} defaultValue={initial.targetSalary ?? ""} maxLength={200} />
          <FormField id="kf-follow" name="followUp" label={words.followUp} defaultValue={initial.followUp ?? ""} maxLength={200} className="sm:col-span-2" />
          <FormField
            id="kf-outcome"
            name="outcomeReason"
            label={words.outcomeReason}
            defaultValue={initial.outcomeReason ?? ""}
            maxLength={300}
            className="sm:col-span-2"
          />
          <FormField id="kf-notes" name="notesMd" label={words.notes} rows={6} maxLength={20000} defaultValue={initial.notesMd ?? ""} className="sm:col-span-2" />
        </div>
      )}
    </FormDialog>
  );
}

/* ── texts ────────────────────────────────────────────────────────────── */

/**
 * The company text or the project context. The company text belongs to the
 * company: the window says in how many applications it shows before saving.
 */
export function TextDialog({
  id,
  kind,
  name,
  value,
  reach,
  action,
  words,
}: {
  id: string;
  kind: "company" | "project";
  /** The company's name, for the title. */
  name: string;
  value: string | null;
  /** Applications of the company; only for `company`. */
  reach?: number;
  action: Save;
  words: Dossier["text"];
}) {
  const company = kind === "company";
  const label = company ? words.editCompany : words.editProject;
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm" data-dossier-action={`text-${kind}`}>
          <Pencil aria-hidden="true" />
          {label}
        </Button>
      }
      title={company ? fill(words.companyTitle, { name }) : words.projectTitle}
      description={
        <>
          {company ? words.companyDescription : words.projectDescription}
          {company && reach !== undefined && (
            <strong className="mt-2 block font-medium text-foreground" data-shared-text="">
              {counted(words.shared, reach)}
            </strong>
          )}
        </>
      }
      submitLabel={company ? words.saveCompany : words.saveProject}
      action={(data) => action(id, data)}
      className="sm:max-w-2xl"
    >
      {(errors) => (
        <FormField
          id={`text-${kind}`}
          name="text"
          label={words.field}
          help={words.fieldHelp}
          rows={12}
          maxLength={20000}
          defaultValue={value ?? ""}
          error={errors.text}
        />
      )}
    </FormDialog>
  );
}

/* ── interviews ───────────────────────────────────────────────────────── */

const KINDS = Object.keys(INTERVIEW_KIND_LABELS);

export function AddInterviewDialog({
  id,
  action,
  timeZone,
  words,
  kinds,
}: {
  id: string;
  action: Save;
  timeZone: string;
  words: Dossier["interviews"];
  kinds: Vocab["interviewKind"];
}) {
  return (
    <FormDialog
      trigger={
        <Button data-dossier-action="add-interview">
          <Plus aria-hidden="true" />
          {words.add}
        </Button>
      }
      title={words.addTitle}
      description={words.addDescription}
      submitLabel={words.add}
      action={(data) => action(id, data)}
    >
      {(errors) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            id="interview-kind"
            name="kind"
            label={words.kind}
            required
            defaultValue="screening"
            error={errors.kind}
            options={KINDS.map((value) => ({ value, label: (kinds as Record<string, string>)[value] ?? value }))}
          />
          <FormField
            id="interview-round"
            name="round"
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            label={words.roundField}
            help={words.roundHelp}
            error={errors.round}
          />
          <FormField
            id="interview-when"
            name="scheduledAt"
            type="datetime-local"
            label={words.when}
            help={fill(words.whenHelp, { timeZone })}
            error={errors.scheduledAt}
          />
          <FormField
            id="interview-duration"
            name="durationMin"
            type="number"
            inputMode="numeric"
            min={5}
            max={1440}
            step={5}
            label={words.durationField}
            defaultValue={60}
            error={errors.durationMin}
          />
        </div>
      )}
    </FormDialog>
  );
}

/** Marks a planned interview, or moves a scheduled one. */
export function ScheduleDialog({
  id,
  name,
  current,
  durationMin,
  action,
  timeZone,
  words,
}: {
  id: string;
  name: string;
  /** The current wall time, `YYYY-MM-DDTHH:mm`, when it is scheduled. */
  current: string | null;
  durationMin: number | null;
  action: Save;
  timeZone: string;
  words: Dossier["interviews"];
}) {
  const again = current !== null;
  const label = fill(again ? words.reschedule : words.schedule, { name });
  return (
    <FormDialog
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={label} title={label} data-dossier-action="schedule">
          <CalendarClock aria-hidden="true" />
        </Button>
      }
      title={fill(again ? words.rescheduleTitle : words.scheduleTitle, { name })}
      description={words.scheduleDescription}
      submitLabel={again ? words.rescheduleSubmit : words.scheduleSubmit}
      action={(data) => {
        data.set("mode", again ? "reschedule" : "schedule");
        return action(id, data);
      }}
    >
      {(errors) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            id={`schedule-${id}-when`}
            name="scheduledAt"
            type="datetime-local"
            required
            label={words.when}
            help={fill(words.whenHelp, { timeZone })}
            defaultValue={current ?? ""}
            error={errors.scheduledAt}
          />
          <FormField
            id={`schedule-${id}-duration`}
            name="durationMin"
            type="number"
            inputMode="numeric"
            min={5}
            max={1440}
            step={5}
            label={words.durationField}
            defaultValue={durationMin ?? 60}
            error={errors.durationMin}
          />
        </div>
      )}
    </FormDialog>
  );
}

/* ── sent document ────────────────────────────────────────────────────── */

/**
 * Attaches the PDF the recruiter received. A file over the limit is refused
 * here, before it travels, with the same sentence the server gives.
 */
export function AttachDocumentDialog({
  id,
  action,
  today,
  words,
  kinds,
}: {
  id: string;
  action: Save;
  /** `YYYY-MM-DD` in the configured zone. */
  today: string;
  words: Dossier["documents"];
  kinds: Vocab["sentDocumentKind"];
}) {
  const { formatNumber } = useAdminFormat();
  const [tooLarge, setTooLarge] = useState<string | null>(null);
  return (
    <FormDialog
      trigger={
        <Button data-dossier-action="attach">
          <FilePlus2 aria-hidden="true" />
          {words.attach}
        </Button>
      }
      title={words.attachTitle}
      description={fill(words.attachDescription, { limit: SENT_DOCUMENT_LIMIT_LABEL })}
      submitLabel={words.attachSubmit}
      action={async (data) => {
        const file = data.get("file");
        if (file instanceof File && file.size > SENT_DOCUMENT_MAX_BYTES) {
          const message = fill(words.errors.too_large, {
            size: `${formatNumber(Math.round((file.size / (1024 * 1024)) * 10) / 10)} MB`,
            limit: SENT_DOCUMENT_LIMIT_LABEL,
          });
          setTooLarge(message);
          return { ok: false, message, fieldErrors: { file: message } };
        }
        setTooLarge(null);
        return action(id, data);
      }}
      onDone={() => setTooLarge(null)}
    >
      {(errors) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            id="sent-kind"
            name="kind"
            label={words.kind}
            required
            defaultValue="cv"
            error={errors.kind}
            options={SENT_DOCUMENT_KINDS.map((value) => ({ value, label: kinds[value] }))}
          />
          <FormField
            id="sent-at"
            name="sentAt"
            type="date"
            required
            label={words.sentAtField}
            help={words.sentAtHelp}
            defaultValue={today}
            error={errors.sentAt}
          />
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="sent-file">
              {words.file}
              <RequiredHint />
            </Label>
            <Input
              id="sent-file"
              name="file"
              type="file"
              accept="application/pdf,.pdf"
              className="w-full"
              aria-invalid={Boolean(errors.file ?? tooLarge)}
              aria-required
              aria-describedby={describedBy("sent-file-help", (errors.file ?? tooLarge) ? "sent-file-error" : null)}
              onChange={() => {
                if (tooLarge) setTooLarge(null);
              }}
            />
            <FieldHelp id="sent-file-help">{fill(words.fileHelp, { limit: SENT_DOCUMENT_LIMIT_LABEL })}</FieldHelp>
            <FieldError id="sent-file-error">{errors.file ?? tooLarge ?? undefined}</FieldError>
          </div>
        </div>
      )}
    </FormDialog>
  );
}
