// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { TechList, TechName } from "./tech-name";

/** What the server sends, as the browser reads it, with no script run. */
function server(node: ReactElement): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(node);
  return host;
}

/** The name assistive technology gets: the text, without what is hidden from it. */
function accessibleText(el: Element): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (node instanceof Element && node.getAttribute("aria-hidden") === "true") return "";
    return [...node.childNodes].map(walk).join("");
  };
  return walk(el).replace(/\s+/g, " ").trim();
}

describe("a technology by name", () => {
  it("comes from the server with its logo before the name, and the name is read once", () => {
    const host = server(<TechName name="TypeScript" />);
    const logo = host.querySelector("svg")!;
    expect(logo.getAttribute("aria-hidden")).toBe("true");
    expect(logo.getAttribute("focusable")).toBe("false");
    expect(logo.querySelector("use")!.getAttribute("href")).toMatch(/tech-logos\.svg#typescript$/);
    expect(host.firstElementChild!.firstChild).toBe(logo);
    expect(accessibleText(host)).toBe("TypeScript");
    expect(host.textContent).toBe("TypeScript");
    expect(host.querySelectorAll("title, desc, [aria-label], [role=img]")).toHaveLength(0);
  });

  it("without a logo, is only the name", () => {
    const host = server(<TechName name="REST APIs" />);
    expect(host.querySelector("svg")).toBeNull();
    expect(host.firstElementChild!.childNodes).toHaveLength(1);
    expect(accessibleText(host)).toBe("REST APIs");
  });

  it("keeps the whole of a joined name beside the logo of its first part", () => {
    const host = server(<TechName name="PostgreSQL + pgvector" />);
    expect(host.querySelector("use")!.getAttribute("href")).toMatch(/#postgresql$/);
    expect(accessibleText(host)).toBe("PostgreSQL + pgvector");
  });

  it("gives no logo to a practice named like a library", () => {
    expect(server(<TechName name="SOLID" />).querySelector("svg")).toBeNull();
  });
});

describe("a list of technologies", () => {
  it("is one item per name, each name read once, with the logo only where there is one", () => {
    const names = ["NestJS", "Asterisk", "MongoDB", "RabbitMQ", "OpenAI Whisper"];
    const host = server(<TechList names={names} className="stack" />);
    const items = [...host.querySelectorAll("ul.stack > li")];
    expect(items.map(accessibleText)).toEqual(names);
    expect(accessibleText(host)).toBe(names.join(""));
    expect(items.map((item) => item.querySelector("use")?.getAttribute("href")?.split("#")[1] ?? null)).toEqual([
      "nestjs",
      null,
      "mongodb",
      "rabbitmq",
      "openai",
    ]);
    expect([...host.querySelectorAll("svg")].every((svg) => svg.getAttribute("aria-hidden") === "true")).toBe(true);
  });
});
