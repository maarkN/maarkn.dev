import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ProjectActions,
  ProjectAside,
  ProjectMeta,
  ProjectTrail,
  QuickQuestions,
} from "@/components/site/projects/detail";
import { GalleryGrid, GalleryScreen, ProjectGallery } from "@/components/site/projects/gallery";
import { ProjectCard } from "@/components/site/projects/project-card";
import { ProjectIcon } from "@/components/site/projects/project-icon";
import { IconProjection } from "@/components/site/projects/projection";
import styles from "@/components/site/projects/projects.module.css";
import { getDictionary, hasLocale } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { langAttr } from "@/lib/project-text";
import { getAllProjects } from "@/lib/projects-repo";
import { routeAlternates } from "@/lib/seo";
import { nextProject, similarProjects } from "@/lib/site/projects";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/projects/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};
  const project = (await getAllProjects(lang)).find((p) => p.slug === slug);
  if (!project) return {};
  return {
    title: project.name,
    description: project.tagline?.value ?? "",
    alternates: routeAlternates(lang, `/projects/${slug}`),
  };
}

/**
 * One project: where it is, what it is called and what it does; what to do
 * with it; its screen, or the projection of its icon; what it is, Marco's
 * role, what he delivered, the gallery and the quick questions; beside them
 * the fact sheet, the links and the contact; then similar projects and the
 * next one. Text that only exists in the other language is shown in it, with
 * its `lang`. An address that is no project answers 404 (`not-found.tsx`).
 */
export default async function ProjectPage({ params }: PageProps<"/[lang]/projects/[slug]">) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();

  const all = await getAllProjects(lang);
  const project = all.find((p) => p.slug === slug);
  if (!project) notFound();

  const dict = await getDictionary(lang);
  const p = dict.projects;
  const d = p.detail;
  const { tagline, description, role, features } = project;
  const images = project.gallery.map((image, index) => ({
    url: image.url,
    alt: image.caption?.value ?? fill(d.gallery.alt, { name: project.name, n: index + 1 }),
    caption: image.caption?.value ?? null,
    captionLang: langAttr(image.caption, lang),
  }));
  const similar = similarProjects(project, all);
  const next = nextProject(project, all);

  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.page}`}>
      <article className={styles.detail} aria-labelledby="project-title">
        <ProjectTrail
          project={project}
          locale={lang}
          labels={{ trail: d.trail, projects: dict.site.pages.projects, category: p.categories[project.category] }}
        />

        <div className={styles.head}>
          <ProjectIcon project={project} size="lg" />
          <div className={styles.title}>
            <h1 id="project-title" tabIndex={-1}>
              {project.name}
            </h1>
            {tagline && (
              <p className={styles.tagline} lang={langAttr(tagline, lang)}>
                {tagline.value}
              </p>
            )}
            <ProjectMeta project={project} labels={p} />
          </div>
          <ProjectActions project={project} locale={lang} labels={d.actions} />
        </div>

        <ProjectGallery name={project.name} images={images} labels={d.gallery}>
          <div className={styles.screen}>
            {images.length > 0 ? <GalleryScreen index={0} heading="h2" priority /> : <IconProjection project={project} />}
          </div>

          <div className={styles.columns}>
            <div className={styles.body}>
              {description && (
                <section aria-labelledby="what" className={styles.section}>
                  <h2 id="what">{d.sections.what}</h2>
                  <p lang={langAttr(description, lang)}>{description.value}</p>
                </section>
              )}
              {role && (
                <section aria-labelledby="role" className={styles.section}>
                  <h2 id="role">{d.sections.role}</h2>
                  <p lang={langAttr(role, lang)}>{role.value}</p>
                </section>
              )}
              {features && (
                <section aria-labelledby="delivered" className={styles.section}>
                  <h2 id="delivered">{d.sections.delivered}</h2>
                  <ul lang={langAttr(features, lang)} className={styles.delivered}>
                    {features.value.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </section>
              )}
              {images.length > 0 && (
                <section aria-labelledby="gallery" className={styles.section}>
                  <h2 id="gallery">{d.sections.gallery}</h2>
                  <GalleryGrid />
                </section>
              )}
              <QuickQuestions
                project={project}
                locale={lang}
                labels={{ title: d.sections.questions, questions: d.questions, privateNote: p.privateNote }}
              />
            </div>

            <ProjectAside
              project={project}
              locale={lang}
              labels={p}
              contact={{ link: dict.site.contact, text: dict.site.footer.contact }}
            />
          </div>
        </ProjectGallery>

        {similar.length > 0 && (
          <section aria-labelledby="similar" className={styles.more}>
            <h2 id="similar">{d.similar}</h2>
            <ul className={styles.grid}>
              {similar.map((other) => (
                <li key={other.slug}>
                  <ProjectCard project={other} locale={lang} labels={p} heading="h3" />
                </li>
              ))}
            </ul>
          </section>
        )}

        {next && (
          <section aria-labelledby="next" className={styles.more}>
            <h2 id="next">{d.next}</h2>
            <div className={styles.next}>
              <ProjectCard project={next} locale={lang} labels={p} heading="h3" />
            </div>
          </section>
        )}
      </article>
    </main>
  );
}
