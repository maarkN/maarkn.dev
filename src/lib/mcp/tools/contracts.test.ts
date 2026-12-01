import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

/**
 * The contract of every MCP tool, as a client lists it, minus the words meant
 * for the agent: name, scopes, annotations, input and output schemas. The
 * titles and descriptions moved to English in agent-02-skills-plugin and the
 * rest did not move; `tool-contracts.json` is the contract from before that
 * change, and a skill of the `maarkn-dev` plugin relies on every name and key
 * in it.
 *
 * A change that means to alter a contract regenerates the file and says so in
 * its proposal (**BREAKING**, per `openspec/config.yaml`):
 *
 *   UPDATE_TOOL_CONTRACTS=1 pnpm vitest run src/lib/mcp/tools/contracts.test.ts
 *
 * The second block checks the words themselves: a title or a description in
 * Portuguese fails, because the skills, the instructions and the descriptions
 * are read by the same agent, in English.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", () => ({ dbConfigured: true, db: {} }));
vi.mock("@/lib/generator", () => ({ generateApplication: vi.fn() }));

const { buildMcpServer } = await import("@/lib/mcp/server");
const { MCP_TOOLS } = await import("@/lib/mcp/tools");

const FIXTURE = fileURLToPath(new URL("../test/tool-contracts.json", import.meta.url));

type Listed = Awaited<ReturnType<Client["listTools"]>>["tools"][number];

async function listTools(): Promise<Listed[]> {
  const server = buildMcpServer({
    auth: { apiKeyId: "key_1", name: "test", keyPrefix: "mk_test_ab12cd34", scopes: [], expiresAt: null } as never,
    ip: "127.0.0.1",
    userAgent: null,
  });
  const client = new Client({ name: "contracts", version: "0" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  try {
    return (await client.listTools()).tools;
  } finally {
    await client.close();
    await server.close();
  }
}

/** Everything a caller depends on, in registry order. Title and description stay out. */
async function contracts() {
  const scopes = new Map(MCP_TOOLS.map((tool) => [tool.name, tool.scopes]));
  return (await listTools()).map((tool) => ({
    name: tool.name,
    scopes: scopes.get(tool.name),
    annotations: tool.annotations ?? null,
    inputSchema: tool.inputSchema,
    outputSchema: tool.outputSchema ?? null,
  }));
}

describe("MCP tool contracts", () => {
  it("are the ones from before the descriptions moved to English", async () => {
    const now = await contracts();
    if (process.env.UPDATE_TOOL_CONTRACTS === "1") {
      writeFileSync(FIXTURE, `${JSON.stringify(now, null, 2)}\n`);
    }
    const before = JSON.parse(readFileSync(FIXTURE, "utf8"));
    expect(now.map((tool) => tool.name)).toEqual(before.map((tool: { name: string }) => tool.name));
    expect(now).toEqual(before);
  });
});

/**
 * Words that only a Portuguese sentence has. Each is matched as a whole word,
 * lower-cased, so an English text that quotes a value (`'(a preencher)'`, a
 * folder such as `04 - Candidaturas`) is checked after the quotes are taken out.
 */
const PORTUGUESE = [
  "nao", "não", "uma", "para", "com", "sem", "que", "pelo", "pela", "dos", "das",
  "esta", "isto", "quando", "nunca", "tudo", "chave", "vaga", "candidatura",
  "entrevista", "rascunho", "projeto", "listar", "ler", "criar", "atualizar",
];

/** The text minus what it quotes: values and examples stay in their own language. */
function prose(text: string): string {
  return text.replace(/'[^']*'/g, " ").replace(/`[^`]*`/g, " ").replace(/"[^"]*"/g, " ");
}

function portugueseWords(text: string): string[] {
  const words = prose(text).toLowerCase().match(/[\p{L}]+/gu) ?? [];
  return [...new Set(words.filter((word) => PORTUGUESE.includes(word)))];
}

describe("MCP tool titles and descriptions", () => {
  it.each(MCP_TOOLS.map((tool) => [tool.name, tool] as const))("%s is in English", (_name, tool) => {
    expect(portugueseWords(tool.title)).toEqual([]);
    expect(portugueseWords(tool.description)).toEqual([]);
  });
});
