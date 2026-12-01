import { ArrowUpRight, CodeXml } from "lucide-react";
import { BeamLink, HoloAnchor } from "@/components/holo/link";
import { SectionLink } from "@/components/site/links";
import { TechList } from "@/components/tech/tech-name";
import type { Dictionary } from "@/i18n/config";
import { fill } from "@/lib/admin/text";
import { langAttr, type Localized } from "@/lib/project-text";
import type { RepoProject } from "@/lib/projects-repo";
import {
  availability,
  codeAccess,
  hostOf,
  listHref,
  projectActions,
  roleSummary,
  type CodeAccess,
} from "@/lib/site/projects";
import { CopyLink } from "./copy-link";
import styles from "./projects.module.css";

type Projects = Dictionary["projects"];
type Detail = Projects["detail"];

/** `lang` of a piece of text, when it is not the page's. */
const langOf = (text: Localized<unknown> | null, locale: string) => langAttr(text, locale);

/** The words of an open, unpublished or private code. */
export function codeLabel(access: CodeAccess, labels: Detail["code"]): string {
  return labels[access.kind];
}

/** Projects, its category, the project: where it is, with the way back. */
export function ProjectTrail({
  project,
  locale,
  labels,
}: {
  project: RepoProject;
  locale: string;
  labels: { trail: string; projects: string; category: string };
}) {
  return (
    <nav aria-label={labels.trail} className={styles.trail}>
      <ol>
        <li>
          <BeamLink href={listHref(locale, { filter: null, query: "" })}>{labels.projects}</BeamLink>
        </li>
        <li>
          <BeamLink href={listHref(locale, { filter: project.category, query: "" })}>{labels.category}</BeamLink>
        </li>
        <li aria-current="page">{project.name}</li>
      </ol>
    </nav>
  );
}

/** Status, year, category and code, under the name. */
export function ProjectMeta({
  project,
  labels,
}: {
  project: RepoProject;
  labels: Pick<Projects, "statuses" | "categories"> & { detail: Pick<Detail, "code"> };
}) {
  return (
    <ul className={styles.meta}>
      <li>
        <span className={styles.dot} data-status={project.status} aria-hidden="true" />
        {labels.statuses[project.status]}
      </li>
      <li>{project.year}</li>
      <li>{labels.categories[project.category]}</li>
      <li>
        <CodeXml aria-hidden="true" className={styles.metaIcon} />
        {codeLabel(codeAccess(project), labels.detail.code)}
      </li>
    </ul>
  );
}

/** Open it, see the code, copy the link; without a site or public code, ask for a demonstration. */
export function ProjectActions({
  project,
  locale,
  labels,
}: {
  project: RepoProject;
  locale: string;
  labels: Detail["actions"];
}) {
  const { open, code, demo } = projectActions(project);
  const host = hostOf(open);
  return (
    <div className={styles.actions}>
      {open && (
        <HoloAnchor href={open} target="_blank" rel="noopener noreferrer" variant="primary" seed={`${project.slug}-open`}>
          {host ? fill(labels.open, { host }) : labels.openSite}
          <ArrowUpRight aria-hidden="true" />
          <span className={styles.hidden}>{labels.newTab}</span>
        </HoloAnchor>
      )}
      {code && (
        <HoloAnchor href={code} target="_blank" rel="noopener noreferrer" seed={`${project.slug}-code`}>
          <CodeXml aria-hidden="true" />
          {labels.code}
          <span className={styles.hidden}>{labels.newTab}</span>
        </HoloAnchor>
      )}
      {demo && (
        <SectionLink locale={locale} section="contact" variant="primary" seed={`${project.slug}-demo`}>
          {labels.demo}
        </SectionLink>
      )}
      <CopyLink labels={labels} />
    </div>
  );
}

