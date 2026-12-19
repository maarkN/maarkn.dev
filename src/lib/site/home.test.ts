import { describe, expect, it } from "vitest";
import { formatPeriod } from "./home";

describe("the period of an experience", () => {
  it("is written in the language of the page", () => {
    expect(formatPeriod("Apr 2026 — Now", "en", "now")).toBe("Apr 2026 – now");
    expect(formatPeriod("Apr 2026 — Now", "pt-BR", "hoje")).toBe("abr 2026 – hoje");
    expect(formatPeriod("Jan 2024 — Nov 2024", "pt-BR", "hoje")).toBe("jan 2024 – nov 2024");
  });

  it("is shown as it is when it cannot be read", () => {
    expect(formatPeriod("2024", "en", "now")).toBe("2024");
    expect(formatPeriod("Spring 2024 — Now", "en", "now")).toBe("Spring 2024 – now");
  });
});
