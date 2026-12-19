import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/dictionaries/en.json";
import pt from "@/dictionaries/pt-BR.json";
import { SYSTEM_PROMPT } from "@/lib/chat-system-prompt";

/*
 * The contract of `POST /api/chat` with the Rádio's personas (spec
 * `site-assistant`, T8): `persona` is optional, and without it, or with a
 * value it does not know, the answer is the neutral one the CLI version's
 * `ask` gets today. No database, no model, no retrieval: the limiter is the
 * in-memory one, the log and the retrieval are spies.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ dbConfigured: false, db: {} }));
vi.mock("@/lib/rag", () => ({ retrieve: vi.fn(async () => []), formatContext: () => "" }));
vi.mock("@/lib/rate-limit", () => ({
  clientKey: () => "198.51.100.7",
  consume: vi.fn(() => ({ ok: true, remaining: 9, resetAt: Date.now() + 3_600_000 })),
}));
vi.mock("@/lib/chat-log", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chat-log")>()),
  logChatStart: vi.fn(async () => "log-1"),
  logChatFinish: vi.fn(async () => {}),
}));

const { POST } = await import("./route");
const { consume } = await import("@/lib/rate-limit");
const { logChatStart, logChatFinish } = await import("@/lib/chat-log");

const ask = (body: unknown) =>
  POST(new Request("http://127.0.0.1/api/chat", { method: "POST", body: JSON.stringify(body) }));

const question = (content: string, extra: Record<string, unknown> = {}) => ({
  messages: [{ role: "user", content }],
  ...extra,
});

/** The whole answer of an SSE response, its chunks joined; the mock waits 30 ms per word. */
async function answerOf(response: Response): Promise<string> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  for (;;) {
    const next = reader.read();
    await vi.advanceTimersByTimeAsync(40);
    const { value, done } = await next;
    if (done) break;
    raw += decoder.decode(value, { stream: true });
  }
  return raw
    .split("\n\n")
    .filter((event) => event.startsWith("event: chunk"))
    .map((event) => JSON.parse(event.slice(event.indexOf("data: ") + 6)).delta as string)
    .join("");
}

const NEUTRAL_OFFLINE = /offline preview mode/;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.clearAllMocks();
  delete process.env.OPENAI_API_KEY;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("POST /api/chat without a model", () => {
  it("answers in the neutral voice of today without a persona, as the CLI version's ask", async () => {
    const response = await ask(question("hello", { locale: "en" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/text\/event-stream/);
    expect(await answerOf(response)).toMatch(NEUTRAL_OFFLINE);
    expect(await answerOf(await ask(question("what is his stack?")))).toMatch(/^Marco works mostly in Go/);
  });

  it("takes a persona it does not know for no persona, without an error", async () => {
    for (const persona of ["pilot", "TOWER", "", 7, null, { name: "tower" }]) {
      const response = await ask(question("hello", { locale: "en", persona }));
      expect(response.status).toBe(200);
      expect(await answerOf(response)).toMatch(NEUTRAL_OFFLINE);
    }
  });

  it("answers the topic of the question with each persona, in the page's language", async () => {
    // "onde ele mora?" to the tower, in Portuguese: the topic Idiomas.
    const where = await answerOf(await ask(question("onde ele mora?", { locale: "pt-BR", persona: "tower" })));
    expect(where).toBe(pt.site.n1.radio.topics.languages.answer);
    expect(where).toContain(
      "Português nativo, inglês intermediário alto e alemão iniciante. Marco mora em Goiânia, no fuso de Brasília, UTC−3.",
    );
    expect(await answerOf(await ask(question("Where can I get his CV?", { locale: "en", persona: "engineer" })))).toBe(
      en.site.n1.radio.topics.cv.answer,
    );
  });

  it("gives the same facts in both personas", async () => {
    for (const [locale, radio] of [
      ["en", en.site.n1.radio],
      ["pt-BR", pt.site.n1.radio],
    ] as const) {
      for (const topic of Object.values(radio.topics)) {
        const [tower, engineer] = await Promise.all(
          (["tower", "engineer"] as const).map(async (persona) =>
            answerOf(await ask(question(topic.question, { locale, persona }))),
          ),
        );
        expect(tower).toBe(topic.answer);
        expect(engineer).toBe(tower);
      }
    }
  });

  it("lists what the Rádio knows for a question about nothing it knows", async () => {
    expect(await answerOf(await ask(question("Qual é a capital da França?", { locale: "pt-BR", persona: "engineer" })))).toBe(
      "Posso te ajudar com a carreira, os projetos, a stack, os idiomas e o contato do Marco. Selecione um tema abaixo.",
    );
    expect(await answerOf(await ask(question("What's the weather like?", { locale: "en", persona: "tower" })))).toBe(
      "I can help with Marco’s career, projects, stack, languages or contact details. Choose a topic below.",
    );
  });

  it("logs the question for the backoffice the same way, persona or not, and never a name", async () => {
    await answerOf(await ask(question("onde ele mora?", { locale: "pt-BR", persona: "tower", name: "Ana" })));
    await answerOf(await ask(question("onde ele mora?", { locale: "pt-BR" })));
    const [withPersona, without] = vi.mocked(logChatStart).mock.calls.map(([input]) => input);
    expect(withPersona).toEqual(without);
    expect(withPersona).toEqual({
      clientKeyHash: expect.any(String),
      locale: "pt-BR",
      model: "mock",
      question: "onde ele mora?",
      promptTokens: 0,
    });
    expect(JSON.stringify(vi.mocked(logChatStart).mock.calls)).not.toContain("Ana");
    expect(vi.mocked(logChatFinish)).toHaveBeenCalledWith("log-1", expect.objectContaining({ status: "mock" }));
  });

  it("keeps the limit of today: over it, a 429 with when to come back", async () => {
    vi.mocked(consume).mockReturnValueOnce({ ok: false, remaining: 0, resetAt: Date.now() + 60_000 });
    const response = await ask(question("onde ele mora?", { locale: "pt-BR", persona: "tower" }));
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ error: "rate_limited", reason: "per_ip", retryAt: expect.any(Number) });
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("X-RateLimit-Limit")).toBeTruthy();
  });

  it("refuses what it always refused", async () => {
    expect((await ask({ messages: [], persona: "tower" })).status).toBe(400);
    const broken = await POST(new Request("http://127.0.0.1/api/chat", { method: "POST", body: "{" }));
    expect(broken.status).toBe(400);
  });
});

