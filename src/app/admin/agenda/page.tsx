import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AgendaWeekView } from "@/components/admin/agenda/week";
import { PageHeader } from "@/components/admin/page-header";
import { StateMessage } from "@/components/admin/table-pager";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { getAdminFormat, getAdminLabels, getAdminSettings } from "@/lib/admin/request";
import { readAgendaWeek } from "@/lib/google-calendar/agenda";
import { agendaView } from "./agenda-data";
import { createFromAgenda, moveFromAgenda, removeFromAgenda } from "./actions";

// Session guard + searchParams + a live read of Google: never prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { agenda, meta } = await getAdminLabels();
  return { title: `${agenda.title} · ${meta.title}`, robots: { index: false, follow: false } };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The week (docs/design/backoffice.md, "Agenda"; ADR 0004): the compromissos
 * of the calendars Marco chose, read live, beside the interviews the
 * backoffice knows. Reading it is also when linked interviews follow their
 * compromissos (`readAgendaWeek`). Without the connection, with the access
 * revoked or with Google down, it says what happened and still lists the
 * interviews scheduled in the week, from the database.
 */
export default async function AgendaPage({ searchParams }: PageProps<"/admin/agenda">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const query = await searchParams;
  const anchor = typeof query.week === "string" && DAY.test(query.week) ? query.week : undefined;
  const [labels, format, { timeZone }] = await Promise.all([getAdminLabels(), getAdminFormat(), getAdminSettings()]);
  const { agenda: words, vocab, dossier } = labels;
  const email = session.user.email ?? "admin";

  if (!dbConfigured) {
    return (
      <AdminShell email={email} translated>
        <div className="space-y-6 font-text">
          <PageHeader title={words.title} description={words.description} />
          <StateMessage state="failed" message={words.connection.noDatabase} />
        </div>
      </AdminShell>
    );
  }

  const week = await readAgendaWeek({ anchor, timeZone, options: { timeoutMs: 5_000, retries: 1 } });
  const view = await agendaView({ week, now: new Date(), words, vocab, roundWord: dossier.interviews.round, format });
  const failure = view.google.ok ? null : view.google;

  return (
    <AdminShell email={email} translated>
      <div className="space-y-6 font-text">
        <PageHeader title={words.title} description={words.description} />

        {failure && (
          <section aria-labelledby="agenda-connection" className="space-y-3" data-agenda-connection={failure.reason}>
            <h2 id="agenda-connection" className="sr-only">
              {words.connection.settings}
            </h2>
            <StateMessage state="failed" message={words.connection[failure.reason]} />
            {failure.detail && (
              <p className="text-sm">
                {words.connection.detail}{" "}
                {/* The library's sentence, in Portuguese; a span, inside a paragraph. */}
                <span lang="pt-BR">{failure.detail}</span>
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button asChild variant={failure.reason === "unavailable" ? "outline" : "default"}>
                <Link href="/admin/settings">{words.connection.settings}</Link>
              </Button>
              {failure.reason === "unavailable" && (
                <Button asChild>
                  <Link href={anchor ? `/admin/agenda?week=${anchor}` : "/admin/agenda"}>{words.connection.retry}</Link>
                </Button>
              )}
            </div>
            <div className="space-y-2 pt-2">
              <h2 className="font-title text-xl font-[560]">{words.known.title}</h2>
              <p className="text-sm text-muted-foreground">{words.known.description}</p>
              {view.known.length > 0 ? (
                <ul className="space-y-2" data-agenda-known="">
                  {view.known.map((item) => (
                    <li key={item.id} className="text-sm">
                      <Link href={`/admin/applications/${item.applicationId}`} className="text-brand underline-offset-4 hover:underline">
                        {item.title}
                      </Link>
                      <span className="block font-label text-xs text-muted-foreground">{item.when}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">{words.known.empty}</p>
              )}
            </div>
          </section>
        )}

        <AgendaWeekView
          view={view}
          words={words}
          timeZone={timeZone}
          openNew={query.new === "1" && view.google.ok}
          actions={{ create: createFromAgenda, move: moveFromAgenda, remove: removeFromAgenda }}
        />
      </div>
    </AdminShell>
  );
}
