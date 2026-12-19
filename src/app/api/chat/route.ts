import { getDictionary } from "@/i18n/config";
import { personaOf, personaVoice, preparedAnswer } from "@/lib/chat-personas";
import { systemPromptWith } from "@/lib/chat-system-prompt";
import { clientKey, consume } from "@/lib/rate-limit";
import {
  CHAT_LIMITS,
  checkChatGate,
  estimateTokens,
  hashKey,
  logChatFinish,
  logChatStart,
  type ChatGate,
} from "@/lib/chat-log";
import { dbConfigured } from "@/lib/db";
import { retrieve, formatContext } from "@/lib/rag";

export const runtime = "nodejs";

const ENCODER = new TextEncoder();

type ClientMessage = { role: "user" | "assistant"; content: string };

type IncomingBody = {
  messages?: ClientMessage[];
  locale?: string;
  /**
   * The voice of the site's Rádio (`tower` or `engineer`). Optional: without
   * it, or with a value it does not know, the neutral voice of the CLI
   * version's `ask`. There is no field for the visitor's name: it never
   * leaves the browser.
   */
  persona?: unknown;
};

const MAX_HISTORY = 12;
const MAX_MESSAGE_LEN = 2000;

function sse(event: string, data: unknown): Uint8Array {
  return ENCODER.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: Request) {
  const rawKey = clientKey(request);
  const clientKeyHash = hashKey(rawKey);

  // Durable, DB-counted limiter when Postgres is up; in-memory fallback for
  // local dev / DB-less deploys so the endpoint is never left unprotected.
  const gate: ChatGate = dbConfigured
    ? await checkChatGate(clientKeyHash)
    : memGate(rawKey);
  if (!gate.ok) {
    return Response.json(
      { error: "rate_limited", reason: gate.reason, retryAt: gate.resetAt },
      { status: 429, headers: rateLimitHeaders(gate) }
    );
  }

  let body: IncomingBody;
  try {
    body = (await request.json()) as IncomingBody;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const messages = sanitize(body.messages ?? []);
  if (messages.length === 0) {
    return Response.json({ error: "empty" }, { status: 400 });
  }

  const locale =
    typeof body.locale === "string" ? body.locale.slice(0, 12) : "en";
  const persona = personaOf(body.persona);
  // The Rádio's words (its opening, its prepared answers), in the page's language.
  const radio = persona ? (await getDictionary(locale === "pt-BR" ? "pt-BR" : "en")).site.n1.radio : null;
  const question =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey.includes("replace-me")) {
    // Offline preview: no model call, so no real token spend to account for.
    const logId = await logChatStart({
      clientKeyHash,
      locale,
      model: "mock",
      question,
      promptTokens: 0,
    });
    const startedAt = Date.now();
    return new Response(
      mockStream(radio ? preparedAnswer(question, radio).text : pickMockReply(lastWords(messages)), (answer) =>
        logChatFinish(logId, {
          answer,
          status: "mock",
          answerTokens: 0,
          latencyMs: Date.now() - startedAt,
        })
      ),
      { headers: streamHeaders() }
    );
  }

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  // RAG: pull the most relevant slices of Marco's CV/dossiers for this question.
  const context = formatContext(await retrieve(question, { k: 6, apiKey }));
  const prompt = systemPromptWith(radio && personaVoice(persona, locale, radio));
  const systemContent = context
    ? `${prompt}\n\n# Retrieved context\nThe excerpts below come from Marco's CV and project dossiers. Ground your answer in them and name the relevant project, metric or tech. If the answer is not in this context or the brief above, say you are not sure and point to the contact form — never invent.\n\n${context}`
    : prompt;

  const promptTokens =
    estimateTokens(systemContent) +
    messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);

  const logId = await logChatStart({
    clientKeyHash,
    locale,
    model,
    question,
    promptTokens,
  });
  const startedAt = Date.now();

  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.7,
      messages: [
        { role: "system", content: systemContent },
        ...messages,
      ],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    console.error("[chat] openai upstream failed", upstream.status, detail);
    await logChatFinish(logId, {
      answer: "",
      status: "error",
      answerTokens: 0,
      latencyMs: Date.now() - startedAt,
    });
    return Response.json(
      { error: "upstream_failed", status: upstream.status },
      { status: 502 }
    );
  }

  return new Response(
    toClientStream(upstream.body, (answer, errored) =>
      logChatFinish(logId, {
        answer,
        status: errored ? "error" : "ok",
        answerTokens: estimateTokens(answer),
        latencyMs: Date.now() - startedAt,
      })
    ),
    { headers: streamHeaders() }
  );
}

