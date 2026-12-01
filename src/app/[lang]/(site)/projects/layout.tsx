import type { ReactNode } from "react";
import styles from "@/components/site/projects/projects.module.css";

/**
 * The `main` of the list and of every project, here and not in the pages. After
 * a navigation the router focuses the first element of the page that changed
 * when it can take the focus: a page that started with this `main` would take
 * it from the title whenever only the filter or the search changes, which
 * `PagePassage` (it watches the path) does not see. The pages start with what
 * cannot be focused, and the title keeps it.
 */
export default function ProjectsLayout({ children }: { children: ReactNode }) {
  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.page}`}>
      {children}
    </main>
  );
}
