/**
 * Which technologies have a logo, and under which names a stack may write
 * them. The logos are the files in `src/components/tech/logos/` (one per key,
 * with its origin and licence in `sources.json` there); `TechName` draws them.
 *
 * A name matches as written, after trimming: no case folding and no guessing
 * by prefix, so "SOLID" (the principles) never finds a library called Solid,
 * and a name nobody listed here shows only its text. A name joins two things
 * with " + " or " / " ("PostgreSQL + pgvector", "HTML / CSS"): the logo is the
 * one of the first part that has one, and the whole name stays written.
 *
 * Each key lists only its own names, and a product sold under its maker's name
 * ("OpenAI Whisper", "Anthropic API", "Google Cloud Pub/Sub"). Practices
 * (DDD, TDD, SOLID) have no logo.
 */
export const TECH_LOGOS = {
  anthropic: ["Anthropic", "Anthropic API"],
  appstore: ["App Store"],
  astro: ["Astro"],
  aws: ["AWS", "Amazon Web Services"],
  clickhouse: ["ClickHouse"],
  dart: ["Dart"],
  directus: ["Directus"],
  docker: ["Docker"],
  elasticsearch: ["Elasticsearch", "Elastic Search"],
  expo: ["Expo"],
  express: ["Express", "Express.js"],
  fastapi: ["FastAPI"],
  firebase: ["Firebase"],
  flutter: ["Flutter"],
  ghost: ["Ghost"],
  "github-actions": ["GitHub Actions"],
  go: ["Go", "Golang"],
  "google-bigquery": ["BigQuery", "Google BigQuery"],
  "google-cloud": ["Google Cloud", "Google Cloud Platform", "GCP", "Google Cloud Pub/Sub"],
  graphql: ["GraphQL"],
  html5: ["HTML", "HTML5"],
  jwt: ["JWT"],
  kafka: ["Kafka", "Apache Kafka"],
  langchain: ["LangChain"],
  linux: ["Linux"],
  mcp: ["MCP", "Model Context Protocol"],
  meilisearch: ["Meilisearch"],
  mongodb: ["MongoDB"],
  nestjs: ["NestJS", "Nest.js"],
  nextjs: ["Next.js", "NextJS"],
  nginx: ["Nginx", "NGINX"],
  nodejs: ["Node.js", "NodeJS"],
  nuxt: ["Nuxt", "Nuxt.js"],
  openai: ["OpenAI", "OpenAI API", "OpenAI Whisper"],
  openapi: ["OpenAPI"],
  playwright: ["Playwright"],
  postgresql: ["PostgreSQL", "Postgres"],
  prometheus: ["Prometheus"],
  puppeteer: ["Puppeteer"],
  python: ["Python"],
  qdrant: ["Qdrant"],
  rabbitmq: ["RabbitMQ"],
  /** React Native's own mark is React's. */
  react: ["React", "React.js", "React Native"],
  redis: ["Redis"],
  redux: ["Redux"],
  sass: ["Sass", "SCSS"],
  "socket-io": ["Socket.IO", "Socket.io"],
  /** Spring Boot is a Spring project, under the Spring mark. */
  spring: ["Spring", "Spring Boot"],
  tailwindcss: ["Tailwind CSS", "Tailwind", "TailwindCSS"],
  traefik: ["Traefik", "Traefik Proxy"],
  typescript: ["TypeScript"],
  vitest: ["Vitest"],
  vue: ["Vue.js", "Vue", "VueJS"],
  websocket: ["WebSocket", "WebSockets"],
} as const satisfies Record<string, readonly string[]>;

export type TechLogo = keyof typeof TECH_LOGOS;

const BY_NAME: ReadonlyMap<string, TechLogo> = new Map(
  (Object.entries(TECH_LOGOS) as [TechLogo, readonly string[]][]).flatMap(([logo, names]) =>
    names.map((name) => [name, logo] as const),
  ),
);

const tidy = (name: string) => name.trim().replace(/\s+/g, " ");

/** The logo of a technology, by the name a stack writes; `null` when it has none. */
export function techLogo(name: string): TechLogo | null {
  const whole = tidy(name);
  const exact = BY_NAME.get(whole);
  if (exact) return exact;
  for (const part of whole.split(/ [+/] /)) {
    const logo = BY_NAME.get(part.trim());
    if (logo) return logo;
  }
  return null;
}
