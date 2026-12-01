import { describe, expect, it } from "vitest";
import {
  MCP_KEY_TEMPLATES,
  MCP_OPT_IN_SCOPES,
  MCP_SCOPES,
  MCP_WRITE_SCOPES,
} from "@/lib/mcp/scopes";

/**
 * The templates of the key screen (agent-02-skills-plugin): reading, every
 * day and publishing. ADR 0005 puts publishing in a key apart, so only the
 * last template carries `portfolio:publish`; the calendar is opt-in, so none
 * carries it.
 */
describe("MCP_KEY_TEMPLATES", () => {
  it("are reading, every day and publishing, in this order", () => {
    expect(MCP_KEY_TEMPLATES.map((template) => template.id)).toEqual(["read", "daily", "publish"]);
  });

  it("put portfolio:publish only in the last one", () => {
    const publishing = MCP_KEY_TEMPLATES.filter((template) =>
      (template.scopes as readonly string[]).includes("portfolio:publish")
    );
    expect(publishing.map((template) => template.id)).toEqual(["publish"]);
    expect(MCP_KEY_TEMPLATES.at(-1)!.id).toBe("publish");
  });

  it("leave the calendar out of every template", () => {
    for (const template of MCP_KEY_TEMPLATES) {
      expect(template.scopes.filter((scope) => MCP_OPT_IN_SCOPES.includes(scope))).toEqual([]);
    }
  });

  it("hold only known scopes, once each", () => {
    for (const template of MCP_KEY_TEMPLATES) {
      expect(template.scopes.every((scope) => (MCP_SCOPES as readonly string[]).includes(scope))).toBe(true);
      expect(new Set(template.scopes).size).toBe(template.scopes.length);
    }
  });

  it("give the reading template no write scope", () => {
    const read = MCP_KEY_TEMPLATES.find((template) => template.id === "read")!;
    expect(read.scopes.filter((scope) => MCP_WRITE_SCOPES.includes(scope))).toEqual([]);
  });

  it("give the publishing template nothing of the funnel", () => {
    const publish = MCP_KEY_TEMPLATES.find((template) => template.id === "publish")!;
    expect([...publish.scopes].sort()).toEqual(["portfolio:publish", "portfolio:write"]);
  });
});
