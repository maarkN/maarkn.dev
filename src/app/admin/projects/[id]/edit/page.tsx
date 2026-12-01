import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminFormat } from "@/lib/admin/request";
import { decodeStringList } from "@/lib/json-list";
import { undoablePublication } from "@/lib/project-drafts";
import { AdminShell } from "@/components/admin/admin-shell";
import { PageHeader } from "@/components/admin/page-header";
import { ProjectForm } from "@/components/admin/project-form";
import { UndoPublication } from "@/components/admin/undo-publication";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function EditProjectPage({
  params,
}: PageProps<"/admin/projects/[id]/edit">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  // A3: without DATABASE_URL the page degrades instead of throwing.
  if (!dbConfigured) {
    return (
      <AdminShell email={session.user.email ?? "admin"}>
        <div className="space-y-4">
          <PageHeader
            title="Editar projeto"
          />
          <Card>
            <CardContent className="py-8 text-center text-destructive">
              Banco indisponível: DATABASE_URL não está configurada.
            </CardContent>
          </Card>
        </div>
      </AdminShell>
    );
  }

  const { id } = await params;
  const project = await db.project.findUnique({ where: { id } });
  if (!project) notFound();
  // ADR 0005: the last publication by draft, while it can be undone.
  const publication = await undoablePublication(project.id);
  const { formatDateTime } = await getAdminFormat();

  return (
    <AdminShell email={session.user.email ?? "admin"} name={project.name}>
      <div className="space-y-4">
        <PageHeader
          title={project.name}
          description={`/${project.slug} · ${project.year}`}
        />
        {publication ? (
          <UndoPublication
            // Another publication is another control: a dialog opened for the
            // one before closes instead of undoing this one.
            key={publication.id}
            project={{ id: project.id, name: project.name, slug: project.slug }}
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
        ) : null}
        <ProjectForm
          // The fields are uncontrolled: a new version of the row, such as an
          // undone publication, draws them again from it.
          key={project.updatedAt.toISOString()}
          project={{
            id: project.id,
            slug: project.slug,
            name: project.name,
            year: project.year,
            category: project.category,
            status: project.status,
            featured: project.featured,
            monogram: project.monogram,
            accentFrom: project.accentFrom,
            accentTo: project.accentTo,
            // String-JSON columns stay String-JSON in this phase (F1 decides).
            stack: decodeStringList(project.stackJson),
            sourceVisibility: project.sourceVisibility,
            repoUrl: project.repoUrl,
            demoUrl: project.demoUrl,
            caseUrl: project.caseUrl,
            tagline: project.tagline,
            description: project.description,
            role: project.role,
            features: decodeStringList(project.featuresJson),
            taglinePt: project.taglinePt,
            descriptionPt: project.descriptionPt,
            rolePt: project.rolePt,
            featuresPt: decodeStringList(project.featuresPtJson),
            caseProblemPt: project.caseProblemPt,
            caseProblemEn: project.caseProblemEn,
            caseWorkPt: project.caseWorkPt,
            caseWorkEn: project.caseWorkEn,
            caseResultPt: project.caseResultPt,
            caseResultEn: project.caseResultEn,
            casePosition: project.casePosition,
            coverImage: project.coverImage,
          }}
        />
      </div>
    </AdminShell>
  );
}
