import Link from "next/link";
import { Icon } from "@/components/n1/kit/icon";
import { TechList } from "@/components/tech/tech-name";
import type { ProjectCategory, ProjectStatus } from "@/lib/projects";
import { langAttr } from "@/lib/project-resolve";
import type { RepoProject } from "@/lib/project-view";
import { projectArt } from "./art";
import { ProjectIcon } from "./project-icon";
import styles from "./projects.module.css";

export type CardLabels = {
  categories: Record<ProjectCategory, string>;
  statuses: Record<ProjectStatus, string>;
};

/**
 * A project in a list: its icon, its status and year, its name, what it is
 * and what it is made with, so a search by technology shows why it matched.
 * The whole card opens it (the name's link covers it). The same markup on the
 * site and in the backoffice's preview (T16), so the two say the same.
 */
export function ProjectCard({
  project,
  locale,
  labels,
  heading = "h2",
}: {
  project: RepoProject;
  locale: string;
  labels: CardLabels;
  heading?: "h2" | "h3";
}) {
  const Heading = heading;
  const { tagline } = project;
  return (
    <article className={styles.card} data-enter="">
      <div className={styles.cardTop}>
        <ProjectIcon project={project} art={projectArt(project.slug)} />
        <Icon name="ne" className={styles.cardArrow} />
      </div>
      <Heading className={styles.cardName}>
        <Link href={`/${locale}/projects/${project.slug}`} className={styles.cardLink}>
          {project.name}
        </Link>
      </Heading>
      {tagline && (
        <p className={styles.cardTagline} lang={langAttr(tagline, locale)}>
          {tagline.value}
        </p>
      )}
      <p className={`mono ${styles.cardMeta}`}>
        <span>
          <span className={styles.dot} data-status={project.status} aria-hidden="true" />
          {labels.statuses[project.status]}
        </span>
        <span>{project.year}</span>
        <span>{labels.categories[project.category]}</span>
      </p>
      {project.stack.length > 0 && <TechList names={project.stack} className={styles.cardStack} />}
    </article>
  );
}
