import { notFound, redirect } from "next/navigation";
import { DossierPanel } from "@/components/admin/dossier/panel";
import { DossierSummary } from "@/components/admin/dossier/dossier";
import { StateMessage } from "@/components/admin/table-pager";
import { Translated } from "@/components/admin/admin-locale";
import { auth } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { getAdminFormat, getAdminLabels } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import { reconcileApplication } from "@/lib/google-calendar/interview-sync";
import { getApplicationDossier } from "../../[id]/dossier";

export const dynamic = "force-dynamic";

/**
 * The dossier in a panel, over the list or the board that opened it (design
 * of `rebrand-11-admin-screens`: one reading for the panel and the page, the
 * panel by an intercepted route, so the address is always the same). It reads
 * what the page reads, and shows the summary; the full dossier is the same
 * address, loaded as a document.
 */
export default async function DossierPanelPage({ params }: PageProps<"/admin/applications/[id]">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const { id } = await params;
  // ADR 0004: opening the dossier is one of the moments an interview follows
  // its compromisso, here as on the page.
  await reconcileApplication(id);
  const result = await getApplicationDossier(id);
  const { dossier: words, vocab } = await getAdminLabels();

  if (result.status === "not_found") notFound();
  if (result.status === "unavailable") {
    return (
      <DossierPanel id={id} title={words.title} description="" openLabel={words.panel.open}>
        <Translated>
          <StateMessage state="failed" message={dbConfigured ? words.unavailable : words.noDatabase} />
        </Translated>
      </DossierPanel>
    );
  }

  const { application: app, readAt } = result;
  const format = await getAdminFormat();
  const role = app.roleTitle || app.job?.title || words.noRole;
  const market = app.market ?? app.job?.market;

  return (
    <DossierPanel
      id={app.id}
      title={app.company?.name ?? app.folderName}
      description={market ? fill(words.role, { role, market }) : role}
      openLabel={words.panel.open}
    >
      <Translated className="font-text">
        <DossierSummary app={app} readAt={readAt} words={words} vocab={vocab} format={format} />
      </Translated>
    </DossierPanel>
  );
}
