import { MARK } from "@/lib/brand";
import { SITE_THEME_SWATCH, type SiteTheme } from "@/lib/site-theme";
import styles from "./site.module.css";

/** The mark: an M drawn twice, as a hologram is. Decorative; the name is text beside it. */
export function Mark() {
  return (
    <svg className={styles.mark} viewBox={MARK.viewBox} aria-hidden="true" focusable="false">
      <path d={MARK.outer[0]} />
      <path d={MARK.inner} className={styles.markInner} />
      <path d={MARK.outer[1]} />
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
