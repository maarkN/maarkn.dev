import { HoloCard } from "@/components/holo/card";
import { TechList } from "@/components/tech/tech-name";
import type { Dictionary } from "@/i18n/config";
import { langAttr } from "@/lib/project-text";
import type { RepoProject } from "@/lib/projects-repo";
import { ProjectIcon } from "./project-icon";
import styles from "./projects.module.css";

/**
 * A project in a list: icon, name, summary, what it is and what it is made
 * with, so a search by technology shows why the project matched. The whole
 * card opens it. Its slug is in the address only (design.md of
 * `rebrand-05-projects`).
 */
export function ProjectCard({
  project,
  locale,
  labels,
  heading = "h2",
}: {
  project: RepoProject;
  locale: string;
  labels: Pick<Dictionary["projects"], "categories" | "statuses">;
  heading?: "h2" | "h3";
}) {
  const { tagline } = project;
  return (
    <HoloCard
      href={`/${locale}/projects/${project.slug}`}
      title={project.name}
      heading={heading}
      seed={project.slug}
      className={styles.card}
    >
      <ProjectIcon project={project} />
      {tagline && (
        <p className={styles.cardTagline} lang={langAttr(tagline, locale)}>
          {tagline.value}
        </p>
      )}
      <p className={styles.cardMeta}>
        {[project.year, labels.categories[project.category], labels.statuses[project.status]].join(" · ")}
      </p>
      {project.stack.length > 0 && <TechList names={project.stack} className={styles.cardStack} />}
    </HoloCard>
  );
}
