import Image from "next/image";
import clsx from "clsx";
import type { RepoProject } from "@/lib/projects-repo";
import { IconProjection } from "./projection";
import styles from "./projects.module.css";

/**
 * What a project looks like where it is only shown, not opened: its first
 * image, or the projection of its icon. Nothing here answers a click, so there
 * is no frame (docs/design/fundamentos.md); the image repeats what the text
 * beside it says, so it is decorative.
 */
export function ProjectScreen({ project, compact = false }: { project: RepoProject; compact?: boolean }) {
  const first = project.gallery[0];
  if (!first) return <IconProjection project={project} compact={compact} />;
  return (
    <div className={clsx(styles.still, compact && styles.projectionCompact)}>
      <Image src={first.url} alt="" width={1280} height={720} sizes="(min-width: 1180px) 680px, 100vw" />
    </div>
  );
}
