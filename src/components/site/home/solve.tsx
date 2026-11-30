import { Plus, X } from "lucide-react";
import type { Dictionary } from "@/i18n/config";
import { controlClass } from "@/components/holo/button";
import { HoloFrame } from "@/components/holo/frame";
import { BeamLink } from "@/components/holo/link";
import type { RepoProject } from "@/lib/projects-repo";
import { type Pain, SOLVE_PROOFS } from "@/lib/site/home";
import { pageHref } from "@/lib/site/pages";
import { HomeSection, Shape } from "./section";
import styles from "./home.module.css";

/**
 * "What I solve": pains a client would name, each opening the answer and the
 * project that proves it. Native disclosures that share a name, so opening one
 * closes the other, with the keyboard and without JavaScript alike.
 */
export function Solve({ locale, dict, projects }: { locale: string; dict: Dictionary; projects: readonly RepoProject[] }) {
  const t = dict.site.home.solve;
  const bySlug = new Map(projects.map((project) => [project.slug, project]));

  return (
    <HomeSection locale={locale} id="solve" name={dict.site.sections.solve} side="left" visual={<Shape name="chaos" />}>
      <h2>{t.title}</h2>
      <p className={styles.lead}>{t.lead}</p>
      <div className={styles.pains}>
        {Object.entries(t.items).map(([key, { pain, solution }]) => {
          const proof = bySlug.get(SOLVE_PROOFS[key as Pain]);
          return (
            <details key={key} name="solve" className={styles.pain}>
              <summary data-holo="" className={controlClass({ className: styles.painSummary })}>
                <HoloFrame seed={pain} />
                <span className={styles.painLabel}>
                  <span>{pain}</span>
                  <Plus className={styles.whenClosed} aria-hidden="true" />
                  <X className={styles.whenOpen} aria-hidden="true" />
                </span>
              </summary>
              <div className={styles.painBody}>
                <p>{solution}</p>
                {proof && (
                  <p className={styles.proof}>
                    <span className={styles.monogram} aria-hidden="true">
                      {proof.monogram}
                    </span>
                    <BeamLink href={`${pageHref(locale, "projects")}/${proof.slug}`}>{proof.name}</BeamLink>
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </HomeSection>
  );
}
