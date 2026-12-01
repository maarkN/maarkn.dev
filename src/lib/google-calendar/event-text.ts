import { interviewKindLabel } from "@/lib/applications";

/**
 * What the compromisso of an interview says: company, job, stage and the
 * address of the dossier. Pure, so the request can be inspected in a test.
 *
 * The text is Marco's, in his own calendar; nobody else is on the
 * compromisso, and nothing here is sent to anyone.
 */

export const DEFAULT_DURATION_MIN = 60;

export type InterviewEventInput = {
  interviewId: string;
  applicationId: string;
  kind: string;
  round: number | null;
  scheduledAt: Date;
  durationMin: number | null;
  company: string;
  job: string | null;
  appOrigin: string;
};

export function dossierUrl(appOrigin: string, applicationId: string): string {
  return new URL(`/admin/applications/${encodeURIComponent(applicationId)}`, appOrigin).toString();
}

export function stageLabel(kind: string, round: number | null | undefined): string {
  const label = interviewKindLabel(kind);
  return round !== null && round !== undefined ? `${label}, rodada ${round}` : label;
}

export function interviewEventText(input: InterviewEventInput): {
  summary: string;
  description: string;
  start: Date;
  end: Date;
} {
  const stage = stageLabel(input.kind, input.round);
  const minutes = input.durationMin ?? DEFAULT_DURATION_MIN;
  const lines = [
    `Empresa: ${input.company}`,
    input.job ? `Vaga: ${input.job}` : null,
    `Etapa: ${stage}`,
    `Dossiê: ${dossierUrl(input.appOrigin, input.applicationId)}`,
    "",
    "Marcado pelo backoffice de maarkn.dev, sem convidados.",
  ].filter((line): line is string => line !== null);
  return {
    summary: `Entrevista: ${input.company} (${stage})`,
    description: lines.join("\n"),
    start: input.scheduledAt,
    end: new Date(input.scheduledAt.getTime() + minutes * 60_000),
  };
}
