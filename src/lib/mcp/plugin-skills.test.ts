import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

/**
 * The agent skills of the `maarkn-dev` plugin (`plugins/maarkn-dev`) only
 * orchestrate tools of this server. In a skill, a snake_case word between
 * backticks is a tool: it must exist in the registry, and the scopes it needs
 * must fit the key the skill runs with (the publishing template for
 * `review-and-publish`, the daily template plus the opt-in calendar for the
 * others). No skill names `revert_sync_run`, the one tool that deletes, and
 * only `review-and-publish`, which the model cannot start, publishes.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ dbConfigured: true, db: {} }));
vi.mock("@/lib/generator", () => ({ generateApplication: vi.fn() }));

const { MCP_TOOLS_BY_NAME } = await import("@/lib/mcp/tools");
const { AUTHENTICATED_ONLY } = await import("@/lib/mcp/tool");
const { MCP_DAILY_PRESET, MCP_OPT_IN_SCOPES, MCP_PUBLISH_PRESET } = await import("@/lib/mcp/scopes");

const PLUGIN = fileURLToPath(new URL("../../../plugins/maarkn-dev/", import.meta.url));
const MARKETPLACE = fileURLToPath(new URL("../../../.claude-plugin/marketplace.json", import.meta.url));

const EXPECTED = [
  "register-application",
  "update-application",
  "list-applications",
  "show-application",
  "log-event",
  "schedule-interview",
  "show-agenda",
  "triage-jobs",
  "register-job",
  "generate-resume",
  "update-project",
  "list-projects",
  "review-and-publish",
];

type Skill = { dir: string; front: Record<string, string>; body: string; text: string };

function parse(dir: string): Skill {
  const text = readFileSync(`${PLUGIN}skills/${dir}/SKILL.md`, "utf8");
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`${dir}/SKILL.md has no frontmatter`);
  const front: Record<string, string> = {};
  for (const line of match[1]!.split("\n")) {
    const at = line.indexOf(": ");
    if (at < 0) continue;
    const raw = line.slice(at + 2).trim();
    front[line.slice(0, at)] = raw.startsWith('"') ? JSON.parse(raw) : raw;
  }
  return { dir, front, body: match[2]!, text };
}

const skills = readdirSync(`${PLUGIN}skills`, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => parse(entry.name));

/** Every snake_case word between backticks: the tools a skill calls. */
function toolsOf(skill: Skill): string[] {
  const names = [...skill.body.matchAll(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g)].map((m) => m[1]!);
  return [...new Set(names)];
}

describe("the skills of the maarkn-dev plugin", () => {
  it("are the thirteen of the proposal", () => {
    expect(skills.map((skill) => skill.dir).sort()).toEqual([...EXPECTED].sort());
  });

  it.each(skills.map((skill) => [skill.dir, skill] as const))(
    "%s has a name, a description and a list of tools",
    (dir, skill) => {
      expect(skill.front.name).toBe(dir);
      expect(skill.front.description?.length).toBeGreaterThan(40);
      expect(skill.body).toContain("## Tools");
      expect(toolsOf(skill).length).toBeGreaterThan(0);
    }
  );

  it.each(skills.map((skill) => [skill.dir, skill] as const))(
    "%s cites only tools that exist",
    (_dir, skill) => {
      const unknown = toolsOf(skill).filter((name) => !MCP_TOOLS_BY_NAME.has(name));
      expect(unknown).toEqual([]);
    }
  );

  it.each(skills.map((skill) => [skill.dir, skill] as const))(
    "%s never cites revert_sync_run",
    (_dir, skill) => {
      expect(skill.text).not.toContain("revert_sync_run");
    }
  );

  it("publish only from review-and-publish, which the model cannot start", () => {
    const publishing = skills.filter((skill) => skill.text.includes("publish_project_draft"));
    expect(publishing.map((skill) => skill.dir)).toEqual(["review-and-publish"]);
    expect(publishing[0]!.front["disable-model-invocation"]).toBe("true");
    const others = skills.filter((skill) => skill.dir !== "review-and-publish");
    expect(others.filter((skill) => skill.front["disable-model-invocation"])).toEqual([]);
  });

  it.each(skills.map((skill) => [skill.dir, skill] as const))(
    "%s fits the key it runs with",
    (dir, skill) => {
      const allowed: readonly string[] =
        dir === "review-and-publish" ? MCP_PUBLISH_PRESET : [...MCP_DAILY_PRESET, ...MCP_OPT_IN_SCOPES];
      const outside = toolsOf(skill).filter((name) => {
        const scopes = MCP_TOOLS_BY_NAME.get(name)!.scopes;
        return scopes !== AUTHENTICATED_ONLY && !scopes.some((scope) => allowed.includes(scope));
      });
      expect(outside).toEqual([]);
    }
  );
});

describe("the plugin and its marketplace", () => {
  const mcp = JSON.parse(readFileSync(`${PLUGIN}.mcp.json`, "utf8"));
  const manifest = JSON.parse(readFileSync(`${PLUGIN}.claude-plugin/plugin.json`, "utf8"));
  const marketplace = JSON.parse(readFileSync(MARKETPLACE, "utf8"));

  it("read the address and the key from the environment", () => {
    expect(Object.keys(mcp.mcpServers)).toEqual(["maarkn"]);
    expect(mcp.mcpServers.maarkn).toEqual({
      type: "http",
      url: "${MAARKN_MCP_URL}",
      headers: { Authorization: "Bearer ${MAARKN_MCP_KEY}" },
    });
  });

  it("list the plugin by its folder", () => {
    expect(manifest.name).toBe("maarkn-dev");
    expect(marketplace.plugins).toEqual([
      expect.objectContaining({ name: "maarkn-dev", source: "./plugins/maarkn-dev" }),
    ]);
  });

  it("hold no key", () => {
    const files = [
      MARKETPLACE,
      `${PLUGIN}.mcp.json`,
      `${PLUGIN}.claude-plugin/plugin.json`,
      `${PLUGIN}README.md`,
      ...readdirSync(`${PLUGIN}scripts`).map((name) => `${PLUGIN}scripts/${name}`),
      ...skills.map((skill) => `${PLUGIN}skills/${skill.dir}/SKILL.md`),
    ];
    for (const file of files) {
      expect(readFileSync(file, "utf8")).not.toMatch(/mk_(?:live|test)_[A-Za-z0-9_-]{8,}/);
    }
  });
});
