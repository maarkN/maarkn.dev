import { Icon } from "@/components/n1/kit/icon";
import type { ProjectCategory, ProjectStatus } from "@/lib/projects";
import type { RepoProject } from "@/lib/project-view";
import { codeAccess, type CodeAccess } from "@/lib/site/projects";
import styles from "./projects.module.css";

export type MetaLabels = {
  categories: Record<ProjectCategory, string>;
  statuses: Record<ProjectStatus, string>;
  code: Record<CodeAccess["kind"], string>;
};

/** Status, year, category and code, under the name: on the page and in the backoffice's preview. */
export function ProjectMeta({ project, labels }: { project: RepoProject; labels: MetaLabels }) {
  return (
    <ul className={`mono ${styles.meta}`} data-meta="">
      <li>
        <span className={styles.dot} data-status={project.status} aria-hidden="true" />
        {labels.statuses[project.status]}
      </li>
      <li>{project.year}</li>
      <li>{labels.categories[project.category]}</li>
      <li>
        <Icon name="braces" />
        {labels.code[codeAccess(project).kind]}
      </li>
    </ul>
  );
}