describe("POST /api/chat with a model", () => {
  const upstream = () => {
    const calls: { messages: { role: string; content: string }[] }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        calls.push(JSON.parse(String(init.body)));
        return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', {
          headers: { "Content-Type": "text/event-stream" },
        });
      }),
    );
    return calls;
  };

  beforeEach(() => {
    process.env.OPENAI_API_KEY = "sk-test";
  });

  it("sends the brief alone without a persona, and the brief with the persona's voice with one", async () => {
    const calls = upstream();
    await answerOf(await ask(question("Who is Marco?", { locale: "en" })));
    await answerOf(await ask(question("Who is Marco?", { locale: "en", persona: "pilot" })));
    await answerOf(await ask(question("Quem é o Marco?", { locale: "pt-BR", persona: "tower" })));
    await answerOf(await ask(question("Who is Marco?", { locale: "en", persona: "engineer" })));
    const systems = calls.map((call) => call.messages[0]!);
    expect(systems.every((message) => message.role === "system")).toBe(true);
    const [neutral, unknown, tower, engineer] = systems.map((message) => message.content);
    expect(neutral).toBe(SYSTEM_PROMPT);
    expect(unknown).toBe(SYSTEM_PROMPT);
    // The facts are the brief's, the same for both; the voice comes after it.
    expect(tower!.startsWith(`${SYSTEM_PROMPT}\n\n`)).toBe(true);
    expect(engineer!.startsWith(`${SYSTEM_PROMPT}\n\n`)).toBe(true);
    expect(tower).toMatch(/Goiânia Tower/);
    expect(tower).toMatch(/"Rota confirmada"/);
    expect(tower).toMatch(/Brazilian Portuguese/);
    expect(engineer).toMatch(/race engineer/);
    expect(engineer).toMatch(/"Copy"/);
    // Only the conversation follows: no field of the request becomes a message.
    expect(calls.map((call) => call.messages.slice(1))).toEqual([
      [{ role: "user", content: "Who is Marco?" }],
      [{ role: "user", content: "Who is Marco?" }],
      [{ role: "user", content: "Quem é o Marco?" }],
      [{ role: "user", content: "Who is Marco?" }],
    ]);
  });
});
