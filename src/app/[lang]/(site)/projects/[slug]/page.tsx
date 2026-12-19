import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonAnchor, ButtonLink } from "@/components/n1/kit/button";
import { InlineAnchor } from "@/components/n1/kit/link";
import { Kicker } from "@/components/n1/kit/kicker";
import { Trail } from "@/components/n1/pages/cover";
import { lostMetadata } from "@/components/n1/pages/lost";
import pageStyles from "@/components/n1/pages/page.module.css";
import { quickAnswers } from "@/components/n1/pages/projects/answers";
import { projectArt } from "@/components/n1/pages/projects/art";
import { CopyLink } from "@/components/n1/pages/projects/copy-link";
import { GalleryGrid, GalleryScreen, ProjectGallery } from "@/components/n1/pages/projects/gallery";
import { ProjectMeta } from "@/components/n1/pages/projects/meta";
import { ProjectCard } from "@/components/n1/pages/projects/project-card";
import { ProjectIcon } from "@/components/n1/pages/projects/project-icon";
import styles from "@/components/n1/pages/projects/projects.module.css";
import { TechList } from "@/components/tech/tech-name";
import { getDictionary, hasLocale } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { langAttr } from "@/lib/project-text";
import { getAllProjects } from "@/lib/projects-repo";
import { pageMetadata } from "@/lib/seo";
import { sectionHref } from "@/lib/site/pages";
import { codeAccess, hostOf, listHref, nextProject, projectActions, similarProjects } from "@/lib/site/projects";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/projects/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};
  const project = (await getAllProjects(lang)).find((p) => p.slug === slug);
  if (!project) return lostMetadata(lang);
  return pageMetadata(lang, `/projects/${slug}`, { title: project.name, description: project.tagline?.value ?? "" });
}

/**
 * One project, in N1: the path back, its icon, name and facts, what to do
 * with it; its first image whole under them, or without images its icon on a
 * stand beside them (once: not also small before the name); then
 * on paper what it is, Marco's role, what he delivered, the gallery and the
 * quick questions, beside the fact sheet, the links and the way to talk; then
 * similar projects and the next one. Text that only exists in the other
 * language is shown in it, with its `lang`. An address that is no project
 * answers 404 (`not-found.tsx`).
 */
