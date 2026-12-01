/**
 * The dossier of an application (docs/design/backoffice.md): its summary, and
 * the page with everything, in nine tabs. Server-safe: the tabs are Radix
 * (`ui/tabs`), but what is inside each one is rendered here, on the server,
 * from the one reading of `getApplicationDossier`. The controls that write are
 * the client components of `./controls` and `./dialogs`, given the Server
 * Actions by reference.
 *
 * Every part says what it is when it is empty, and how it gets filled: a new
 * application has nothing but the company and the job, and a blank part must
 * not look like a screen that failed.
 */

import { ExternalLink, ShieldAlert } from "lucide-react";
import type { ActionResult } from "@/app/_actions/action-result";
import type { ApplicationDossier } from "@/app/admin/applications/[id]/dossier";
import type { AdminDictionary } from "@/i18n/config";
import { counted, fill } from "@/lib/admin/text";
import { EMPTY, type Format } from "@/lib/format";
import { orderSentDocuments, sentDocumentPath } from "@/lib/sent-documents";
import { localDateTime } from "@/lib/wall-time";
import { cn } from "@/lib/utils";
import { StageLabel } from "@/components/admin/stage";
import { StatusWord } from "@/components/admin/status-word";
import { StateMessage } from "@/components/admin/table-pager";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ChecklistToggle,
  ClosureReasonSelect,
  MoveInterviewButtons,
  RetryCalendarButton,
  UnscheduleButton,
} from "./controls";
import { AddInterviewDialog, AttachDocumentDialog, ScheduleDialog, TextDialog } from "./dialogs";

export type DossierWords = AdminDictionary["dossier"];
export type DossierVocab = AdminDictionary["vocab"];
type Save = (id: string, data: FormData) => Promise<ActionResult<unknown>>;

/** The Server Actions of the dossier, as references (AGENTS.md §6). */
export type DossierActions = {
  checklist: (itemId: string, done: boolean) => Promise<ActionResult>;
  companyText: Save;
  projectContext: Save;
  closureReason: (id: string, reason: string) => Promise<ActionResult>;
  retryCalendar: (interviewId: string) => Promise<ActionResult>;
  addInterview: Save;
  moveInterview: (interviewId: string, direction: "up" | "down") => Promise<ActionResult>;
  scheduleInterview: Save;
  unscheduleInterview: (interviewId: string) => Promise<ActionResult>;
  attachDocument: Save;
};

export type DossierProps = {
  app: ApplicationDossier;
  companyApplications: number;
  readAt: Date;
  words: DossierWords;
  vocab: DossierVocab;
  format: Format;
  timeZone: string;
};

export const DOSSIER_TABS = [
  "summary",
  "jobCompany",
  "interviews",
  "history",
  "documents",
  "requirements",
  "screening",
  "honesty",
  "checklist",
] as const;
export type DossierTab = (typeof DOSSIER_TABS)[number];

export function isDossierTab(value: unknown): value is DossierTab {
  return typeof value === "string" && (DOSSIER_TABS as readonly string[]).includes(value);
}

/* ── pieces ───────────────────────────────────────────────────────────── */

const label = (map: Record<string, string>, value: string | null | undefined) =>
  value ? (map[value] ?? value) : EMPTY;

function Section({
  title,
  actions,
  description,
  children,
  className,
}: {
  title: string;
  actions?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <h2 className="font-title text-xl font-[560]">{title}</h2>
          {description && <p className="max-w-[72ch] text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

/** A text of the vault: shown as written, line breaks kept, never as HTML. */
function Prose({ value, lang }: { value: string; lang?: string }) {
  return (
    <p lang={lang} className="max-w-[80ch] text-sm break-words whitespace-pre-wrap">
      {value}
    </p>
  );
}

function Empty({ children }: { children: string }) {
  return <StateMessage state="empty" message={children} className="text-sm" />;
}

function Facts({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-sm break-words">{item.value ?? EMPTY}</dd>
        </div>
      ))}
    </dl>
  );
}

function ExternalAnchor({ href, children }: { href: string | null | undefined; children: React.ReactNode }) {
  if (!href || !/^https?:\/\//i.test(href)) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-brand underline-offset-4 hover:underline">
      {children}
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  );
}

