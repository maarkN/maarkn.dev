/**
 * The three apps installed on the phone of the projects (spec `site-home`,
 * "Garagem de projetos"; D10). Their keys are the values of `data-app` on the
 * phone's stage, which Talk+ reads (group 6): keep them as they are.
 *
 * What a visitor reads about each app around the phone is in the dictionaries
 * (`site.n1.projects.apps`); what stays here does not change with the
 * language of the page: the product's name and address, the project it is on
 * the site, the technologies and the language the demo itself speaks.
 */

export const APP_KEYS = ["remote-harness", "dermagenix", "doctorx"] as const;
export type AppKey = (typeof APP_KEYS)[number];

/** What the phone shows: its home screen, an app, or the app in the expanded window. */
export type PhoneStage = "home" | "app" | "expanded";

export type PhoneApp = {
  name: string;
  /** The project's page on the site (`/[lang]/projects/<slug>`), when it is published. */
  slug: string;
  url: string;
  stack: readonly string[];
  /** The language the demo is written in (D10), whatever the page's. */
  lang: "en" | "pt-BR";
  /** Where the app grows from as it opens: its icon on the home screen (x, y of the glass). */
  origin: string;
};

export const PHONE_APPS: Record<AppKey, PhoneApp> = {
  "remote-harness": {
    name: "Remote Harness",
    slug: "remote-harness",
    url: "https://remoteharness.app",
    stack: ["React Native", "Expo", "Node.js", "Go", "tmux"],
    lang: "en",
    origin: "18% 39%",
  },
  dermagenix: {
    name: "Dermagenix",
    slug: "dermatology-ai-platform",
    url: "https://dermagenix.pro",
    stack: ["React Native", "NestJS", "PostgreSQL", "pgvector", "OpenAI Whisper"],
    lang: "pt-BR",
    origin: "50% 39%",
  },
  doctorx: {
    name: "DoctorX",
    slug: "medical-shift-marketplace",
    url: "https://doctorx.tech",
    stack: ["Flutter", "NestJS", "PostGIS", "Prisma", "Redis"],
    lang: "pt-BR",
    origin: "82% 39%",
  },
};

/** The app the notification on the home screen opens: the one with a request waiting. */
export const NOTIFYING_APP: AppKey = "remote-harness";

export const isAppKey = (value: unknown): value is AppKey =>
  typeof value === "string" && (APP_KEYS as readonly string[]).includes(value);

/** "remoteharness.app": how the product's site is named next to its arrow. */
export const siteHost = (url: string) => new URL(url).host;
