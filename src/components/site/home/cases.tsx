import Image from "next/image";
import type { Dictionary } from "@/i18n/config";
import { HoloScreen } from "@/components/holo/card";
import { BeamLink } from "@/components/holo/link";
import { langAttr, type Localized, type ResolvedCase } from "@/lib/project-text";
import type { RepoProject } from "@/lib/projects-repo";
import { pageHref } from "@/lib/site/pages";
import { HomeSection, Shape } from "./section";
import styles from "./home.module.css";

export type SuccessCase = RepoProject & { successCase: ResolvedCase };

/** The case's screen: its cover, or the first image of its gallery, or its monogram. */
function Screen({ project }: { project: RepoProject }) {
  const url = project.coverImage ?? project.gallery.find((image) => image.url)?.url ?? null;
  if (url) {
    return <Image src={url} alt="" width={1280} height={720} sizes="(min-width: 980px) 40vw, 100vw" />;
  }
  return (
    <span className={styles.placeholder} aria-hidden="true">
      {project.monogram}
    </span>
  );
}

function Part({ term, text, locale }: { term: string; text: Localized<string> | null; locale: string }) {
  if (!text) return null;
  return (
    <div>
      <dt>{term}</dt>
      <dd lang={langAttr(text, locale)}>{text.value}</dd>
    </div>
  );
}

/**
 * The success cases Marco chose, in his order, at most three: what was wrong,
 * what was done, what came out. The words are the database's, or the seed's,
 * and they say how the product really is (live, in a closed beta). Fewer cases
 * are fewer cards; none is a sentence and the way to every project.
 */
export function Cases({ locale, dict, cases }: { locale: string; dict: Dictionary; cases: readonly SuccessCase[] }) {
  const t = dict.site.home.cases;
  const projects = pageHref(locale, "projects");

  return (
    <HomeSection locale={locale} id="cases" name={dict.site.sections.cases} side="right" visual={<Shape name="screens" />}>
      <h2>{t.title}</h2>
      {cases.length === 0 ? (
        <p className={styles.prose}>{t.empty}</p>
      ) : (
        <ol className={styles.cases}>
          {cases.map((project) => (
            <li key={project.slug}>
              <HoloScreen title={project.name} href={`${projects}/${project.slug}`} media={<Screen project={project} />}>
                <p className={styles.meta}>
                  {[dict.projects.statuses[project.status], project.year, dict.projects.categories[project.category]].join(
                    " · ",
                  )}
                </p>
                <dl className={styles.case}>
                  <Part term={t.problem} text={project.successCase.problem} locale={locale} />
                  <Part term={t.work} text={project.successCase.work} locale={locale} />
                  <Part term={t.result} text={project.successCase.result} locale={locale} />
                </dl>
              </HoloScreen>
            </li>
          ))}
        </ol>
      )}
      <p className={styles.after}>
        <BeamLink href={projects}>{t.all}</BeamLink>
      </p>
    </HomeSection>
  );
}