export default async function ProjectPage({ params }: PageProps<"/[lang]/projects/[slug]">) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();

  const all = await getAllProjects(lang);
  const project = all.find((p) => p.slug === slug);
  if (!project) notFound();

  const dict = await getDictionary(lang);
  const p = dict.projects;
  const words = dict.site.n1.pages;
  const d = words.project;
  const sections = p.detail.sections;
  const metaLabels = { categories: p.categories, statuses: p.statuses, code: p.detail.code };
  const { tagline, description, role, features } = project;
  const category = p.categories[project.category];
  const { open, code, demo } = projectActions(project);
  const host = hostOf(open);
  const newTab = ` (${words.newTab})`;
  const images = project.gallery.map((image, index) => ({
    url: image.url,
    // Not the caption: it is beside the image, as the name of its link.
    alt: fill(d.gallery.alt, { name: project.name, n: index + 1 }),
    caption: image.caption?.value ?? null,
    captionLang: langAttr(image.caption, lang),
  }));
  const similar = similarProjects(project, all);
  const next = nextProject(project, all);

  return (
    <article aria-labelledby="project-title">
      <header className={pageStyles.cover}>
        <div className="frame">
          <Trail
            label={words.trail}
            steps={[
              { label: dict.site.pages.projects, href: listHref(lang, { filter: null, query: "" }) },
              { label: category, href: listHref(lang, { filter: project.category, query: "" }) },
              { label: project.name },
            ]}
          />
          <div className={styles.top} data-stand={images.length > 0 ? undefined : ""}>
            {images.length > 0 && <ProjectIcon project={project} art={projectArt(project.slug)} size="lg" />}
            <div>
              <Kicker>{fill(d.kicker, { category, year: project.year })}</Kicker>
              <h1 id="project-title" tabIndex={-1} className={pageStyles.title} data-long="">
                {project.name}
              </h1>
              {tagline && (
                <p className={`lead ${pageStyles.lead}`} lang={langAttr(tagline, lang)}>
                  {tagline.value}
                </p>
              )}
              <ProjectMeta project={project} labels={metaLabels} />
              <div className={pageStyles.actions} role="group" aria-label={d.actions.label}>
                {open && (
                  <ButtonAnchor href={open} target="_blank" rel="noopener noreferrer" variant="primary" icon="ne">
                    {host ? fill(d.actions.open, { host }) : d.actions.openSite}
                    <span className="sr-only">{newTab}</span>
                  </ButtonAnchor>
                )}
                {code && (
                  <ButtonAnchor href={code} target="_blank" rel="noopener noreferrer" icon="braces" iconBefore>
                    {d.actions.code}
                    <span className="sr-only">{newTab}</span>
                  </ButtonAnchor>
                )}
                {demo && (
                  <ButtonLink href={sectionHref(lang, "contact")} variant="primary" icon="right">
                    {d.actions.demo}
                  </ButtonLink>
                )}
                <CopyLink labels={d.actions} />
              </div>
            </div>
            {images.length === 0 && (
              <div className={styles.showroom} aria-hidden="true" data-showroom="">
                <div className={styles.stand}>
                  <ProjectIcon project={project} art={projectArt(project.slug)} size="xl" />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <ProjectGallery name={project.name} images={images} labels={d.gallery}>
        {images.length > 0 && (
          <div className={styles.screenBand}>
            <div className="frame" data-enter="">
              <GalleryScreen />
            </div>
          </div>
        )}

        <div className={`${pageStyles.paper} ${pageStyles.band}`} data-surface="paper">
          <div className={`frame ${styles.columns}`}>
            <div className={styles.body}>
              {description && (
                <section aria-labelledby="what" data-enter="">
                  <h2 id="what" className={pageStyles.subheading}>
                    {sections.what}
                  </h2>
                  <p className={styles.prose} lang={langAttr(description, lang)}>
                    {description.value}
                  </p>
                </section>
              )}
              {role && (
                <section aria-labelledby="role" data-enter="">
                  <h2 id="role" className={pageStyles.subheading}>
                    {sections.role}
                  </h2>
                  <p className={styles.prose} lang={langAttr(role, lang)}>
                    {role.value}
                  </p>
                </section>
              )}
              {features && (
                <section aria-labelledby="delivered" data-enter="">
                  <h2 id="delivered" className={pageStyles.subheading}>
                    {sections.delivered}
                  </h2>
                  <ul lang={langAttr(features, lang)} className={styles.delivered}>
                    {features.value.map((feature) => (
                      <li key={feature}>{feature}</li>
                    ))}
                  </ul>
                </section>
              )}
              {images.length > 0 && (
                <section aria-labelledby="gallery" data-enter="">
                  <h2 id="gallery" className={pageStyles.subheading}>
                    {d.sections.gallery}
                  </h2>
                  <GalleryGrid />
                </section>
              )}
              <section aria-labelledby="questions" data-enter="">
                <h2 id="questions" className={pageStyles.subheading}>
                  {d.sections.questions}
                </h2>
                <dl className={styles.questions}>
                  {quickAnswers(project, lang, { questions: d.questions, privateNote: d.privateNote }).map(
                    ({ question, answer, lang: answerLang }) => (
                      <div key={question}>
                        <dt>{question}</dt>
                        <dd lang={answerLang}>{answer}</dd>
                      </div>
                    ),
                  )}
                </dl>
              </section>
            </div>

            <aside className={styles.aside}>
              <section aria-labelledby="facts" className={styles.asideBlock}>
                <h2 id="facts">{d.facts.title}</h2>
                <dl className={styles.facts}>
                  <div>
                    <dt>{d.facts.status}</dt>
                    <dd>{p.statuses[project.status]}</dd>
                  </div>
                  <div>
                    <dt>{d.facts.year}</dt>
                    <dd>{project.year}</dd>
                  </div>
                  <div>
                    <dt>{d.facts.category}</dt>
                    <dd>{category}</dd>
                  </div>
                  <div>
                    <dt>{d.facts.code}</dt>
                    <dd>{p.detail.code[codeAccess(project).kind]}</dd>
                  </div>
                  {project.stack.length > 0 && (
                    <div>
                      <dt>{d.facts.stack}</dt>
                      <dd>
                        <TechList names={project.stack} className={styles.stack} />
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              <section aria-labelledby="links" className={styles.asideBlock}>
                <h2 id="links">{d.links.title}</h2>
                {open || code ? (
                  <ul className={styles.links}>
                    {open && (
                      <li>
                        <span>{d.links.site}</span>
                        <InlineAnchor href={open} target="_blank" newTabLabel={words.newTab}>
                          {host ?? open}
                        </InlineAnchor>
                      </li>
                    )}
                    {code && (
                      <li>
                        <span>{d.links.code}</span>
                        <InlineAnchor href={code} target="_blank" newTabLabel={words.newTab}>
                          {hostOf(code) ?? code}
                        </InlineAnchor>
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className={styles.note}>{d.links.none}</p>
                )}
              </section>

              <section aria-labelledby="talk" className={`${styles.asideBlock} ${styles.talk}`}>
                <h2 id="talk">{d.contact.title}</h2>
                <p>{d.contact.text}</p>
                <ButtonLink href={sectionHref(lang, "contact")} variant="primary" compact icon="right">
                  {d.contact.link}
                </ButtonLink>
              </section>
            </aside>
          </div>
        </div>
      </ProjectGallery>

      {similar.length > 0 && (
        <section aria-labelledby="similar" className={styles.more}>
          <div className="frame">
            <h2 id="similar" className={pageStyles.heading}>
              {d.similar}
            </h2>
            <ul className={styles.grid}>
              {similar.map((other) => (
                <li key={other.slug}>
                  <ProjectCard project={other} locale={lang} labels={p} heading="h3" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {next && (
        <section aria-labelledby="next" className={styles.more}>
          <div className="frame">
            <h2 id="next" className={pageStyles.heading}>
              {d.next}
            </h2>
            <div className={styles.next}>
              <ProjectCard project={next} locale={lang} labels={p} heading="h3" />
            </div>
          </div>
        </section>
      )}
    </article>
  );
}
