import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileDiff } from "lucide-react";
import { saveProject } from "@/app/_actions/admin-projects";
import { addProjectImages, moveProjectImage, removeProjectImage, saveImageCaptions } from "@/app/_actions/project-gallery";
import { AdminShell } from "@/components/admin/admin-shell";
import { PageHeader } from "@/components/admin/page-header";
import { ProjectEditor } from "@/components/admin/project-editor/editor";
import { GalleryEditor } from "@/components/admin/project-editor/gallery";
import { StateMessage } from "@/components/admin/table-pager";
import { UndoPublication } from "@/components/admin/undo-publication";
import { HoloNotice } from "@/components/holo/notice";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { db, dbConfigured } from "@/lib/db";
import { getAdminFormat, getAdminLabels } from "@/lib/admin/request";
import { fill } from "@/lib/admin/text";
import { decodeStringList } from "@/lib/json-list";
import { undoablePublication } from "@/lib/project-drafts";
import { previewLabels, projectSeed } from "../../editor-labels";

export const dynamic = "force-dynamic";

/** The tab says which project is being edited, as the heading does; its name only to a session (A1). */
export async function generateMetadata({ params }: PageProps<"/admin/projects/[id]/edit">) {
  const [{ projectEditor, meta }, session, { id }] = await Promise.all([getAdminLabels(), auth(), params]);
  const project =
    session?.user && dbConfigured ? await db.project.findUnique({ where: { id }, select: { name: true } }) : null;
  const title = project ? fill(projectEditor.editTitle, { name: project.name }) : projectEditor.newTitle;
  return { title: `${title} · ${meta.title}`, robots: { index: false, follow: false } };
}

/**
 * The editor of a project (spec admin-portfolio-editor): the form with the
 * preview, the gallery, the way to review an open draft, and the undo of the
 * last publication by draft while there is one (ADR 0005).
 */
export default async function EditProjectPage({ params }: PageProps<"/admin/projects/[id]/edit">) {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const labels = await getAdminLabels();
  const { projectEditor: words, vocab, gallery, drafts } = labels;
  const email = session.user.email ?? "admin";

  // A3: without DATABASE_URL the page degrades instead of throwing.
  if (!dbConfigured) {
    return (
      <AdminShell email={email} translated>
        <div className="space-y-6 font-text">
          <PageHeader title={words.newTitle} />
          <StateMessage state="failed" message={words.noDatabase} />
        </div>
      </AdminShell>
    );
  }

  const { id } = await params;
  const project = await db.project.findUnique({
    where: { id },
    include: { images: { orderBy: { position: "asc" } } },
  });
  if (!project) notFound();
  const [publication, draft, preview, { formatDateTime }] = await Promise.all([
    // ADR 0005: the last publication by draft, while it can be undone.
    undoablePublication(project.id),
    db.projectDraft.findFirst({ where: { projectId: project.id, status: "open" }, select: { createdBy: true } }),
    previewLabels(),
    getAdminFormat(),
  ]);
  const images = project.images ?? [];

  return (
    <AdminShell email={email} name={project.name} translated>
      <div className="space-y-8 font-text">
        <PageHeader title={fill(words.editTitle, { name: project.name })} description={words.description} />
        {draft && (
          <HoloNotice tone="info" title={fill(words.draftBanner, { who: draft.createdBy })}>
            <Button asChild variant="outline">
              <Link href={`/admin/projects/drafts/${project.slug}`}>
                <FileDiff aria-hidden="true" />
                {words.draftReview}
              </Link>
            </Button>
          </HoloNotice>
        )}
        {publication ? (
          <UndoPublication
            // Another publication is another control: a dialog opened for the
            // one before closes instead of undoing this one.
            key={publication.id}
            project={{ id: project.id, name: project.name, slug: project.slug }}
            words={drafts.undo}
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
        <ProjectEditor
          // The fields are uncontrolled: a new version of the row, such as an
          // undone publication, draws them again from it.
          key={project.updatedAt.toISOString()}
          action={saveProject}
          words={words}
          vocab={vocab}
          preview={preview}
          seed={projectSeed(project.slug)}
          images={images.map((image) => ({ path: image.path, captionEn: image.captionEn, captionPt: image.captionPt }))}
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
            stack: decodeStringList(project.stackJson),
            sourceVisibility: project.sourceVisibility,
            repoUrl: project.repoUrl,
            demoUrl: project.demoUrl,
            caseUrl: project.caseUrl,
            tagline: project.tagline,
            taglinePt: project.taglinePt,
            description: project.description,
            descriptionPt: project.descriptionPt,
            role: project.role,
            rolePt: project.rolePt,
            features: decodeStringList(project.featuresJson),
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
        <section aria-labelledby="gallery-title" className="space-y-4 border-t border-border pt-8">
          <div className="space-y-1">
            <h2 id="gallery-title" className="font-title text-xl font-[560]">
              {gallery.title}
            </h2>
            <p className="text-sm text-muted-foreground">{gallery.description}</p>
          </div>
          <GalleryEditor
            projectId={project.id}
            images={images.map((image) => ({
              id: image.id,
              path: image.path,
              position: image.position,
              captionPt: image.captionPt,
              captionEn: image.captionEn,
            }))}
            words={gallery}
            actions={{ add: addProjectImages, move: moveProjectImage, captions: saveImageCaptions, remove: removeProjectImage }}
          />
        </section>
      </div>
    </AdminShell>
  );
}
