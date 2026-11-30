import { Code, ExternalLink } from "lucide-react";
import { clsx } from "clsx";
import type { Dictionary } from "@/i18n/config";
import { HoloCard } from "@/components/holo/card";
import { BeamLink, HoloLink } from "@/components/holo/link";
import { TechList } from "@/components/tech/tech-name";
import { langAttr } from "@/lib/project-text";
import type { RepoProject } from "@/lib/projects-repo";
import { personalProjects } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import { HomeSection, Shape } from "./section";
import styles from "./home.module.css";

function ProjectCard({
  project,
  locale,
  dict,
  featured = false,
}: {
  project: RepoProject;
  locale: string;
  dict: Dictionary;
  featured?: boolean;
}) {
  const t = dict.site.home.projects;
  const external = { target: "_blank", rel: "noopener noreferrer", prefetch: false } as const;
  return (
    <HoloCard
      title={project.name}
      href={`${pageHref(locale, "projects")}/${project.slug}`}
      className={clsx(styles.project, featured && styles.featuredProject)}
    >
      {featured && <p className={styles.badge}>{t.featured}</p>}
      {project.tagline && (
        <p className={styles.summary} lang={langAttr(project.tagline, locale)}>
          {project.tagline.value}
        </p>
      )}
      {project.stack.length > 0 && <TechList names={project.stack.slice(0, 4)} className={styles.projectStack} />}
      <p className={styles.projectLinks}>
        {project.links?.demo && (
          <HoloLink size="sm" href={project.links.demo} {...external}>
            <ExternalLink aria-hidden="true" />
            {t.site}
          </HoloLink>
        )}
        {project.links?.repo && (
          <HoloLink size="sm" href={project.links.repo} {...external}>
            <Code aria-hidden="true" />
            {t.code}
          </HoloLink>
        )}
      </p>
    </HoloCard>
  );
}

/** What Marco builds on his own: the projects with open code, one featured. */
export function PersonalProjects({
  locale,
  dict,
  projects,
}: {
  locale: string;
  dict: Dictionary;
  projects: readonly RepoProject[];
}) {
  const t = dict.site.home.projects;
  const { featured, others } = personalProjects(projects);

  return (
    <HomeSection locale={locale} id="projects" name={dict.site.sections.projects} side="right" visual={<Shape name="knot" />}>
      <h2>{t.title}</h2>
      {featured ? (
        <div className={styles.projects}>
          <ProjectCard project={featured} locale={locale} dict={dict} featured />
          {others.length > 0 && (
            <ul className={styles.otherProjects}>
              {others.map((project) => (
                <li key={project.slug}>
                  <ProjectCard project={project} locale={locale} dict={dict} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className={styles.prose}>{t.empty}</p>
      )}
      <p className={styles.after}>
        <BeamLink href={pageHref(locale, "projects")}>{t.all}</BeamLink>
      </p>
    </HomeSection>
  );
}
