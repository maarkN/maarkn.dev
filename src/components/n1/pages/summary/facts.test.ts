import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { summaryFacts } from "./facts";

const PT = ptBR.site.n1.pages.summary;
const EN = en.site.n1.pages.summary;
const YEARS = ptBR.bigNumbers.items.years.value;

describe("the facts of the summary", () => {
  it("say role, seniority, today, what is sought, format, place, languages, stack and AI, in this order", () => {
    expect(summaryFacts(PT, YEARS, "pt-BR", true).map((fact) => fact.key)).toEqual([
      "role",
      "seniority",
      "now",
      "seeking",
      "format",
      "place",
      "languages",
      "stack",
      "ai",
    ]);
  });

  it("come from the words of the page, with the years filled in", () => {
    const facts = Object.fromEntries(summaryFacts(PT, YEARS, "pt-BR", true).map((fact) => [fact.key, fact]));
    expect(facts.role).toEqual({ key: "role", label: PT.labels.role, value: PT.values.role });
    expect(facts.seniority.value).toBe(PT.values.seniority.replace("{years}", YEARS));
    expect(facts.seniority.value).not.toContain("{");
    expect(facts.place.value).toBe(PT.values.place);
  });

  it("give the stack as technologies, for their logos, and as the sentence of the language for the text", () => {
    const stack = (words: typeof PT, locale: string) =>
      summaryFacts(words, YEARS, locale, true).find((fact) => fact.key === "stack");
    expect(stack(PT, "pt-BR")).toEqual({
      key: "stack",
      label: PT.labels.stack,
      value: "Go, TypeScript, Node.js, NestJS, React, Next.js, Flutter, PostgreSQL, Kafka e Docker",
      items: PT.values.stack,
    });
    expect(stack(EN, "en")?.value).toBe("Go, TypeScript, Node.js, NestJS, React, Next.js, Flutter, PostgreSQL, Kafka, and Docker");
    expect(EN.values.stack).toEqual(PT.values.stack);
    expect(summaryFacts(PT, YEARS, "pt-BR", true).filter((fact) => fact.items)).toHaveLength(1);
  });

  it("say Marco is not looking, in place of what he looks for, when he is unavailable", () => {
    const seeking = (available: boolean) =>
      summaryFacts(PT, YEARS, "pt-BR", available).find((fact) => fact.key === "seeking")?.value;
    expect(seeking(true)).toBe(PT.values.seeking);
    expect(seeking(false)).toBe(PT.values.unavailable);
  });
});
