/** One of the latest experiences, as the home shows it and its window opens it. */
export type ExperienceItem = {
  slug: string;
  href: string;
  company: string;
  role: string;
  period: string;
  current: boolean;
  summary: string;
  figure: { value: string; label: string } | null;
  tech: string[];
  detail: {
    tagline: string;
    context: string;
    responsibilities: string[];
    achievements: string[];
    outcome: string;
  } | null;
};

export type ExperienceLabels = {
  details: string;
  close: string;
  page: string;
  all: string;
  allHref: string;
  context: string;
  responsibilities: string;
  achievements: string;
  outcome: string;
  stack: string;
};
