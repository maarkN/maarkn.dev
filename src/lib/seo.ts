import type { Metadata } from "next";
import type { Locale } from "@/i18n/config";

// Single source of truth for SEO metadata, structured data and social cards.
export const SITE_URL = "https://maarkn.dev";
export const SITE_NAME = "maarkn.dev";
export const AUTHOR = "Marco Filho";

const SAME_AS = [
  "https://www.linkedin.com/in/maarkn",
  "https://github.com/maarkn",
];

/**
 * What the site says about itself, in the language of the route. The words come
 * from the dictionaries (`site.meta`); only the Open Graph locale code lives here.
 */
export type SiteMeta = { title: string; description: string; jobTitle: string };

export const ogLocale: Record<Locale, string> = { en: "en_US", "pt-BR": "pt_BR" };

/**
 * The icons of every page, the site's and the backoffice's. Written from the
 * mark by `scripts/favicons.tsx`; `/favicon.ico` is `src/app/favicon.ico`.
 */
export const SITE_ICONS: NonNullable<Metadata["icons"]> = {
  icon: [
    { url: "/favicon/favicon.ico", sizes: "48x48" },
    { url: "/favicon/favicon.svg", type: "image/svg+xml" },
    { url: "/favicon/favicon-16x16.png", type: "image/png", sizes: "16x16" },
    { url: "/favicon/favicon-32x32.png", type: "image/png", sizes: "32x32" },
  ],
  apple: [{ url: "/favicon/apple-touch-icon.png", sizes: "180x180" }],
};

// Recruiter- and ATS-oriented keywords; also help topical relevance.
export const KEYWORDS = [
  "Marco Filho",
  "maarkn",
  "senior fullstack engineer",
  "senior backend engineer",
  "tech lead",
  "AI engineer",
  "LLM engineer",
  "RAG",
  "retrieval augmented generation",
  "LLM agents",
  "vector search",
  "Go",
  "Golang",
  "TypeScript",
  "NestJS",
  "Node.js",
  "Next.js",
  "React",
  "Flutter",
  "backend architecture",
  "software engineer Brazil",
  "remote software engineer",
  "React Native",
  "Kafka",
  "event-driven",
  "proptech",
  "healthtech",
  "fintech",
  "govtech",
];

/**
 * The `hreflang` set of a public route: both locales and `x-default`
 * (English). `path` is the locale-less path, e.g. `/projects/x` or `` for the
 * home. The pages (`routeAlternates`) and the sitemap both read it, so the two
 * never declare different sets.
 */
export function hreflangPaths(path = ""): Record<Locale | "x-default", string> {
  return {
    en: `/en${path}`,
    "pt-BR": `/pt-BR${path}`,
    "x-default": `/en${path}`,
  };
}

/** `alternates` of a public route: canonical + `hreflangPaths`. */
export function routeAlternates(locale: Locale, path = ""): NonNullable<Metadata["alternates"]> {
  return { canonical: `/${locale}${path}`, languages: hreflangPaths(path) };
}

/**
 * The metadata of one public page: its title and description, canonical and
 * `hreflang`, and the same title and description for the previews of social
 * networks, with the page's own address. Without the last two, every page
 * shared the home's `og:title` and `og:url`, inherited from the root layout.
 * The image comes from the `opengraph-image.tsx` next to the page.
 */
export function pageMetadata(
  locale: Locale,
  path: string,
  { title, description, type = "website" }: { title: string; description?: string; type?: "website" | "article" },
): Metadata {
  return {
    title,
    description,
    alternates: routeAlternates(locale, path),
    openGraph: {
      type,
      siteName: SITE_NAME,
      title,
      description,
      url: `/${locale}${path}`,
      locale: ogLocale[locale],
      alternateLocale: Object.entries(ogLocale).flatMap(([l, code]) => (l === locale ? [] : [code])),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

// --- JSON-LD (schema.org) ---

export function personLd(locale: Locale, meta: SiteMeta) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: AUTHOR,
    alternateName: "maarkn",
    url: `${SITE_URL}/${locale}`,
    image: `${SITE_URL}/${locale}/opengraph-image/card`,
    jobTitle: meta.jobTitle,
    description: meta.description,
    email: "mailto:contact@maarkn.dev",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Goiânia",
      addressCountry: "BR",
    },
    sameAs: SAME_AS,
    knowsAbout: [
      "Backend engineering",
      "Applied AI",
      "LLM agents",
      "Retrieval-Augmented Generation",
      "Go",
      "TypeScript",
      "NestJS",
      "Event-driven systems",
      "API design",
      "PostgreSQL",
    ],
    knowsLanguage: ["en", "pt-BR"],
  };
}

export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: ["en", "pt-BR"],
    author: { "@type": "Person", name: AUTHOR, url: SITE_URL },
  };
}
