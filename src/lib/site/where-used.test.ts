import { describe, expect, it } from "vitest";
import { projects } from "@/lib/projects";
import { timeline } from "@/lib/timeline";
import { toolkit } from "@/lib/toolkit";
import { uses, whereUsed } from "./where-used";

const slugs = (tool: string) => whereUsed(tool, projects, timeline).projects.map((p) => p.slug);
const companies = (tool: string) => whereUsed(tool, projects, timeline).companies.map((c) => c.slug);

describe("where a technology was used", () => {
  it("finds the projects and the companies whose stack lists it", () => {
    expect(slugs("Go")).toEqual(["remote-harness", "go-v2-fiscal-backend", "cloudscraper-go"]);
    expect(companies("Go")).toEqual(["imobitech"]);
  });

  it("knows a tool under the other names a stack gives it", () => {
    expect(companies("Kafka")).toEqual(["imobitech", "sevencred"]);
    expect(companies("Nuxt")).toEqual(["vendorhub-sistemas", "collectgram-jr"]);
    expect(slugs("In-App Purchases")).toEqual(["collectprime-app"]);
    expect(slugs("Vector stores · LLM")).toEqual(
      expect.arrayContaining(["dermatology-ai-platform", "municipalities-chatbot", "jobradar-ai"]),
    );
  });

  it("reads each half of a joined entry", () => {
    expect(uses(["PostgreSQL + pgvector"], "PostgreSQL")).toBe(true);
    expect(slugs("PostgreSQL")).toEqual(
      expect.arrayContaining(["dermatology-ai-platform", "medical-shift-marketplace", "maarkn-dev"]),
    );
  });

  it("matches a name whole, never in part", () => {
    expect(uses(["React Native"], "React")).toBe(false);
    expect(uses(["Google Cloud Pub/Sub"], "Go")).toBe(false);
    expect(uses(["Next.js"], "Node.js")).toBe(false);
    expect(slugs("React")).not.toContain("remote-harness");
  });

  it("counts a company once, by its newest experience", () => {
    expect(companies("React")).toEqual(["roost", "imobitech", "self-employed-freelance", "ecto-digital-senior"]);
  });

  it("finds an open-source contribution by what it was built with", () => {
    expect(companies("GraphQL")).toEqual(["roost"]);
    expect(companies("ClickHouse")).toEqual(["roost"]);
  });

  it("has nothing to list for a practice, which is everyday use", () => {
    for (const tool of toolkit.practices) {
      expect(whereUsed(tool.name, projects, timeline)).toEqual({ projects: [], companies: [] });
    }
  });

  it("is empty, not an error, without projects or experiences", () => {
    expect(whereUsed("Go", [], [])).toEqual({ projects: [], companies: [] });
  });
});
