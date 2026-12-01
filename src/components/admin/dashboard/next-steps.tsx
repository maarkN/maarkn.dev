/**
 * "Próximos passos", the panel beside the overview: the interviews of the week,
 * who to follow up and what happened, in three tabs. Each item opens the
 * dossier. The agenda never calls Google: it lists the interviews the database
 * knows and, when the connection is not there, says so with the way to make it.
 */

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import type { FunnelStage } from "@prisma/client";
import { StageLabel } from "@/components/admin/stage";
import { HoloTabs } from "@/components/holo/tabs";
import type { AdminDictionary } from "@/i18n/config";
import { phaseOf } from "@/lib/admin/funnel";
import { counted, fill } from "@/lib/admin/text";
import { FUNNEL_STAGE_PHASES } from "@/lib/applications";
import { loadAgenda, loadAwaiting, loadHappened, type ApplicationRef } from "./dashboard-data";
import { dossierHref, SectionFailed, SectionLoading, type SectionProps } from "./overview-sections";

export function NextSteps(props: SectionProps) {
  const words = props.labels.overview.next;
  const tab = (id: keyof typeof words.tabs, content: ReactNode) => ({
    id,
    label: words.tabs[id],
    content: <Suspense fallback={<SectionLoading labels={props.labels} />}>{content}</Suspense>,
  });
  return (
    <HoloTabs
      label={words.title}
      size="sm"
      tabs={[
        tab("agenda", <AgendaTab {...props} />),
        tab("awaiting", <AwaitingTab {...props} />),
        tab("happened", <HappenedTab {...props} />),
      ]}
    />
  );
}

/* ── the ring of the avatar ──────────────────────────────────────────────── */

const PHASES = FUNNEL_STAGE_PHASES.map((phase) => phase.key);

/** Two letters of the name, for the avatar. */
function initials(name: string): string {
  const words = name.split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/**
 * The avatar of an application: its initials inside a ring with one stroke
 * per phase it went past (docs/design/backoffice.md). Decoration: the stage is
 * written for a reader beside it.
 */
function PhaseRing({ name, stage }: { name: string; stage: FunnelStage }) {
  const passed = PHASES.indexOf(phaseOf(stage));
  const arc = (i: number) => {
    // Four arcs, from the top, clockwise, with a gap between them.
    const from = (i * Math.PI) / 2 - Math.PI / 2 + 0.22;
    const to = from + Math.PI / 2 - 0.44;
    const point = (angle: number) => `${18 + 16 * Math.cos(angle)} ${18 + 16 * Math.sin(angle)}`;
    return `M ${point(from)} A 16 16 0 0 1 ${point(to)}`;
  };
  return (
    <span aria-hidden="true" className="relative inline-flex size-10 shrink-0 items-center justify-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full">
        {PHASES.map((phase, i) => (
          <path
            key={phase}
            d={arc(i)}
            fill="none"
            stroke={i < passed ? "var(--beam-2)" : "var(--border)"}
            strokeWidth="2"
          />
        ))}
      </svg>
      <span className="font-label text-xs">{initials(name)}</span>
    </span>
  );
}

/** An item of the panel: the whole of it opens the dossier. */
function PanelItem({
  application,
  detail,
  when,
  aside,
  vocab,
}: {
  application: ApplicationRef;
  detail: ReactNode;
  /** A line under the detail, for a date. */
  when?: string;
  aside?: ReactNode;
  vocab: AdminDictionary["vocab"];
}) {
  return (
    <li>
      <Link href={dossierHref(application)} className="group flex items-center gap-3 py-2.5">
        <PhaseRing name={application.name} stage={application.stage} />
        <span className="min-w-0 flex-1">
          <span className="admin-row-link block truncate group-hover:decoration-2">{application.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{detail}</span>
          {when && <span className="block font-label text-xs text-muted-foreground">{when}</span>}
          <span className="sr-only">
            <StageLabel stage={application.stage} words={vocab} />
          </span>
        </span>
        {aside && <span className="shrink-0 text-right font-label text-sm">{aside}</span>}
      </Link>
    </li>
  );
}

/* ── the tabs ────────────────────────────────────────────────────────────── */

export async function AgendaTab({ scope, filters, labels, format }: SectionProps) {
  const words = labels.overview.next.agenda;
  const result = await loadAgenda(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;

  const { formatTime, formatWeekday } = format;
  const google =
    result.google === "disconnected" || result.google === "reconnect"
      ? words.google[result.google]
      : result.google === "off" || result.google === "key_missing"
        ? words.google.off
        : null;
  const kind = (value: string) =>
    labels.vocab.interviewKind[value as keyof AdminDictionary["vocab"]["interviewKind"]] ?? value;

  return (
    <div className="space-y-3">
      {google && (
        <div className="space-y-2" data-google={result.google}>
          <p className="text-sm">{google}</p>
          <Link href="/admin/settings" className="admin-row-link text-sm">
            {words.connect}
          </Link>
        </div>
      )}
      {result.items.length === 0 ? (
        <p className="text-foreground">{words.empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {result.items.map((item) => (
            <PanelItem
              key={item.interviewId}
              application={item.application}
              vocab={labels.vocab}
              detail={kind(item.kind)}
              aside={
                <>
                  <span className="block text-muted-foreground">{formatWeekday(item.at)}</span>
                  <span className="block">{formatTime(item.at)}</span>
                </>
              }
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export async function AwaitingTab({ scope, filters, labels, format }: SectionProps) {
  const words = labels.overview.next.awaiting;
  const result = await loadAwaiting(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;
  if (result.items.length === 0) return <p className="text-foreground">{words.empty}</p>;

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border">
        {result.items.map((item) => (
          <PanelItem
            key={item.application.id}
            application={item.application}
            vocab={labels.vocab}
            detail={
              <>
                {item.sentOn ? fill(words.sentOn, { date: format.formatDate(item.sentOn) }) : words.notSent}
                {item.note && <> · {item.note}</>}
              </>
            }
          />
        ))}
      </ul>
      {result.total > result.items.length && (
        <p className="text-sm text-muted-foreground">{counted(words.more, result.total - result.items.length)}</p>
      )}
    </div>
  );
}

export async function HappenedTab({ scope, filters, labels, format }: SectionProps) {
  const words = labels.overview.next.happened;
  const result = await loadHappened(scope);
  if (result.failed) return <SectionFailed message={words.failed} filters={filters} labels={labels} />;
  if (result.items.length === 0) return <p className="text-foreground">{words.empty}</p>;

  const type = (value: string) =>
    labels.vocab.eventType[value as keyof AdminDictionary["vocab"]["eventType"]] ?? value;
  return (
    <ul className="divide-y divide-border">
      {result.items.map((item) => (
        <PanelItem
          key={item.id}
          application={item.application}
          vocab={labels.vocab}
          detail={
            <>
              {type(item.type)}
              {item.toStage && <> {fill(words.toStage, { stage: labels.vocab.stage[item.toStage] })}</>}
              {item.subject && <> · {item.subject}</>}
            </>
          }
          when={format.formatDateTime(item.at)}
        />
      ))}
    </ul>
  );
}