function bytes(value: number | null, format: Format): string {
  if (value === null) return EMPTY;
  if (value < 1024) return `${format.formatNumber(value)} B`;
  if (value < 1024 * 1024) return `${format.formatNumber(Math.round(value / 1024))} kB`;
  return `${format.formatNumber(Math.round((value / (1024 * 1024)) * 10) / 10)} MB`;
}

/** The name of a step of the process: "Técnica, rodada 2". */
function interviewName(row: { kind: string; round: number | null }, words: DossierWords, vocab: DossierVocab): string {
  const kind = (vocab.interviewKind as Record<string, string>)[row.kind] ?? row.kind;
  return row.round !== null ? `${kind}, ${fill(words.interviews.round, { n: row.round })}` : kind;
}

const STATUS_TONE: Record<string, string> = {
  planned: "bg-ink-3",
  scheduled: "bg-beam-2",
  completed: "bg-ok",
  cancelled: "bg-ink-3",
};

/* ── summary ──────────────────────────────────────────────────────────── */

/**
 * What the panel shows, and the first tab of the page: where the application
 * stands, the next interview, the sent document and the people.
 */
export function DossierSummary({
  app,
  readAt,
  words,
  vocab,
  format,
  closure,
}: Pick<DossierProps, "app" | "readAt" | "words" | "vocab" | "format"> & {
  /** The control of the closure reason; the panel only reads. */
  closure?: React.ReactNode;
}) {
  const { formatDate, formatDateTime } = format;
  const job = app.job;
  const visa = app.sponsorship ?? job?.sponsorship ?? null;
  const inherited = app.sponsorship === null && job?.sponsorship != null;
  const next = app.interviews
    .filter((row) => row.status === "scheduled" && row.scheduledAt && row.scheduledAt >= readAt)
    .sort((a, b) => a.scheduledAt!.getTime() - b.scheduledAt!.getTime())[0];
  const sent = orderSentDocuments(app.sentDocuments).filter((doc) => doc.current);
  const lastCheck = app.verifications[0] ?? null;
  const f = words.facts;
  const s = words.summary;

  return (
    <div className="space-y-8">
      <Section title={f.title}>
        <Facts
          items={[
            { label: f.stage, value: <StageLabel stage={app.stage} words={vocab} /> },
            {
              label: f.visa,
              value: visa ? (
                <span title={vocab.visaHint[visa]}>
                  {vocab.visa[visa]}
                  {inherited && <span className="text-muted-foreground"> · {f.inherited}</span>}
                </span>
              ) : (
                EMPTY
              ),
            },
            { label: f.market, value: app.market ?? job?.market ?? EMPTY },
            { label: f.priority, value: app.priority ?? EMPTY },
            { label: f.source, value: label(vocab.source, app.source) },
            { label: f.fit, value: app.fit ?? EMPTY },
            { label: f.appliedAt, value: <span className="font-label">{formatDate(app.appliedAt)}</span> },
            { label: f.firstResponse, value: <span className="font-label">{formatDate(app.firstResponseAt)}</span> },
            { label: f.closedAt, value: <span className="font-label">{formatDate(app.closedAt)}</span> },
            { label: f.closureReason, value: label(vocab.closureReason, app.closureReason) },
            { label: f.outcomeReason, value: app.outcomeReason ?? EMPTY },
            { label: f.followUp, value: app.followUp ?? EMPTY },
            { label: f.targetSalary, value: app.targetSalary ?? EMPTY },
            { label: f.salaryRange, value: job?.salaryText ?? EMPTY },
            { label: f.template, value: app.resumeTemplate?.name ?? EMPTY },
            {
              label: f.verification,
              value: lastCheck ? (
                <span>
                  {label(vocab.verification, lastCheck.verdict)}{" "}
                  <span className="font-label text-muted-foreground">{formatDate(lastCheck.verifiedAt)}</span>
                </span>
              ) : (
                EMPTY
              ),
            },
          ]}
        />
        {app.company?.ndaProtected && (
          <p className="flex items-center gap-2 text-sm">
            <ShieldAlert aria-hidden="true" className="size-4 shrink-0 text-warn" />
            {f.nda}
          </p>
        )}
        {closure}
      </Section>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title={s.nextInterview}>
          {next ? (
            <p className="text-sm">
              <span className="font-medium">{interviewName(next, words, vocab)}</span>
              <span className="block font-label text-muted-foreground">{formatDateTime(next.scheduledAt)}</span>
            </p>
          ) : (
            <Empty>{s.noInterview}</Empty>
          )}
        </Section>

        <Section title={s.sent}>
          {sent.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {sent.map((doc) => (
                <li key={doc.id}>
                  <span className="text-muted-foreground">{vocab.sentDocumentKind[doc.kind]}: </span>
                  <a
                    href={sentDocumentPath(app.id, doc.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand underline-offset-4 hover:underline"
                    aria-label={fill(words.documents.open, { name: doc.fileName })}
                  >
                    {doc.fileName}
                  </a>
                  <span className="block font-label text-xs text-muted-foreground">
                    {fill(words.documents.sentAt, { date: formatDate(doc.sentAt) })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{s.noSent}</Empty>
          )}
        </Section>
      </div>

      <Section title={s.contacts}>
        {app.contacts.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {app.contacts.map((contact) => (
              <li key={contact.id} className="min-w-0 space-y-0.5 text-sm">
                <div className="font-medium">{contact.name}</div>
                {contact.roleTitle && <div className="text-muted-foreground">{contact.roleTitle}</div>}
                {contact.email && (
                  <a href={`mailto:${contact.email}`} className="block break-all text-brand underline-offset-4 hover:underline">
                    {contact.email}
                  </a>
                )}
                {contact.phone && <div className="font-label">{contact.phone}</div>}
                {contact.linkedinUrl && <ExternalAnchor href={contact.linkedinUrl}>LinkedIn</ExternalAnchor>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{s.noContacts}</Empty>
        )}
      </Section>

      {app.summaryMd || app.notesMd ? (
        <div className="grid gap-8 lg:grid-cols-2">
          {app.summaryMd && (
            <Section title={s.summaryMd}>
              <Prose value={app.summaryMd} />
            </Section>
          )}
          {app.notesMd && (
            <Section title={s.notesMd}>
              <Prose value={app.notesMd} />
            </Section>
          )}
        </div>
      ) : (
        <Section title={s.notesMd}>
          <Empty>{s.noNotes}</Empty>
        </Section>
      )}

      <Facts
        className="border-t border-border pt-6"
        items={[
          { label: f.folder, value: <span className="font-label text-xs break-all">{app.folderName}</span> },
          {
            label: f.sourcePath,
            value: app.sourcePath ? <span className="font-label text-xs break-all">{app.sourcePath}</span> : EMPTY,
          },
          {
            label: f.lastWrite,
            value: (
              <span className="font-label text-xs">
                {app.lastMcpTool ?? EMPTY} · {formatDateTime(app.updatedAt)}
              </span>
            ),
          },
        ]}
      />
      <p className="text-xs text-muted-foreground">{f.canonical}</p>
    </div>
  );
}

/* ── job and company ──────────────────────────────────────────────────── */

function JobCompany({ app, companyApplications, words, vocab, actions }: DossierProps & { actions: DossierActions }) {
  const { job, company } = app;
  const j = words.jobCompany;
  return (
    <div className="space-y-10">
      <Section title={j.job}>
        {job ? (
          <>
            <Facts
              items={[
                { label: j.job, value: <ExternalAnchor href={job.sourceUrl}>{job.title}</ExternalAnchor> },
                { label: j.location, value: [job.locationText, company?.city, company?.country].filter(Boolean).join(" · ") || EMPTY },
                { label: j.workMode, value: label(vocab.workMode, job.workMode) },
                { label: j.employment, value: label(vocab.employmentType, job.employmentType) },
                { label: j.seniority, value: job.seniority ?? EMPTY },
              ]}
            />
            <div className="space-y-2">
              <h3 className="text-sm font-medium">{j.description}</h3>
              {job.descriptionMd?.trim() ? <Prose value={job.descriptionMd} /> : <Empty>{j.noDescription}</Empty>}
            </div>
          </>
        ) : (
          <Empty>{j.noJob}</Empty>
        )}
      </Section>

      <Section
        title={company ? `${j.company}: ${company.name}` : j.company}
        description={company ? counted(words.text.shared, companyApplications) : undefined}
        actions={
          company && (
            <TextDialog
              id={app.id}
              kind="company"
              name={company.name}
              value={company.aboutMd}
              reach={companyApplications}
              action={actions.companyText}
              words={words.text}
            />
          )
        }
      >
        {company ? (
          <>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {company.website && (
                <li>
                  <ExternalAnchor href={company.website}>{j.website}</ExternalAnchor>
                </li>
              )}
              {company.careersUrl && (
                <li>
                  <ExternalAnchor href={company.careersUrl}>{j.careers}</ExternalAnchor>
                </li>
              )}
              {company.linkedinUrl && (
                <li>
                  <ExternalAnchor href={company.linkedinUrl}>{j.linkedin}</ExternalAnchor>
                </li>
              )}
            </ul>
            {company.aboutMd?.trim() ? <Prose value={company.aboutMd} /> : <Empty>{j.noAbout}</Empty>}
          </>
        ) : (
          <Empty>{j.noCompany}</Empty>
        )}
      </Section>

      <Section
        title={j.project}
        actions={
          <TextDialog
            id={app.id}
            kind="project"
            name={company?.name ?? app.folderName}
            value={app.projectInfoMd}
            action={actions.projectContext}
            words={words.text}
          />
        }
      >
        {app.projectInfoMd?.trim() ? <Prose value={app.projectInfoMd} /> : <Empty>{j.noProject}</Empty>}
      </Section>
    </div>
  );
}

/* ── interviews ───────────────────────────────────────────────────────── */

function Interviews({
  app,
  words,
  vocab,
  format,
  timeZone,
  actions,
  notice,
}: DossierProps & { actions: DossierActions; notice: string | null }) {
  const w = words.interviews;
  const rows = app.interviews;
  const cols = 6;
  return (
    <Section
      title={w.title}
      description={w.description}
      actions={<AddInterviewDialog id={app.id} action={actions.addInterview} timeZone={timeZone} words={w} kinds={vocab.interviewKind} />}
    >
      {notice && (
        <p role="status" className="text-sm">
          {w.googleNotice} <span lang="pt-BR">{notice}</span>
        </p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-24">
              {w.columns.order}
            </TableHead>
            <TableHead scope="col">{w.columns.stage}</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              {w.columns.status}
            </TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">
              {w.columns.when}
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              {w.columns.google}
            </TableHead>
            <TableHead scope="col" className="w-28 text-right">
              {w.columns.actions}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={cols} className="py-8">
                <Empty>{w.empty}</Empty>
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, index) => {
              const name = interviewName(row, words, vocab);
              const link = row.calendarLink;
              const pending = link?.pending ?? null;
              const schedulable = row.status === "planned" || row.status === "scheduled";
              return (
                <TableRow key={row.id} data-interview={row.id}>
                  <TableCell className="align-top">
                    <span className="inline-flex items-center gap-1">
                      <span className="font-label text-xs">{index + 1}</span>
                      <MoveInterviewButtons
                        id={row.id}
                        name={name}
                        first={index === 0}
                        last={index === rows.length - 1}
                        action={actions.moveInterview}
                        words={w}
                      />
                    </span>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="font-medium">{name}</div>
                    <div className="md:hidden">
                      <StatusWord tone={STATUS_TONE[row.status]}>{vocab.interviewStatus[row.status]}</StatusWord>
                    </div>
                    <div className="font-label text-xs sm:hidden">{row.scheduledAt ? format.formatDateTime(row.scheduledAt) : w.noDate}</div>
                    {row.mode && <div className="text-xs text-muted-foreground">{label(vocab.interviewMode, row.mode)}</div>}
                    {row.outcome && (
                      <div className="text-xs text-muted-foreground">{label(vocab.interviewOutcome, row.outcome)}</div>
                    )}
                    {pending && (
                      <div className="space-y-1 pt-1 text-xs lg:hidden">
                        <p>{w.pending[pending]}</p>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="hidden align-top md:table-cell">
                    <StatusWord tone={STATUS_TONE[row.status]}>{vocab.interviewStatus[row.status]}</StatusWord>
                  </TableCell>
                  <TableCell className="hidden align-top sm:table-cell">
                    <span className="font-label text-xs">{row.scheduledAt ? format.formatDateTime(row.scheduledAt) : w.noDate}</span>
                    {row.scheduledAt && (
                      <span className="block text-xs text-muted-foreground">
                        {fill(w.duration, { minutes: format.formatNumber(row.durationMin ?? 60) })}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden align-top lg:table-cell">
                    {pending ? (
                      <div className="space-y-1 text-xs">
                        <p>{w.pending[pending]}</p>
                        {link?.pendingError && <p lang="pt-BR" className="text-muted-foreground">{link.pendingError}</p>}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">{link?.eventId ? w.inGoogle : w.notLinked}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top">
                    <span className="inline-flex flex-wrap justify-end gap-1">
                      {schedulable && (
                        <ScheduleDialog
                          id={row.id}
                          name={name}
                          current={row.status === "scheduled" && row.scheduledAt ? localDateTime(row.scheduledAt, timeZone) : null}
                          durationMin={row.durationMin}
                          action={actions.scheduleInterview}
                          timeZone={timeZone}
                          words={w}
                        />
                      )}
                      {row.status === "scheduled" && (
                        <UnscheduleButton id={row.id} name={name} action={actions.unscheduleInterview} words={w} />
                      )}
                      {pending && <RetryCalendarButton id={row.id} action={actions.retryCalendar} words={w} />}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

/* ── history ──────────────────────────────────────────────────────────── */

function History({ app, words, vocab, format }: DossierProps) {
  const w = words.history;
  return (
    <Section title={w.title}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-44">
              {w.columns.when}
            </TableHead>
            <TableHead scope="col">{w.columns.event}</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              {w.columns.channel}
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              {w.columns.detail}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {app.events.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-8">
                <Empty>{w.empty}</Empty>
              </TableCell>
            </TableRow>
          ) : (
            app.events.map((event) => (
              <TableRow key={event.id}>
                <TableCell className="align-top font-label text-xs">{format.formatDateTime(event.occurredAt)}</TableCell>
                <TableCell className="align-top">
                  <div className="font-medium">
                    {label(vocab.eventType, event.type)}
                    {event.direction && (
                      <span className="font-normal text-muted-foreground"> · {label(vocab.eventDirection, event.direction)}</span>
                    )}
                  </div>
                  {(event.fromStage || event.toStage) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                      {event.fromStage && <StageLabel stage={event.fromStage} words={vocab} />}
                      <span aria-hidden="true">→</span>
                      {event.toStage && <StageLabel stage={event.toStage} words={vocab} />}
                    </div>
                  )}
                  <div className="lg:hidden">
                    {event.subject && <div className="text-sm">{event.subject}</div>}
                    {event.bodyMd && <p className="line-clamp-3 text-xs whitespace-pre-wrap text-muted-foreground">{event.bodyMd}</p>}
                  </div>
                </TableCell>
                <TableCell className="hidden align-top text-sm md:table-cell">
                  {label(vocab.eventChannel, event.channel)}
                  {event.contact && <div className="text-xs text-muted-foreground">{event.contact.name}</div>}
                </TableCell>
                <TableCell className="hidden align-top lg:table-cell">
                  {event.subject && <div className="text-sm font-medium">{event.subject}</div>}
                  {event.bodyMd && <p className="line-clamp-4 text-sm whitespace-pre-wrap">{event.bodyMd}</p>}
                  {event.document && <span className="font-label text-xs break-all">{event.document.filePath}</span>}
                  {!event.subject && !event.bodyMd && !event.document && EMPTY}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

/* ── documents ────────────────────────────────────────────────────────── */

function Documents({ app, readAt, words, vocab, format, timeZone, actions }: DossierProps & { actions: DossierActions }) {
  const w = words.documents;
  const sent = orderSentDocuments(app.sentDocuments);
  return (
    <div className="space-y-10">
      <Section
        title={w.sentTitle}
        description={w.sentDescription}
        actions={
          <AttachDocumentDialog
            id={app.id}
            action={actions.attachDocument}
            today={localDateTime(readAt, timeZone).slice(0, 10)}
            words={w}
            kinds={vocab.sentDocumentKind}
          />
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{w.columns.file}</TableHead>
              <TableHead scope="col" className="hidden sm:table-cell">
                {w.columns.kind}
              </TableHead>
              <TableHead scope="col" className="hidden md:table-cell">
                {w.columns.sentAt}
              </TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">
                {w.columns.size}
              </TableHead>
              <TableHead scope="col">{w.columns.version}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sent.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8">
                  <Empty>{w.noSent}</Empty>
                </TableCell>
              </TableRow>
            ) : (
              sent.map((doc) => (
                <TableRow key={doc.id} data-sent-document={doc.current ? "current" : "previous"}>
                  <TableCell className="max-w-0">
                    <a
                      href={sentDocumentPath(app.id, doc.id)}
                      target="_blank"
                      rel="noreferrer"
                      title={doc.fileName}
                      className="block truncate text-brand underline-offset-4 hover:underline"
                    >
                      {doc.fileName}
                    </a>
                    <span className="block text-xs text-muted-foreground sm:hidden">
                      {vocab.sentDocumentKind[doc.kind]} · {format.formatDate(doc.sentAt)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{vocab.sentDocumentKind[doc.kind]}</TableCell>
                  <TableCell className="hidden font-label text-xs md:table-cell">{format.formatDate(doc.sentAt)}</TableCell>
                  <TableCell className="hidden font-label text-xs lg:table-cell">{bytes(doc.sizeBytes, format)}</TableCell>
                  <TableCell>
                    <StatusWord tone={doc.current ? "bg-ok" : "bg-ink-3"}>{doc.current ? w.current : w.previous}</StatusWord>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Section>

      <Section title={w.packageTitle}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{w.packageColumns.file}</TableHead>
              <TableHead scope="col" className="hidden md:table-cell">
                {w.packageColumns.kind}
              </TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">
                {w.packageColumns.language}
              </TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">
                {w.packageColumns.status}
              </TableHead>
              <TableHead scope="col" className="hidden xl:table-cell">
                {w.packageColumns.words}
              </TableHead>
              <TableHead scope="col" className="hidden sm:table-cell">
                {w.packageColumns.sentAt}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {app.documents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8">
                  <Empty>{w.packageEmpty}</Empty>
                </TableCell>
              </TableRow>
            ) : (
              app.documents.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell className="max-w-0">
                    <div className="truncate font-medium" title={doc.title ?? doc.filePath}>
                      {doc.title || doc.filePath.split("/").pop() || EMPTY}
                    </div>
                    <span className="block truncate font-label text-xs text-muted-foreground" title={doc.filePath}>
                      {doc.filePath}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{label(vocab.docKind, doc.kind)}</TableCell>
                  <TableCell className="hidden lg:table-cell">{doc.language ?? EMPTY}</TableCell>
                  <TableCell className="hidden lg:table-cell">{label(vocab.docStatus, doc.status)}</TableCell>
                  <TableCell className="hidden font-label text-xs xl:table-cell">
                    {doc.wordCount === null ? EMPTY : format.formatNumber(doc.wordCount)}
                  </TableCell>
                  <TableCell className="hidden font-label text-xs sm:table-cell">{format.formatDate(doc.sentAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Section>

      <Section title={w.artifactsTitle}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{w.artifactColumns.path}</TableHead>
              <TableHead scope="col" className="hidden sm:table-cell">
                {w.artifactColumns.format}
              </TableHead>
              <TableHead scope="col" className="hidden md:table-cell">
                {w.artifactColumns.size}
              </TableHead>
              <TableHead scope="col" className="hidden lg:table-cell">
                {w.artifactColumns.document}
              </TableHead>
              <TableHead scope="col" className="hidden xl:table-cell">
                {w.artifactColumns.generatedAt}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {app.artifacts.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8">
                  <Empty>{w.artifactsEmpty}</Empty>
                </TableCell>
              </TableRow>
            ) : (
              app.artifacts.map((artifact) => (
                <TableRow key={artifact.id}>
                  <TableCell className="max-w-0">
                    <span className="block truncate font-label text-xs" title={artifact.path}>
                      {artifact.path}
                    </span>
                  </TableCell>
                  <TableCell className="hidden uppercase sm:table-cell">{artifact.kind}</TableCell>
                  <TableCell className="hidden font-label text-xs md:table-cell">{bytes(artifact.sizeBytes, format)}</TableCell>
                  <TableCell className="hidden lg:table-cell">{artifact.document?.title ?? artifact.document?.filePath ?? EMPTY}</TableCell>
                  <TableCell className="hidden font-label text-xs xl:table-cell">{format.formatDateTime(artifact.generatedAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Section>
    </div>
  );
}

/* ── requirements, screening, honesty, checklist ──────────────────────── */

const COVERAGE_TONE: Record<string, string> = {
  strong: "bg-ok",
  has: "bg-ok",
  shallow: "bg-warn",
  gap: "bg-destructive",
  advantage: "bg-beam-2",
};

function Requirements({ app, words, vocab }: DossierProps) {
  const w = words.requirements;
  return (
    <Section title={w.title}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-12">
              {w.columns.order}
            </TableHead>
            <TableHead scope="col">{w.columns.requirement}</TableHead>
            <TableHead scope="col" className="w-36">
              {w.columns.level}
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              {w.columns.evidence}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {app.requirementCoverages.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-8">
                <Empty>{w.empty}</Empty>
              </TableCell>
            </TableRow>
          ) : (
            app.requirementCoverages.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="align-top font-label text-xs">{row.orderIndex + 1}</TableCell>
                <TableCell className="align-top">
                  <div className="font-medium">{row.requirement}</div>
                  {row.evidenceMd && <p className="line-clamp-3 text-xs whitespace-pre-wrap text-muted-foreground lg:hidden">{row.evidenceMd}</p>}
                </TableCell>
                <TableCell className="align-top">
                  <StatusWord tone={COVERAGE_TONE[row.coverage]}>{vocab.coverage[row.coverage]}</StatusWord>
                </TableCell>
                <TableCell className="hidden align-top text-sm whitespace-pre-wrap lg:table-cell">{row.evidenceMd ?? EMPTY}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

function Screening({ app, words }: DossierProps) {
  const w = words.screening;
  return (
    <Section title={w.title}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-12">
              {w.columns.order}
            </TableHead>
            <TableHead scope="col">{w.columns.question}</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              {w.columns.answer}
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              {w.columns.language}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {app.screeningQuestions.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-8">
                <Empty>{w.empty}</Empty>
              </TableCell>
            </TableRow>
          ) : (
            app.screeningQuestions.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="align-top font-label text-xs">{row.orderIndex + 1}</TableCell>
                <TableCell className="align-top">
                  <div className="font-medium">{row.question}</div>
                  {row.required && <div className="text-xs text-muted-foreground">{w.required}</div>}
                  <p className="text-sm whitespace-pre-wrap md:hidden">{row.answer ?? w.unanswered}</p>
                </TableCell>
                <TableCell className="hidden align-top text-sm whitespace-pre-wrap md:table-cell">{row.answer ?? w.unanswered}</TableCell>
                <TableCell className="hidden align-top lg:table-cell">{row.language ?? EMPTY}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

const SEVERITY_TONE: Record<string, string> = { blocking: "bg-destructive", warning: "bg-warn", info: "bg-ink-3" };

function Honesty({ app, words, vocab }: DossierProps) {
  const w = words.honesty;
  return (
    <Section title={w.title} description={w.description}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-36">
              {w.columns.severity}
            </TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              {w.columns.rule}
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              {w.columns.scope}
            </TableHead>
            <TableHead scope="col">{w.columns.note}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {app.honestyNotes.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-8">
                <Empty>{w.empty}</Empty>
              </TableCell>
            </TableRow>
          ) : (
            app.honestyNotes.map((note) => (
              <TableRow key={note.id}>
                <TableCell className="align-top">
                  <StatusWord tone={SEVERITY_TONE[note.severity] ?? "bg-ink-3"}>{label(vocab.severity, note.severity)}</StatusWord>
                </TableCell>
                <TableCell className="hidden align-top font-label text-xs md:table-cell">{note.ruleCode ?? EMPTY}</TableCell>
                <TableCell className="hidden align-top lg:table-cell">{note.scope ?? EMPTY}</TableCell>
                <TableCell className="align-top text-sm whitespace-pre-wrap">{note.noteMd}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

function Checklist({ app, words, format, actions }: DossierProps & { actions: DossierActions }) {
  const w = words.checklist;
  const items = app.checklistItems;
  const done = items.filter((item) => item.done).length;
  return (
    <Section
      title={w.title}
      description={
        items.length > 0
          ? fill(w.progress, { done: format.formatNumber(done), total: format.formatNumber(items.length) })
          : undefined
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-16">
              {w.columns.done}
            </TableHead>
            <TableHead scope="col">{w.columns.item}</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              {w.columns.group}
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              {w.columns.doneAt}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-8">
                <Empty>{w.empty}</Empty>
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  <ChecklistToggle itemId={item.id} done={item.done} label={item.label} action={actions.checklist} words={w} />
                </TableCell>
                <TableCell className={item.done ? "text-muted-foreground line-through" : undefined}>{item.label}</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{item.groupLabel ?? EMPTY}</TableCell>
                <TableCell className="hidden font-label text-xs lg:table-cell">{format.formatDateTime(item.doneAt)}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Section>
  );
}

/* ── the page ─────────────────────────────────────────────────────────── */

/**
 * The nine tabs. Radix keeps the inactive ones mounted, so all of them are in
 * the payload of the first render, from the one reading: a reading per tab
 * would only turn one query into nine. The active tab is marked by its
 * `data-state` (its look) and by `aria-selected` (what a screen reader says).
 */
export function DossierTabs({
  tab,
  actions,
  calendarNotice,
  ...props
}: DossierProps & { tab: DossierTab; actions: DossierActions; calendarNotice: string | null }) {
  const { app, words } = props;
  const t = words.tabs;
  const counts: Partial<Record<DossierTab, number>> = {
    interviews: app.interviews.length,
    history: app.events.length,
    documents: app.sentDocuments.length + app.documents.length + app.artifacts.length,
    requirements: app.requirementCoverages.length,
    screening: app.screeningQuestions.length,
    honesty: app.honestyNotes.length,
    checklist: app.checklistItems.length,
  };
  const closed = app.stage === "rejected" || app.stage === "withdrawn";

  return (
    <Tabs defaultValue={tab} className="gap-6">
      <TabsList
        variant="line"
        aria-label={t.label}
        className="h-auto w-full flex-wrap justify-start gap-x-1 gap-y-2 border-b border-border group-data-[orientation=horizontal]/tabs:h-auto"
      >
        {DOSSIER_TABS.map((value) => (
          <TabsTrigger
            key={value}
            value={value}
            data-dossier-tab={value}
            className="h-10 flex-none px-3 text-sm data-[state=active]:font-semibold group-data-[variant=line]/tabs-list:data-[state=active]:bg-accent after:bg-primary"
          >
            {counts[value] === undefined ? t[value] : fill(t.count, { label: t[value], count: counts[value]! })}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="summary">
        <DossierSummary
          {...props}
          closure={
            closed ? (
              <ClosureReasonSelect
                id={app.id}
                value={app.closureReason}
                action={actions.closureReason}
                words={words.closure}
                reasons={props.vocab.closureReason}
              />
            ) : undefined
          }
        />
      </TabsContent>
      <TabsContent value="jobCompany">
        <JobCompany {...props} actions={actions} />
      </TabsContent>
      <TabsContent value="interviews">
        <Interviews {...props} actions={actions} notice={calendarNotice} />
      </TabsContent>
      <TabsContent value="history">
        <History {...props} />
      </TabsContent>
      <TabsContent value="documents">
        <Documents {...props} actions={actions} />
      </TabsContent>
      <TabsContent value="requirements">
        <Requirements {...props} />
      </TabsContent>
      <TabsContent value="screening">
        <Screening {...props} />
      </TabsContent>
      <TabsContent value="honesty">
        <Honesty {...props} />
      </TabsContent>
      <TabsContent value="checklist">
        <Checklist {...props} actions={actions} />
      </TabsContent>
    </Tabs>
  );
}