/** Asked from the project's own data: is it live, what was the role, is the code open, with what. */
export function quickAnswers(
  project: RepoProject,
  locale: string,
  labels: { questions: Detail["questions"]; privateNote: string },
): { question: string; answer: string; lang?: string }[] {
  const q = labels.questions;
  const live = availability(project);
  const code = codeAccess(project);
  const answers: { question: string; answer: string; lang?: string }[] = [
    {
      question: q.live.question,
      answer:
        live.kind === "live"
          ? live.host
            ? fill(q.live.at, { host: live.host })
            : q.live.yes
          : q.live[live.kind],
    },
  ];
  if (project.role) {
    answers.push({
      question: q.role.question,
      answer: roleSummary(project.role.value),
      lang: langOf(project.role, locale),
    });
  }
  answers.push({
    question: q.code.question,
    answer:
      code.kind === "open"
        ? code.host
          ? fill(q.code.at, { host: code.host })
          : q.code.yes
        : code.kind === "private"
          ? labels.privateNote
          : q.code.unpublished,
  });
  if (project.stack.length > 0) {
    const list = new Intl.ListFormat(locale, { type: "conjunction" }).format(project.stack);
    answers.push({ question: q.stack.question, answer: `${list}.` });
  }
  return answers;
}

export function QuickQuestions({
  project,
  locale,
  labels,
}: {
  project: RepoProject;
  locale: string;
  labels: { title: string; questions: Detail["questions"]; privateNote: string };
}) {
  return (
    <section aria-labelledby="questions" className={styles.section}>
      <h2 id="questions">{labels.title}</h2>
      <dl className={styles.questions}>
        {quickAnswers(project, locale, labels).map(({ question, answer, lang }) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd lang={lang}>{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Beside the text: the fact sheet, the links and the way to talk. */
export function ProjectAside({
  project,
  locale,
  labels,
  contact,
}: {
  project: RepoProject;
  locale: string;
  labels: Projects;
  contact: { link: string; text: string };
}) {
  const d = labels.detail;
  const access = codeAccess(project);
  const { open, code } = projectActions(project);
  return (
    <aside className={styles.aside}>
      <section aria-labelledby="facts" className={styles.asideBlock}>
        <h2 id="facts">{d.facts.title}</h2>
        <dl className={styles.facts}>
          <div>
            <dt>{d.facts.status}</dt>
            <dd>{labels.statuses[project.status]}</dd>
          </div>
          <div>
            <dt>{d.facts.year}</dt>
            <dd>{project.year}</dd>
          </div>
          <div>
            <dt>{d.facts.category}</dt>
            <dd>{labels.categories[project.category]}</dd>
          </div>
          <div>
            <dt>{d.facts.code}</dt>
            <dd>{codeLabel(access, d.code)}</dd>
          </div>
          {project.stack.length > 0 && (
            <div>
              <dt>{d.facts.stack}</dt>
              <dd>
                <TechList names={project.stack} className={styles.stack} />
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby="links" className={styles.asideBlock}>
        <h2 id="links">{d.links.title}</h2>
        {open || code ? (
          <ul className={styles.links}>
            {open && (
              <li>
                <span>{d.links.site}</span>
                <BeamLink href={open} target="_blank" rel="noopener noreferrer" prefetch={false}>
                  {hostOf(open) ?? open}
                  <span className={styles.hidden}> {d.actions.newTab}</span>
                </BeamLink>
              </li>
            )}
            {code && (
              <li>
                <span>{d.links.code}</span>
                <BeamLink href={code} target="_blank" rel="noopener noreferrer" prefetch={false}>
                  {hostOf(code) ?? code}
                  <span className={styles.hidden}> {d.actions.newTab}</span>
                </BeamLink>
              </li>
            )}
          </ul>
        ) : (
          <p>{labels.noLinks}</p>
        )}
        {access.kind === "private" && <p className={styles.note}>{labels.privateNote}</p>}
      </section>

      <section aria-labelledby="talk" className={styles.asideBlock}>
        <h2 id="talk">{d.contact.title}</h2>
        <p>{contact.text}</p>
        <SectionLink locale={locale} section="contact" size="sm" seed={`${project.slug}-talk`}>
          {contact.link}
        </SectionLink>
      </section>
    </aside>
  );
}
