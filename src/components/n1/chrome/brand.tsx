import { MARK } from "@/lib/brand";
import styles from "./chrome.module.css";

/** The N1 mark, in its own orange. Decorative: the name is beside it, or in the link's label. */
export function N1Mark({ className }: { className?: string }) {
  return (
    <svg className={className ?? styles.mark} viewBox={MARK.viewBox} aria-hidden="true" focusable="false">
      <path d={MARK.path} fill={MARK.color} />
    </svg>
  );
}

/** The mark and the site's name, as the prototype sets them. */
export function BrandWords({ name, domain }: { name: string; domain: string }) {
  return (
    <>
      <N1Mark />
      <b className={styles.brandName}>
        {name}
        <span>{domain}</span>
      </b>
    </>
  );
}
