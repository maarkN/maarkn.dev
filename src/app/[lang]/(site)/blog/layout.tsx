import type { ReactNode } from "react";
import styles from "@/components/site/page.module.css";

/**
 * The `main` of the notes and of every note, here and not in the pages, as
 * the projects and the career do: the title keeps the focus after a navigation.
 */
export default function NotesLayout({ children }: { children: ReactNode }) {
  return (
    <main id="content" tabIndex={-1} className={`site-root ${styles.page}`}>
      {children}
    </main>
  );
}
