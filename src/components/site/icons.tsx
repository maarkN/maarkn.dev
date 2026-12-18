import { MARK } from "@/lib/brand";
import { SITE_THEME_SWATCH, type SiteTheme } from "@/lib/site-theme";
import styles from "./site.module.css";

/**
 * The mark, N1, in its own orange. Decorative; the name is text beside it. The
 * top of the backoffice draws it in every theme, and so does the old site's.
 */
export function Mark() {
  return (
    <svg className={styles.mark} viewBox={MARK.viewBox} aria-hidden="true" focusable="false">
      <path d={MARK.path} />
    </svg>
  );
}

/** A theme by its two colours; without one, the colours of the theme that is on. */
export function Swatch({ theme }: { theme?: SiteTheme }) {
  const [beam, page] = theme ? SITE_THEME_SWATCH[theme] : ["var(--beam)", "var(--bg)"];
  return (
    <span
      className={styles.swatch}
      style={{ background: `linear-gradient(135deg, ${beam} 50%, ${page} 50%)` }}
      aria-hidden="true"
    />
  );
}
