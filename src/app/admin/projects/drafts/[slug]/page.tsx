import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";
import { discardDraft, publishDraft, undoProjectPublication } from "@/app/_actions/project-drafts";
import { AdminShell } from "@/components/admin/admin-shell";
import { PageHeader } from "@/components/admin/page-header";
import { DraftActions } from "@/components/admin/project-editor/draft-actions";
import { StatusWord } from "@/components/admin/status-word";
import { StateMessage } from "@/components/admin/table-pager";
import { UndoPublication } from "@/components/admin/undo-publication";
import { Button } from "@/components/ui/button";
import type { AdminDictionary } from "@/i18n/config";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { getAdminFormat, getAdminLabels } from "@/lib/admin/request";
import { counted, fill } from "@/lib/admin/text";
import type { ComparisonEntry } from "@/lib/project-draft-content";
import { projectDraftHistory, readProjectDraft, undoablePublication } from "@/lib/project-drafts";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { drafts, meta } = await getAdminLabels();
  return { title: `${drafts.comparison.title} · ${meta.title}`, robots: { index: false, follow: false } };
}

type Words = AdminDictionary["drafts"];
type Vocab = AdminDictionary["vocab"];

const TONE: Record<ComparisonEntry["situacao"], string> = {
  novo: "bg-ok",
  alterado: "bg-warn",
  removido: "bg-destructive",
  igual: "bg-ink-3",
};

function show(value: ComparisonEntry["noAr"], words: Words): string {
  if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return words.comparison.empty;
  if (typeof value === "boolean") return value ? words.comparison.yes : words.comparison.no;
  if (Array.isArray(value)) return value.join("\n");
  return value;
}

