import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";
import { PageHeader } from "@/components/admin/page-header";
import { StateMessage } from "@/components/admin/table-pager";
import { EventDialog, FieldsDialog } from "@/components/admin/dossier/dialogs";
import { StageSelect } from "@/components/admin/dossier/controls";
import { DossierTabs, isDossierTab } from "@/components/admin/dossier/dossier";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { getAdminFormat, getAdminLabels, getAdminSettings } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import { toDateInputValue } from "@/lib/format";
import { reconcileApplication } from "@/lib/google-calendar/interview-sync";
import {
  logApplicationEvent,
  moveApplicationStage,
  retryInterviewCalendar,
  saveClosureReason,
  saveCompanyText,
  saveProjectContext,
  setChecklistItemDone,
  updateApplicationKeyFields,
} from "./actions";
import { attachSentDocumentFromDossier } from "./document-actions";
import { getApplicationDossier } from "./dossier";
import { addInterview, moveInterview, scheduleInterview, unscheduleInterview } from "./interview-actions";

/** Guard de sessão + leitura por `params`: esta rota nunca é pré-renderizada. */
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { dossier, meta } = await getAdminLabels();
  return { title: `${dossier.title} · ${meta.title}`, robots: { index: false, follow: false } };
}

/**
 * O dossiê completo de uma candidatura, em página própria. O mesmo endereço,
 * aberto da lista ou do quadro, é o painel da rota interceptada
 * (`../@panel/(.)[id]`), com o resumo; recarregado ou aberto de fora, é esta
 * página, com tudo.
 *
 * ── Uma leitura, nove abas ─────────────────────────────────────────────────
 * Tudo sai de UM `findUnique` (`./dossier.ts`). O `<Tabs>` do Radix mantém
 * montado o conteúdo das abas inativas, então uma consulta por aba trocaria
 * um round-trip por nove sem economizar um byte de payload.
 *
 * ── Por que NÃO há `<Suspense>`/`loading.tsx` aqui ─────────────────────────
 * O `notFound()`: assim que a casca é liberada, a resposta já saiu com status
 * 200 e o Next não consegue mais trocá-lo. A página espera a consulta antes de
 * emitir qualquer byte, e um id inexistente responde 404 de verdade.
 *
 * ── As escritas chegam por prop ────────────────────────────────────────────
 * As Server Actions vivem em `./actions.ts`, `./interview-actions.ts` e
 * `./document-actions.ts` e são passadas como referência (§6 do `AGENTS.md`).
 */
export default async function ApplicationDetailPage({
  params,
  searchParams,
}: PageProps<"/admin/applications/[id]">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const [{ id }, query] = await Promise.all([params, searchParams]);
  // ADR 0004: abrir o dossiê é um dos momentos em que a entrevista acompanha o
  // compromisso. Antes da leitura, para a página já mostrar o horário novo.
  const calendar = await reconcileApplication(id);
  const result = await getApplicationDossier(id);
  const labels = await getAdminLabels();
  const { dossier: words, vocab } = labels;
  const email = session.user.email ?? "admin";

  // A3: sem DATABASE_URL (ou com a consulta falhando) a página degrada, e o
  // texto não diz "não encontrada": a candidatura pode existir.
  if (result.status === "unavailable") {
    return (
      <AdminShell email={email} translated>
        <div className="space-y-6 font-text">
          <PageHeader title={words.title} />
          <StateMessage state="failed" message={dbConfigured ? words.unavailable : words.noDatabase} />
        </div>
      </AdminShell>
    );
  }
  if (result.status === "not_found") notFound();

  const { application: app, companyApplications, readAt } = result;
  const [format, { timeZone }] = await Promise.all([getAdminFormat(), getAdminSettings()]);
  const companyName = app.company?.name ?? app.folderName;
  const role = app.roleTitle || app.job?.title || words.noRole;
  const market = app.market ?? app.job?.market;
  const tab = isDossierTab(query.tab) ? query.tab : "summary";

  return (
    <AdminShell email={email} name={companyName} translated>
      <div className="space-y-8 font-text">
        <PageHeader
          title={companyName}
          description={market ? fill(words.role, { role, market }) : role}
          actions={
            <>
              <StageSelect id={app.id} stage={app.stage} action={moveApplicationStage} words={words.stage} vocab={vocab} />
              <EventDialog
                id={app.id}
                action={logApplicationEvent}
                contacts={app.contacts.map((contact) => ({ id: contact.id, name: contact.name }))}
                timeZone={timeZone}
                words={words.event}
                vocab={vocab}
              />
              <FieldsDialog
                id={app.id}
                action={updateApplicationKeyFields}
                inheritedVisa={app.job?.sponsorship ?? null}
                words={words.fields}
                vocab={vocab}
                initial={{
                  roleTitle: app.roleTitle,
                  market: app.market,
                  source: app.source,
                  sponsorship: app.sponsorship,
                  priority: app.priority,
                  fit: app.fit,
                  targetSalary: app.targetSalary,
                  // A5: `appliedAt` é data de calendário (meia-noite UTC).
                  appliedAt: toDateInputValue(app.appliedAt),
                  followUp: app.followUp,
                  outcomeReason: app.outcomeReason,
                  notesMd: app.notesMd,
                }}
              />
              <Button asChild variant="ghost">
                <Link href={`/admin/applications/${app.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  {words.editFull}
                </Link>
              </Button>
            </>
          }
        />

        <DossierTabs
          tab={tab}
          app={app}
          companyApplications={companyApplications}
          readAt={readAt}
          words={words}
          vocab={vocab}
          format={format}
          timeZone={timeZone}
          calendarNotice={calendar.status === "unavailable" ? calendar.message : null}
          actions={{
            checklist: setChecklistItemDone,
            companyText: saveCompanyText,
            projectContext: saveProjectContext,
            closureReason: saveClosureReason,
            retryCalendar: retryInterviewCalendar,
            addInterview,
            moveInterview,
            scheduleInterview,
            unscheduleInterview,
            attachDocument: attachSentDocumentFromDossier,
          }}
        />
      </div>
    </AdminShell>
  );
}
