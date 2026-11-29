import clsx from "clsx";
import { accentStyle, ProjectGlyph, type IconProject } from "./project-icon";
import styles from "./projects.module.css";

/** From the back to the front: each layer a little higher, larger and brighter. */
const LAYERS = 4;

/**
 * The projection of a project's icon, for a project without a screen
 * (docs/design/site.md): the same glyph in layers over the emitter, with scan
 * lines. Decoration only; with reduced motion it is the still last frame.
 */
export function IconProjection({ project, compact = false }: { project: IconProject; compact?: boolean }) {
  return (
    <div className={clsx(styles.projection, compact && styles.projectionCompact)} style={accentStyle(project)} aria-hidden="true">
      <span className={styles.emitter} />
      <span className={styles.cone} />
      <span className={styles.layers}>
        {Array.from({ length: LAYERS }, (_, layer) => (
          <span key={layer} className={styles.layer} data-layer={layer}>
            <ProjectGlyph project={project} className={styles.layerGlyph} />
          </span>
        ))}
      </span>
      <span className={styles.scanLines} />
    </div>
  );
}