/** The entries of one group: the ones that change shown side by side, the rest counted. */
function Group({
  title,
  entries,
  lang,
  words,
  vocab,
}: {
  title: string;
  entries: ComparisonEntry[];
  lang?: string;
  words: Words;
  vocab: Vocab;
}) {
  const changed = entries.filter((entry) => entry.situacao !== "igual");
  const same = entries.filter((entry) => entry.situacao === "igual");
  return (
    <section aria-label={title} className="space-y-3" data-comparison={lang ?? "shared"}>
      <h3 className="font-title text-lg font-[560]">{title}</h3>
      {changed.length > 0 && (
        <ul className="space-y-4">
          {changed.map((entry) => (
            <li key={entry.chave} className="space-y-2 border-b border-border pb-4" data-change={entry.situacao}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{vocab.projectField[entry.campo]}</span>
                <StatusWord tone={TONE[entry.situacao]}>{vocab.draftChange[entry.situacao]}</StatusWord>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{words.comparison.live}</p>
                  <p lang={lang} className="text-sm break-words whitespace-pre-wrap">
                    {show(entry.noAr, words)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{words.comparison.proposed}</p>
                  <p lang={lang} className="text-sm break-words whitespace-pre-wrap">
                    {show(entry.proposto, words)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {same.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">{counted(words.comparison.same, same.length)}</summary>
          <p className="pt-2 text-muted-foreground">{same.map((entry) => vocab.projectField[entry.campo]).join(", ")}</p>
        </details>
      )}
    </section>
  );
}

/**
 * The review of a project's draft (spec admin-portfolio-editor, "Revisar
 * rascunho"; ADR 0005): who proposed it and when, the comparison with what is
 * live field by field and language by language, and publishing or discarding
 * the revision on screen. After a publication, its undo; below, the history.
 */
export default async function DraftReviewPage({ params }: PageProps<"/admin/projects/drafts/[slug]">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const labels = await getAdminLabels();
  const { drafts: words, vocab } = labels;
  const email = session.user.email ?? "admin";
  if (!dbConfigured) {
    return (
      <AdminShell email={email} translated>
        <div className="space-y-6 font-text">
          <PageHeader title={words.comparison.title} />
          <StateMessage state="failed" message={labels.projectEditor.noDatabase} />
        </div>
      </AdminShell>
    );
  }

  const { slug } = await params;
  const view = await readProjectDraft(decodeURIComponent(slug));
  if (!view) notFound();
  const { formatDateTime } = await getAdminFormat();
  const [history, publication] = await Promise.all([
    projectDraftHistory(view.slug, view.projectId),
    view.projectId ? undoablePublication(view.projectId) : null,
  ]);
  const name = view.live?.name ?? view.slug;
  const entries = view.comparison?.entradas ?? [];

  return (
    <AdminShell email={email} name={name} translated>
      <div className="space-y-8 font-text">
        <PageHeader
          title={view.live ? fill(words.title, { name }) : fill(words.newTitle, { slug: view.slug })}
          description={words.description}
          actions={
            view.projectId ? (
              <Button asChild variant="outline">
                <Link href={`/admin/projects/${view.projectId}/edit`}>
                  <Pencil aria-hidden="true" />
                  {words.editProject}
                </Link>
              </Button>
            ) : undefined
          }
        />

        {publication && view.live && (
          <UndoPublication
            key={publication.id}
            project={{ id: view.projectId!, name: view.live.name, slug: view.slug }}
            words={words.undo}
            publication={{
              id: publication.id,
              publishedBy: publication.publishedBy,
              publishedAt: formatDateTime(publication.publishedAt),
              created: publication.created,
              fields: publication.fields,
              editedAfter: publication.editedAfter,
              addedAfter: publication.addedAfter,
            }}
          />
        )}

        {view.draft && view.revision && view.comparison ? (
          <section aria-labelledby="draft-title" className="space-y-6" data-draft={view.draft.id}>
            <div className="space-y-1 text-sm">
              <h2 id="draft-title" className="font-title text-xl font-[560]">
                {words.comparison.title}
              </h2>
              <p>{fill(words.proposedBy, { who: view.draft.createdBy, when: formatDateTime(view.draft.createdAt) })}</p>
              <p>{fill(words.changedBy, { who: view.draft.updatedBy, when: formatDateTime(view.draft.updatedAt) })}</p>
              <p className="font-label text-xs text-muted-foreground">{fill(words.revision, { revision: view.revision.slice(0, 12) })}</p>
            </div>
            {!view.comparison.temDiferenca && <p role="status">{words.comparison.nothing}</p>}
            <Group title={words.comparison.shared} entries={entries.filter((entry) => entry.idioma === null)} words={words} vocab={vocab} />
            <div className="grid gap-8 xl:grid-cols-2">
              <Group
                title={labels.projectEditor.languages["pt-BR"]}
                lang="pt-BR"
                entries={entries.filter((entry) => entry.idioma === "pt-BR")}
                words={words}
                vocab={vocab}
              />
              <Group
                title={labels.projectEditor.languages.en}
                lang="en"
                entries={entries.filter((entry) => entry.idioma === "en")}
                words={words}
                vocab={vocab}
              />
            </div>
            <DraftActions
              // A new revision is another decision: the buttons start over.
              key={view.revision}
              slug={view.slug}
              revision={view.revision}
              canPublish={view.comparison.temDiferenca}
              words={words}
              actions={{ publish: publishDraft, discard: discardDraft, undo: undoProjectPublication }}
            />
          </section>
        ) : (
          <StateMessage state="empty" message={view.live ? words.none : fill(words.noneNew, { slug: view.slug })} />
        )}

        <section aria-labelledby="history-title" className="space-y-3 border-t border-border pt-6">
          <h2 id="history-title" className="font-title text-xl font-[560]">
            {words.history.title}
          </h2>
          {history.length === 0 ? (
            <p className="text-sm">{words.history.empty}</p>
          ) : (
            <ul className="space-y-2 text-sm" data-draft-history="">
              {history.map((entry) => (
                <li key={`${entry.kind}:${entry.id}`}>
                  {entry.kind === "draft"
                    ? fill(words.history.draft, { status: vocab.draftStatus[entry.status].toLowerCase(), who: entry.by, when: formatDateTime(entry.at) })
                    : fill(words.history.publication, { who: entry.by, when: formatDateTime(entry.at) })}
                  {entry.kind === "publication" && entry.undoneBy && (
                    <span className="text-muted-foreground"> {fill(words.history.undone, { who: entry.undoneBy, when: formatDateTime(entry.undoneAt) })}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
