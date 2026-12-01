import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import type { Dictionary } from "@/i18n/config";
import { summaryFacts, summaryText } from "./summary";

const EN = en as Dictionary;
const PT = ptBR as Dictionary;

describe("the facts of the summary", () => {
  it("say role, seniority, today, what is sought, format, place, languages, stack and AI, in this order", () => {
    expect(summaryFacts(PT, "pt-BR", true).map((fact) => fact.key)).toEqual([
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

  it("come from the dictionaries of the page, with the numbers and the destinations filled in", () => {
    const facts = Object.fromEntries(summaryFacts(PT, "pt-BR", true).map((fact) => [fact.key, fact]));
    expect(facts.role).toEqual({ key: "role", label: "Cargo", value: ptBR.links.role });
    expect(facts.seniority.value).toBe("Sênior e liderança técnica, 6+ anos");
    expect(facts.format.value).toBe("Remoto de qualquer lugar, ou com mudança: Canadá, Irlanda, Alemanha, Espanha e Holanda");
    expect(facts.place.value).toBe(ptBR.site.home.about.facts.baseValue);
    const english = Object.fromEntries(summaryFacts(EN, "en", true).map((fact) => [fact.key, fact.value]));
    expect(english.format).toBe("Remote from anywhere, or relocating to Canada, Ireland, Germany, Spain, and Netherlands");
  });

  it("give the stack as technologies, for their logos, and as the sentence of the language for the text", () => {
    const stack = (dict: Dictionary, locale: string) => summaryFacts(dict, locale, true).find((fact) => fact.key === "stack");
    expect(stack(PT, "pt-BR")).toEqual({
      key: "stack",
      label: "Stack",
      value: "Go, TypeScript, Node.js, NestJS, React, Next.js, Flutter, PostgreSQL, Kafka e Docker",
      items: ptBR.site.summary.values.stack,
    });
    expect(stack(EN, "en")?.value).toBe("Go, TypeScript, Node.js, NestJS, React, Next.js, Flutter, PostgreSQL, Kafka, and Docker");
    expect(en.site.summary.values.stack).toEqual(ptBR.site.summary.values.stack);
    expect(summaryFacts(PT, "pt-BR", true).filter((fact) => fact.items)).toHaveLength(1);
  });

  it("say Marco is not looking, in place of what he looks for, when he is unavailable", () => {
    const seeking = (available: boolean) =>
      summaryFacts(PT, "pt-BR", available).find((fact) => fact.key === "seeking")?.value;
    expect(seeking(true)).toBe(ptBR.site.summary.values.seeking);
    expect(seeking(false)).toBe(ptBR.site.summary.values.unavailable);
  });
});

describe("the summary as text", () => {
  const text = summaryText({
    name: "Marco Filho",
    role: "Tech Lead",
    address: "https://maarkn.dev/pt-BR/summary",
    facts: [
      { key: "role", label: "Cargo", value: "Tech Lead" },
      { key: "place", label: "Local e fuso", value: "Goiânia, Brasil · UTC−3" },
    ],
    blocks: [
      { title: "Cinco entregas", lines: ["Uma", "Duas"] },
      { title: "Casos de sucesso", lines: [] },
      { title: "Contatos", lines: ["Email: contact@maarkn.dev"] },
    ],
  });

  it("is plain text: no markup, one fact per line, each block a list", () => {
    expect(text).toBe(
      [
        "Marco Filho — Tech Lead",
        "https://maarkn.dev/pt-BR/summary",
        "Cargo: Tech Lead\nLocal e fuso: Goiânia, Brasil · UTC−3",
        "Cinco entregas\n- Uma\n- Duas",
        "Contatos\n- Email: contact@maarkn.dev",
      ].join("\n\n") + "\n",
    );
    expect(text).not.toMatch(/<[a-z]/i);
  });

  it("leaves out an empty block, not its neighbours", () => {
    expect(text).not.toContain("Casos de sucesso");
    expect(text).toContain("Contatos");
  });
});
