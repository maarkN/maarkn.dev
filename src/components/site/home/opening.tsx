import type { Dictionary } from "@/i18n/config";
import { BeamLink } from "@/components/holo/link";
import { PageLink, SectionLink } from "@/components/site/links";
import { site } from "@/lib/site";
import { Shape } from "./section";
import styles from "./home.module.css";

/**
 * The opening: who, whether he is available, what he does, three numbers, and
 * the ways to talk to him, to the 1-minute summary and to his CV. The page's
 * one `h1`. The form beside it is the lens, where the projection starts.
 * `available` is `site.available`, given by the page as the top's is.
 */
export function Opening({ locale, dict, available }: { locale: string; dict: Dictionary; available: boolean }) {
  const t = dict.site.opening;
  const { years, projects, stacks } = dict.bigNumbers.items;

  return (
    <section className={styles.opening} aria-labelledby="opening-title">
      <div className={styles.openingText}>
        <p className={styles.who}>
          {available && <span className={styles.dot} aria-hidden="true" />}
          <strong>{site.name}</strong>
          {available && ` · ${t.available}`}
        </p>
        <h1 id="opening-title" tabIndex={-1}>
          {t.title}
        </h1>
        <p className={styles.lead}>{dict.links.bio}</p>
        <p className={styles.actions}>
          <SectionLink locale={locale} section="contact" size="lg" variant="primary">
            {dict.site.contact}
          </SectionLink>
          <PageLink locale={locale} page="summary" size="lg">
            {t.summary}
          </PageLink>
          <BeamLink href={site.cvPath} prefetch={false} target="_blank" rel="noopener noreferrer">
            {dict.links.links.cv.label}
          </BeamLink>
        </p>
      </div>
      <div className={styles.openingVisual} data-projection-slot="opening">
        <div className={styles.projection}>
          <Shape name="lens" />
        </div>
        <dl className={styles.numbers} aria-label={t.numbers}>
          {[years, projects, stacks].map(({ value, label }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
