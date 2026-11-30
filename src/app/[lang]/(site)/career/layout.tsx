import type { ReactNode } from "react";
import styles from "@/components/site/page.module.css";

/**
 * The `main` of the career and of every experience, here and not in the pages,
 * as the projects do: after a navigation the router focuses the first element
 * of the page that changed when it can take the focus, and the title keeps it.
 */
export default function CareerLayout({ children }: { children: ReactNode }) {
  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.page}`}>
      {children}
    </main>
  );
}
