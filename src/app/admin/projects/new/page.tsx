import { redirect } from "next/navigation";
import { saveProject } from "@/app/_actions/admin-projects";
import { AdminShell } from "@/components/admin/admin-shell";
import { PageHeader } from "@/components/admin/page-header";
import { ProjectEditor } from "@/components/admin/project-editor/editor";
import { auth } from "@/lib/auth";
import { getAdminLabels } from "@/lib/admin/request";
import { previewLabels, projectSeed } from "../editor-labels";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { projectEditor, meta } = await getAdminLabels();
  return { title: `${projectEditor.newTitle} · ${meta.title}`, robots: { index: false, follow: false } };
}

/** A new project: the editor, empty, with its preview. The gallery comes once it is saved. */
export default async function NewProjectPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login"); // A1

  const [{ projectEditor: words, vocab, gallery }, preview] = await Promise.all([getAdminLabels(), previewLabels()]);

  return (
    <AdminShell email={session.user.email ?? "admin"} translated>
      <div className="space-y-8 font-text">
        <PageHeader title={words.newTitle} description={words.description} />
        <ProjectEditor
          project={null}
          images={[]}
          seed={projectSeed("")}
          words={words}
          vocab={vocab}
          preview={preview}
          action={saveProject}
        />
        <section aria-labelledby="gallery-title" className="space-y-2 border-t border-border pt-8">
          <h2 id="gallery-title" className="font-title text-xl font-[560]">
            {gallery.title}
          </h2>
          <p className="text-sm text-muted-foreground">{gallery.newProject}</p>
        </section>
      </div>
    </AdminShell>
  );
}
