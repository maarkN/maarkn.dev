import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { projects } from "@/lib/projects";
import { timeline } from "@/lib/timeline";
import { groupOrder, toolkit } from "@/lib/toolkit";
import { buildSprite, checkLogoSvg } from "./logo-svg";
import { TECH_LOGOS, techLogo, type TechLogo } from "./logos";

const DIR = join(process.cwd(), "src", "components", "tech");
const LOGOS = join(DIR, "logos");

/** Every technology the site names today: the toolkit, the stacks of the seed, the experiences and the summary. */
const IN_USE = [
  ...new Set([
    ...groupOrder.flatMap((group) => toolkit[group].map((tool) => tool.name)),
    ...projects.flatMap((project) => project.stack),
    ...timeline.flatMap((entry) => entry.tech),
    ...en.site.n1.pages.summary.values.stack,
    ...ptBR.site.n1.pages.summary.values.stack,
  ]),
].sort();

/**
 * The names in use that show only their text. A name that enters the site
 * lands here or gets a logo: either way, someone decided (design.md of
 * `rebrand-07-tech-icons`).
 */
const WITHOUT_LOGO = [
  "Apache Airflow",
  "Asterisk",
  "BootstrapVue",
  "BullMQ",
  "CI/CD",
  "Code review · Mentoring",
  "DDD",
  "Design Patterns",
  "ETL / Web crawling",
  "HTTP/2",
  "In-App Purchase",
  "In-App Purchases",
  "LangGraph",
  "Microservices",
  "Multitenancy",
  "Noise Protocol",
  "REST APIs",
  "SEO-focused dev",
  "SOLID",
  "Stakeholder communication",
  "TDD",
  "Tesseract.js",
  "Vector stores · LLM",
  "Vuex",
  "WatermelonDB",
  "face-api.js",
  "uTLS",
].sort();

describe("which technologies have a logo", () => {
  it("lists the names in use that have none", () => {
    expect(IN_USE.filter((name) => techLogo(name) === null)).toEqual(WITHOUT_LOGO);
  });

  it("gives the logo of the technology named", () => {
    expect(techLogo("TypeScript")).toBe("typescript");
    expect(techLogo("Kafka")).toBe("kafka");
    expect(techLogo("Apache Kafka")).toBe("kafka");
    expect(techLogo("Nuxt.js")).toBe("nuxt");
    expect(techLogo("  Next.js ")).toBe("nextjs");
  });

  it("keeps the first part's logo for a joined name", () => {
    expect(techLogo("PostgreSQL + pgvector")).toBe("postgresql");
    expect(techLogo("PostgreSQL + PostGIS")).toBe("postgresql");
    expect(techLogo("HTML / CSS")).toBe("html5");
    /* OAuth2 has none: the part that has one. */
    expect(techLogo("OAuth2 / JWT")).toBe("jwt");
    /* Without spaces around it, a slash is part of the name. */
    expect(techLogo("CI/CD")).toBeNull();
    expect(techLogo("Google Cloud Pub/Sub")).toBe("google-cloud");
  });

  it("never gives a library's logo to a practice with a similar name", () => {
    expect(techLogo("SOLID")).toBeNull();
    for (const tool of toolkit.practices) expect(techLogo(tool.name), tool.name).toBeNull();
  });

  it("matches as written: no case folding, no part of a word, no guessing by prefix", () => {
    expect(techLogo("typescript")).toBeNull();
    expect(techLogo("Solid")).toBeNull();
    expect(techLogo("React Router")).toBeNull();
    expect(techLogo("Gopher")).toBeNull();
    expect(techLogo("Google")).toBeNull();
  });

  it("gives each name to one logo only", () => {
    const names = Object.values(TECH_LOGOS).flat();
    expect(names.length).toBe(new Set(names).size);
  });

  it("keeps no logo that no name in use asks for", () => {
    const asked = new Set(IN_USE.map(techLogo));
    expect((Object.keys(TECH_LOGOS) as TechLogo[]).filter((logo) => !asked.has(logo))).toEqual([]);
  });
});

describe("the logo files", () => {
  const files = readdirSync(LOGOS).filter((file) => file.endsWith(".svg")).sort();
  const sources: Record<string, { name: string; from: string; file: string; upstream: string; license: string; retrieved: string }> =
    JSON.parse(readFileSync(join(LOGOS, "sources.json"), "utf8"));

  it("are one per logo, and in shape", () => {
    expect(files).toEqual(Object.keys(TECH_LOGOS).map((logo) => `${logo}.svg`).sort());
    for (const file of files) expect(checkLogoSvg(readFileSync(join(LOGOS, file), "utf8")), file).toEqual([]);
  });

  it("each have a record of where they came from, under a free licence", () => {
    expect(Object.keys(sources).sort()).toEqual(files.map((file) => file.replace(/\.svg$/, "")));
    for (const [slug, source] of Object.entries(sources)) {
      expect(source.file, slug).toBe(`${slug}.svg`);
      expect(source.from, slug).toMatch(/^https:\/\/github\.com\/terravidhal\/logoforge\/blob\/[0-9a-f]{40}\/logos\//);
      expect(source.upstream, slug).toMatch(/^https:\/\/github\.com\/(simple-icons\/simple-icons|gilbarbara\/logos)\/blob\//);
      expect(["CC0-1.0", "public-domain"], slug).toContain(source.license);
      expect(source.retrieved, slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("make the sprite the site serves", () => {
    const sprite = readFileSync(join(DIR, "tech-logos.svg"), "utf8");
    expect(sprite).toBe(buildSprite(files.map((file) => ({ slug: file.replace(/\.svg$/, ""), source: readFileSync(join(LOGOS, file), "utf8") }))));
    for (const logo of Object.keys(TECH_LOGOS)) expect(sprite).toContain(`<symbol id="${logo}" `);
  });
});
