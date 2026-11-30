/**
 * Where each technology of the toolkit was used: in which projects and at
 * which companies, from the stacks the projects and the experiences already
 * declare. Nothing is typed twice: a project that enters the portfolio with
 * Go in its stack shows up under Go.
 *
 * The toolkit and the stacks name some things differently ("Kafka" and
 * "Apache Kafka"), and a stack entry may join two ("PostgreSQL + pgvector").
 * A name matches whole, never in part, so React is not React Native and Go is
 * not Google Cloud.
 */

/** Other names under which a stack lists the tool. */
const ALIASES: Readonly<Record<string, readonly string[]>> = {
  Nuxt: ["Nuxt.js"],
  "Vue.js": ["Vue"],
  Kafka: ["Apache Kafka"],
  WebSockets: ["Socket.IO"],
  /** Flutter is written in Dart. */
  Dart: ["Flutter"],
  "In-App Purchases": ["In-App Purchase"],
  "Elastic Search": ["Elasticsearch"],
  "ETL / Web crawling": ["Apache Airflow", "Puppeteer", "Playwright"],
  "Vector stores · LLM": ["Qdrant", "pgvector"],
  GCP: ["Google Cloud Pub/Sub"],
  "CI/CD": ["GitHub Actions"],
};

const normal = (name: string) => name.trim().toLowerCase();

/** "PostgreSQL + pgvector" is PostgreSQL and pgvector. */
const parts = (entry: string) => entry.split(" + ").map(normal).filter(Boolean);

/** The names a stack may use for `tool`. */
export function namesOf(tool: string): string[] {
  return [tool, ...(ALIASES[tool] ?? [])].map(normal);
}

/** Does a stack list `tool`, under its name or another? */
export function uses(stack: readonly string[], tool: string): boolean {
  const names = new Set(namesOf(tool));
  return stack.some((entry) => parts(entry).some((part) => names.has(part)));
}

export type Usage<P, C> = {
  projects: P[];
  companies: C[];
};

/**
 * Projects and companies whose stack lists `tool`, in the order given. Two
 * experiences at the same company count once, by the first (the newest).
 */
export function whereUsed<P extends { stack: readonly string[] }, C extends { company: string; tech: readonly string[] }>(
  tool: string,
  projects: readonly P[],
  experiences: readonly C[],
): Usage<P, C> {
  const seen = new Set<string>();
  const companies: C[] = [];
  for (const experience of experiences) {
    const company = experience.company.split(" · ")[0]!.trim();
    if (seen.has(company) || !uses(experience.tech, tool)) continue;
    seen.add(company);
    companies.push(experience);
  }
  return { projects: projects.filter((project) => uses(project.stack, tool)), companies };
}
