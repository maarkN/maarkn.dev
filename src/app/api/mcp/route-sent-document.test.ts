import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb, type FakeDb } from "@/lib/mcp/test/fake-db";
import { pdfBytes, toBase64 } from "@/lib/mcp/test/pdf";

/**
 * The limit of a sent document at the edge, through everything a key goes
 * through: the body cap of the route handler, the real MCP server and its
 * transport, the SDK's validation of the arguments and the tool. Only the
 * database (in memory), the key check, the audit and the rate limit are
 * stand-ins.
 *
 * A PDF of 3 MiB is 4 MiB of base64 (4.194.304 characters), so the body has to
 * carry that plus the JSON-RPC envelope. One byte more is refused by the tool,
 * which says the limit.
 */

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));

vi.mock("@/lib/db", () => ({
  dbConfigured: true,
  db: new Proxy({}, { get: (_target, model) => mocks.db[model as string] }),
}));
vi.mock("@/lib/generator", () => ({ generateApplication: vi.fn() }));
vi.mock("@/lib/mcp/auth", () => ({
  authenticateRequest: async () => ({
    ok: true,
    auth: {
      apiKeyId: "key_1",
      name: "test",
      keyPrefix: "mk_test_ab12cd34",
      scopes: ["applications:read", "applications:write"],
      expiresAt: null,
    },
  }),
  wwwAuthenticateHeader: () => 'Bearer realm="mcp"',
}));
vi.mock("@/lib/mcp/audit", () => ({
  startAudit: async () => "audit_1",
  finishAudit: async () => {},
  recordDenied: async () => {},
}));
vi.mock("@/lib/mcp/rate-limit", () => ({
  clientIp: () => "198.51.100.7",
  consumeIpBudget: async () => ({ ok: true }),
  consumeKeyBudget: async () => ({ ok: true }),
  consumeToolCallBudget: async () => ({ ok: true }),
}));

const { POST } = await import("./route");

const MIB = 1024 * 1024;

let db: FakeDb;

beforeEach(async () => {
  db = createFakeDb();
  mocks.db = db as unknown as Record<string, unknown>;
  await db.application.create({ data: { folderName: "acme--engineer" } });
});

type Args = Record<string, unknown>;

function attachArgs(bytes: Uint8Array, extra: Args = {}): Args {
  return {
    folderName: "acme--engineer",
    kind: "cv",
    fileName: "curriculo-acme.pdf",
    sentAt: "2026-11-20",
    contentBase64: toBase64(bytes),
    ...extra,
  };
}

/** The `tools/call` a client sends, as the bytes it puts on the wire. */
function envelope(args: Args, encode: (value: unknown) => string = (value) => JSON.stringify(value)): string {
  return encode({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "attach_sent_document", arguments: args },
  });
}

/** JSON with every character outside ASCII written as `\uXXXX`: 6 bytes each, the most JSON spends on one. */
const escapedJson = (value: unknown) =>
  JSON.stringify(value).replace(/[\u0080-￿]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);

async function send(body: string) {
  const response = await POST(
    new Request("https://maarkn.dev/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        authorization: "Bearer x",
      },
      body,
    }),
  );
  const json = (await response.json()) as {
    result?: { isError?: boolean; content: { text: string }[]; structuredContent?: Args };
    error?: { message: string };
  };
  return { status: response.status, json, bytes: new TextEncoder().encode(body).byteLength };
}

describe("POST /api/mcp, attach_sent_document at the limit of 3 MB", () => {
  it("lets in a PDF of exactly 3 MiB, and the tool keeps it", async () => {
    const pdf = pdfBytes(3 * MIB);
    const { status, json, bytes } = await send(envelope(attachArgs(pdf)));

    expect(bytes).toBeGreaterThan(4 * MIB); // the old cap of the body would refuse it
    expect(status).toBe(200);
    expect(json.result?.isError, json.result?.content[0]?.text).toBeFalsy();
    expect(json.result?.structuredContent?.documentoEnviado).toMatchObject({ criado: true, sizeBytes: 3 * MIB });
    expect(db.rows.sentDocument()).toHaveLength(1);
  });

  it("refuses one byte more, saying the limit of 3 MB, and keeps nothing", async () => {
    const { status, json } = await send(envelope(attachArgs(pdfBytes(3 * MIB + 1))));

    // The body still fits: the refusal is the tool's, with the reason.
    expect(status).toBe(200);
    expect(json.result?.isError).toBe(true);
    expect(json.result?.content[0]?.text).toContain("o limite de um documento enviado é 3 MB");
    expect(db.rows.sentDocument()).toHaveLength(0);
  });

  it("lets in 3 MiB with the largest envelope the tool accepts", async () => {
    // 300 characters of name and key (the schema's maximum), all escaped, a
    // date with time and offset, a `data:` prefix and the JSON pretty-printed.
    const longKey = `${"ç".repeat(299)}a`;
    await db.application.create({ data: { folderName: longKey } });
    const args = attachArgs(pdfBytes(3 * MIB), {
      folderName: longKey,
      kind: "cover_letter",
      fileName: `${"ã".repeat(296)}.pdf`,
      sentAt: "2026-11-20T23:59:59.999-03:00",
    });
    args.contentBase64 = `data:application/pdf;base64,${args.contentBase64 as string}`;
    const body = envelope(args, (value) => escapedJson(JSON.parse(JSON.stringify(value, null, 2))));

    const { status, json, bytes } = await send(body);

    expect(bytes - (args.contentBase64 as string).length).toBeGreaterThan(3_000);
    expect(status).toBe(200);
    expect(json.result?.isError, json.result?.content[0]?.text).toBeFalsy();
    expect(db.rows.sentDocument()).toHaveLength(1);
  });

  it("refuses with 413 a body over the cap, saying the limit of the sent document", async () => {
    const { status, json } = await send(envelope(attachArgs(pdfBytes(3 * MIB + 64 * 1024))));

    expect(status).toBe(413);
    expect(json.error?.message).toContain("no maximo 3 MB");
    expect(db.rows.sentDocument()).toHaveLength(0);
  });
});
