import { describe, expect, it } from "vitest";
import { summaryText } from "./summary";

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
