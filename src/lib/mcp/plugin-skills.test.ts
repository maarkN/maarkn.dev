import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

/**
 * The agent skills of the `maarkn-dev` plugin (`plugins/maarkn-dev`) only
 * orchestrate tools of this server. In a skill, the `## Tools` section lists
 * every tool it calls, one-word names included, and a snake_case word between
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

/** The text of the `## Tools` section, up to the next heading. */
function toolsSection(body: string): string {
  return /^## Tools\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(body)?.[1] ?? "";
}

/** Every name between backticks in the `## Tools` section, one word included (`whoami`). */
function listedTools(skill: Skill): string[] {
  const names = [...toolsSection(skill.body).matchAll(/`([a-z][a-z0-9_]*)`/g)].map((m) => m[1]!);
  return [...new Set(names)];
}

/** Every snake_case word between backticks anywhere in the body. */
function snakeCaseNames(skill: Skill): string[] {
  const names = [...skill.body.matchAll(/`([a-z][a-z0-9]*(?:_[a-z0-9]+)+)`/g)].map((m) => m[1]!);
  return [...new Set(names)];
}

/** The tools a skill calls: what its `## Tools` section lists, and every snake_case name it cites. */
function toolsOf(skill: Skill): string[] {
  return [...new Set([...listedTools(skill), ...snakeCaseNames(skill)])];
}

/** Every name between backticks in the body that is a tool of the registry, one word included. */
function registryToolsCited(skill: Skill): string[] {
  const names = [...skill.body.matchAll(/`([a-z][a-z0-9_]*)`/g)].map((m) => m[1]!);
  return [...new Set(names.filter((name) => MCP_TOOLS_BY_NAME.has(name)))];
}

const CHECK_ENV = `${PLUGIN}scripts/check-env.sh`;

/** Runs `check-env.sh` with only the given variables, as a skill's Bash call would. */
function checkEnv(vars: Record<string, string>): { code: number; out: string } {
  const env: NodeJS.ProcessEnv = { NODE_ENV: "test", PATH: process.env.PATH ?? "/usr/bin:/bin", ...vars };
  try {
    return { code: 0, out: execFileSync("sh", [CHECK_ENV], { env, encoding: "utf8" }) };
  } catch (error) {
    const failed = error as { status: number; stdout: string };
    return { code: failed.status, out: failed.stdout };
  }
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

  it("catch a one-word tool that does not exist, listed under ## Tools", () => {
    const body = "# Skill\n\n## Tools\n\n`whoamii`, `list_projects`.\n\n## Steps\n\n1. `whoamii`, then `list_projects` with `slug`.\n";
    const skill: Skill = { dir: "invented", front: {}, body, text: body };
    expect(toolsOf(skill).filter((name) => !MCP_TOOLS_BY_NAME.has(name))).toEqual(["whoamii"]);
    expect(toolsOf(skills.find((s) => s.dir === "review-and-publish")!)).toContain("whoami");
  });

  it.each(skills.map((skill) => [skill.dir, skill] as const))(
    "%s lists under ## Tools every tool it cites",
    (_dir, skill) => {
      const listed = listedTools(skill);
      const cited = [...new Set([...registryToolsCited(skill), ...snakeCaseNames(skill)])];
      expect(cited.filter((name) => !listed.includes(name))).toEqual([]);
    }
  );

  it.each(skills.map((skill) => [skill.dir, skill] as const))(
    "%s runs check-env.sh when the tools are missing and relays what it reports",
    (_dir, skill) => {
      expect(skill.body).toContain(
        "run `sh ${CLAUDE_PLUGIN_ROOT}/scripts/check-env.sh`, tell Marco what it reports"
      );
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

describe("the connection check", () => {
  const URL_SET = { MAARKN_MCP_URL: "http://127.0.0.1:5210/api/mcp" };
  const KEY = `mk_test_${"x".repeat(43)}`;

  it("names the variable that is missing and sends it to the shell profile", () => {
    const { code, out } = checkEnv(URL_SET);
    expect(code).toBe(1);
    expect(out).toContain("MAARKN_MCP_KEY: missing");
    expect(out).toContain("shell profile");
    expect(out).not.toContain("settings");
  });

  it("with both variables set, says how to see why the server refused the key or the address", () => {
    const { code, out } = checkEnv({ ...URL_SET, MAARKN_MCP_KEY: KEY });
    expect(code).toBe(0);
    expect(out).toContain("MAARKN_MCP_KEY: set (a test key)");
    expect(out).toContain("claude mcp list");
    // What `claude mcp list` prints for an expired or revoked key (the server's
    // message after "HTTP 401") and for an address that does not answer.
    expect(out).toContain("HTTP 401");
    expect(out).toContain("Chave expirada.");
    expect(out).toContain("Chave revogada.");
    expect(out).toContain("/admin/api-keys");
    expect(out).toContain("ECONNREFUSED");
    expect(out).not.toContain(KEY);
  });

  it("quotes the denials the server actually sends", () => {
    const auth = readFileSync(fileURLToPath(new URL("./auth.ts", import.meta.url)), "utf8");
    const script = readFileSync(CHECK_ENV, "utf8");
    const readme = readFileSync(`${PLUGIN}README.md`, "utf8");
    for (const message of ["Chave expirada.", "Chave revogada.", "Credencial invalida."]) {
      expect(auth).toContain(`"${message}"`);
      expect(script).toContain(`"${message}"`);
      expect(readme).toContain(`"${message}"`);
    }
  });

  it("keep the daily key in the shell profile: the env of a settings file wins over the shell", () => {
    const readme = readFileSync(`${PLUGIN}README.md`, "utf8");
    const publish = skills.find((skill) => skill.dir === "review-and-publish")!;
    expect(readme).not.toMatch(/or in the `env` block/);
    expect(readme).toContain("wins over the shell");
    expect(publish.body).toContain("wins over the shell");
  });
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