/**
 * Headers a client needs to explain a 429 without parsing the body:
 * `Retry-After` (seconds), the cap that was hit (`X-RateLimit-Limit`) and
 * its window in seconds (`X-RateLimit-Window`: 3600 for the hourly per-visitor
 * cap, 86400 for the site-wide daily one).
 */
function rateLimitHeaders(gate: Extract<ChatGate, { ok: false }>): Record<string, string> {
  const daily = gate.reason === "daily";
  return {
    "Retry-After": String(Math.max(1, Math.ceil((gate.resetAt - Date.now()) / 1000))),
    "X-RateLimit-Limit": String(daily ? CHAT_LIMITS.dailyMax : CHAT_LIMITS.perIpMax),
    "X-RateLimit-Window": String(
      daily ? 24 * 60 * 60 : Math.round(CHAT_LIMITS.perIpWindowMs / 1000)
    ),
  };
}

/** Map the in-memory fallback limiter into the DB limiter's gate shape. */
function memGate(rawKey: string): ChatGate {
  const r = consume(rawKey);
  return r.ok ? { ok: true } : { ok: false, reason: "per_ip", resetAt: r.resetAt };
}

function streamHeaders() {
  return {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  };
}

function sanitize(messages: ClientMessage[]): ClientMessage[] {
  return messages
    .filter(
      (m): m is ClientMessage =>
        !!m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string"
    )
    .map((m) => ({
      role: m.role,
      content: m.content.trim().slice(0, MAX_MESSAGE_LEN),
    }))
    .filter((m) => m.content.length > 0)
    .slice(-MAX_HISTORY);
}

/** Called once a stream ends, with the full assistant text and whether it errored. */
type OnComplete = (answer: string, errored: boolean) => void | Promise<void>;

/**
 * Translates OpenAI's SSE format (`data: { ... }`) into the simpler
 * { event: 'chunk' | 'done' } shape the client expects, accumulating the full
 * reply so it can be persisted via `onComplete` when the stream finishes.
 */
function toClientStream(
  upstream: ReadableStream<Uint8Array>,
  onComplete: OnComplete
): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let errored = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const raw of lines) {
            const line = raw.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: { delta?: { content?: string } }[];
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                answer += delta;
                controller.enqueue(sse("chunk", { delta }));
              }
            } catch {
              /* ignore malformed line */
            }
          }
        }
      } catch (err) {
        errored = true;
        controller.enqueue(
          sse("error", { message: err instanceof Error ? err.message : "stream_error" })
        );
      } finally {
        controller.enqueue(sse("done", {}));
        controller.close();
        await onComplete(answer, errored);
      }
    },
  });
}

/**
 * The offline preview: `reply` word by word, as a model would stream it. With
 * a persona it is the Rádio's prepared answer (`preparedAnswer`); without one,
 * the neutral replies of `pickMockReply`.
 */
function mockStream(
  reply: string,
  onComplete: OnComplete
): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const tokens = reply.split(/(\s+)/);
      for (const t of tokens) {
        if (!t) continue;
        controller.enqueue(sse("chunk", { delta: t }));
        await new Promise((r) => setTimeout(r, 30));
      }
      controller.enqueue(sse("done", {}));
      controller.close();
      await onComplete(reply, false);
    },
  });
}

/** What the neutral preview answers to: the last message, as it always did. */
function lastWords(messages: ClientMessage[]): string {
  return messages[messages.length - 1]?.content.toLowerCase() ?? "";
}

function pickMockReply(prompt: string): string {
  if (/availab/.test(prompt) || /dispon/.test(prompt)) {
    return "Marco is currently open to new opportunities — both freelance and full-time. The fastest way to start a conversation is the contact form on this site or an email to contact@maarkn.dev.";
  }
  if (/stack|tech|technolog/.test(prompt)) {
    return "Marco works mostly in Go and TypeScript (NestJS, Node.js), with React, Next.js, React Native and Flutter on the client side, PostgreSQL, MongoDB and Redis for data, and Docker, Traefik and AWS for infra. On the AI side: RAG, LangGraph and the OpenAI and Anthropic APIs.";
  }
  if (/miami|real.?estate|imov/.test(prompt)) {
    return "He built a WhatsApp AI assistant for a Miami luxury real-estate broker: a routing model hands each conversation to one of five stage agents that follow the broker's own sales method, over a knowledge base built from his files. The engagement ended before launch.";
  }
  return "I'm running in offline preview mode right now — no OpenAI key set on this deployment. Once a key is configured I'll pull richer answers from the live model. Meanwhile, you can read about Marco's work and reach him via the contact form or contact@maarkn.dev.";
}
