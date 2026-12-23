import { fill } from "@/lib/admin/text";
import { langAttr } from "@/lib/project-resolve";
import type { RepoProject } from "@/lib/project-view";
import { availability, codeAccess, roleSummary } from "@/lib/site/projects";

export type QuestionWords = {
  live: { question: string; at: string; yes: string; internal: string; nda: string; archived: string };
  role: { question: string };
  code: { question: string; at: string; yes: string; unpublished: string };
  stack: { question: string };
};

export type Answer = { question: string; answer: string; lang?: string };

/**
 * The quick questions, answered from the project's own data: is it live (and
 * where), what was the role, is the code open, what is it made with. A
 * project that is not live never reads as available; the role is the head of
 * Marco's text, in the language it is written in.
 */
export function quickAnswers(
  project: RepoProject,
  locale: string,
  { questions: q, privateNote }: { questions: QuestionWords; privateNote: string },
): Answer[] {
  const live = availability(project);
  const code = codeAccess(project);
  const answers: Answer[] = [
    {
      question: q.live.question,
      answer: live.kind === "live" ? (live.host ? fill(q.live.at, { host: live.host }) : q.live.yes) : q.live[live.kind],
    },
  ];
  if (project.role) {
    answers.push({ question: q.role.question, answer: roleSummary(project.role.value), lang: langAttr(project.role, locale) });
  }
  answers.push({
    question: q.code.question,
    answer:
      code.kind === "open"
        ? code.host
          ? fill(q.code.at, { host: code.host })
          : q.code.yes
        : code.kind === "private"
          ? privateNote
          : q.code.unpublished,
  });
  if (project.stack.length > 0) {
    const list = new Intl.ListFormat(locale, { type: "conjunction" }).format(project.stack);
    answers.push({ question: q.stack.question, answer: `${list}.` });
  }
  return answers;
}
