import { streamChat, type ChatError, type ChatTurn } from "@/lib/chat-client";
import {
  drawPersona,
  greetingPeriod,
  matchTopic,
  nameFrom,
  otherPersona,
  type GreetingPeriod,
  type Persona,
  type TopicKey,
} from "@/lib/n1/radio";
import type { RadioLabels } from "./labels";

/*
 * The Rádio's conversation (spec `site-assistant`, T8), in this module's
 * memory and nowhere else: the persona drawn at the first opening, the
 * visitor's name, the messages and the answer on its way. It lasts while the
 * page is open, through closing and opening the window and through the
 * navigations of the site, whose chrome never remounts; a reload starts
 * over. The name never goes to `localStorage`, `sessionStorage`, a cookie or
 * a request: the confirmation that opens an answer, with the name, is
 * written here, and only the questions and the answers go to `/api/chat`.
 */

export type AnswerState = "streaming" | "done" | "stopped" | "failed";

export type RadioMessage =
  | { id: number; from: "radio"; kind: "greeting"; period: GreetingPeriod }
  | { id: number; from: "radio"; kind: "named"; name: string }
  | { id: number; from: "visitor"; text: string }
  | {
      id: number;
      from: "radio";
      kind: "answer";
      /** "Rota confirmada, Ana." — written by the Rádio, never sent. */
      opening: string;
      /** What `/api/chat` said; the only part of an answer the next question carries. */
      text: string;
      state: AnswerState;
      question: string;
      /** The suggestion it answers, which ends it with "Ver seção" or "Baixar currículo". */
      topic: TopicKey | null;
    };

/** What went wrong with the last answer, and what the visitor can do about it. */
export type Trouble = { kind: "limit"; retryAt: number } | { kind: "unavailable" } | { kind: "cut" } | null;

export type Conversation = {
  persona: Persona;
  name: string | null;
  messages: readonly RadioMessage[];
  trouble: Trouble;
  /** An answer is on its way: the suggestions and the sending wait for it. */
  busy: boolean;
};

/** What a question needs from the page. */
export type AskContext = {
  locale: string;
  labels: Pick<RadioLabels, "personas" | "topics">;
  /** The chat client; the real one, except in tests. */
  stream?: typeof streamChat;
};

/** Repaints of an answer while it arrives, at most this often. */
const REPAINT_MS = 32;
/** Messages kept on screen; the request keeps fewer (`MAX_HISTORY` of the route). */
const KEPT = 40;

let conversation: Conversation | null = null;
let serial = 0;
/** Changes with every new conversation: an answer of the one before is dropped. */
let generation = 0;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const snapshot = (): Conversation | null => conversation;

function update(change: (now: Conversation) => Conversation) {
  if (!conversation) return;
  conversation = change(conversation);
  emit();
}

/** The conversation with these messages added, the oldest gone past `KEPT`. */
const keep = (messages: readonly RadioMessage[], ...added: RadioMessage[]): RadioMessage[] =>
  [...messages, ...added].slice(-KEPT);

function greeting(persona: Persona, now: Date): Conversation {
  generation += 1;
  return {
    persona,
    name: null,
    messages: [{ id: ++serial, from: "radio", kind: "greeting", period: greetingPeriod(now.getHours()) }],
    trouble: null,
    busy: false,
  };
}

/**
 * The first opening of the Rádio on this page: one of the two personas,
 * half of the time each, greets by the visitor's clock. Afterwards, nothing.
 */
export function begin(random: () => number = Math.random, now: Date = new Date()): Conversation {
  if (!conversation) {
    conversation = greeting(drawPersona(random), now);
    emit();
  }
  return conversation;
}

/**
 * "Trocar canal": the answer on its way stops, the other persona greets, and
 * the messages and the name are gone.
 */
export function switchChannel(now: Date = new Date()) {
  if (!conversation) return;
  controller?.abort();
  controller = null;
  conversation = greeting(otherPersona(conversation.persona), now);
  emit();
}

/** Stops the answer on its way; what arrived stays. */
export function stop() {
  controller?.abort();
}

/**
 * "Rota confirmada, Ana." — the persona's confirmation, with the name when
 * there is one. A question whose words name no topic is not confirmed as a
 * route: the Rádio says it hears ("Na escuta, Ana."), which also reads well
 * before "Posso te ajudar com…", the prepared answer when it did not understand.
 */
export function openingOf(
  persona: Persona,
  name: string | null,
  labels: AskContext["labels"],
  { recognized = true }: { recognized?: boolean } = {},
): string {
  const { opening, listening } = labels.personas[persona];
  return `${recognized ? opening : listening}${name ? `, ${name}` : ""}.`;
}

/** The words that find each topic, from the labels. */
const termsOf = (labels: AskContext["labels"]) =>
  Object.fromEntries(Object.entries(labels.topics).map(([key, words]) => [key, words.terms])) as Record<
    TopicKey,
    readonly string[]
  >;

/** Whether a question can go now: nothing on its way, and not over the limit. */
export function canAsk(now = Date.now()): boolean {
  if (!conversation || conversation.busy) return false;
  const { trouble } = conversation;
  return trouble?.kind !== "limit" || trouble.retryAt <= now;
}

/**
 * What the visitor says: a suggestion (`topic`), a phrase the search sent
 * (`asked`) or what they typed. Typed in reply to the greeting and only a
 * name, it is confirmed here, without a request; anything else goes to the
 * assistant. False when nothing could go (an answer on its way, the limit),
 * so the window keeps what was typed.
 */
export function say(
  text: string,
  context: AskContext,
  { topic = null, asked = false }: { topic?: TopicKey | null; asked?: boolean } = {},
): boolean {
  const question = text.trim();
  if (!conversation || !question || !canAsk()) return false;
  if (!topic && !asked && awaitsName(conversation)) {
    const name = nameFrom(question, termsOf(context.labels));
    if (name) {
      update((now) => ({
        ...now,
        name,
        trouble: null,
        messages: keep(now.messages, { id: ++serial, from: "visitor", text: question }, { id: ++serial, from: "radio", kind: "named", name }),
      }));
      return true;
    }
  }
  update((now) => ({ ...now, messages: keep(now.messages, { id: ++serial, from: "visitor", text: question }) }));
  void answer(question, topic, context);
  return true;
}

/**
 * Whether the greeting's question is still open: no name yet, and nothing
 * asked since. Once the visitor asked something, a word alone is a question.
 */
const awaitsName = ({ name, messages }: Conversation) =>
  !name && !messages.some((message) => message.from === "radio" && message.kind === "answer");

/** The last question that went unanswered, asked again in place of its failed answer. */
export function retry(context: AskContext) {
  if (!conversation || conversation.busy) return;
  const failed = conversation.messages.at(-1);
  if (failed?.from !== "radio" || failed.kind !== "answer" || failed.state === "done") return;
  update((now) => ({ ...now, trouble: null, messages: now.messages.slice(0, -1) }));
  void answer(failed.question, failed.topic, context);
}

/** The conversation as `/api/chat` sees it: the questions and their whole answers, the name in none. */
function history(messages: readonly RadioMessage[], question: string): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of messages) {
    if (message.from !== "radio" || message.kind !== "answer" || message.state !== "done" || !message.text) continue;
    turns.push({ role: "user", content: message.question }, { role: "assistant", content: message.text });
  }
  turns.push({ role: "user", content: question });
  return turns;
}

async function answer(question: string, topic: TopicKey | null, { locale, labels, stream = streamChat }: AskContext) {
  if (!conversation) return;
  const ours = generation;
  const id = ++serial;
  const { persona, name } = conversation;
  const turns = history(conversation.messages, question);
  const aborter = new AbortController();
  controller = aborter;
  update((now) => ({
    ...now,
    busy: true,
    trouble: null,
    messages: keep(now.messages, {
      id,
      from: "radio",
      kind: "answer",
      opening: openingOf(persona, name, labels, { recognized: !!topic || !!matchTopic(question, termsOf(labels)) }),
      text: "",
      state: "streaming",
      question,
      topic,
    }),
  }));

  const paint = (text: string, state: AnswerState, extra: Partial<Conversation> = {}) => {
    if (generation !== ours) return;
    update((now) => ({
      ...now,
      ...extra,
      messages: now.messages.map((message) =>
        message.id === id && message.from === "radio" && message.kind === "answer" ? { ...message, text, state } : message,
      ),
    }));
  };

  let last = 0;
  const result = await stream({
    messages: turns,
    locale,
    persona,
    signal: aborter.signal,
    onToken: (_, text) => {
      const time = performance.now();
      if (time - last < REPAINT_MS) return;
      last = time;
      paint(text, "streaming");
    },
  });
  if (controller === aborter) controller = null;
  if (generation !== ours) return;

  if (result.status === "done") paint(result.text, "done", { busy: false });
  else if (result.status === "aborted") paint(result.text, "stopped", { busy: false });
  else paint(result.text, "failed", { busy: false, trouble: troubleOf(result.error, result.text) });
}

function troubleOf(error: ChatError, received: string): Trouble {
  if (error.kind === "rate_limited") return { kind: "limit", retryAt: error.rateLimit?.retryAt ?? Date.now() + 3_600_000 };
  if (error.kind === "stream" || received) return { kind: "cut" };
  return { kind: "unavailable" };
}

/** The limit is over: its notice goes, and questions go again. */
export function clearLimit(retryAt: number) {
  update((now) => (now.trouble?.kind === "limit" && now.trouble.retryAt === retryAt ? { ...now, trouble: null } : now));
}

/** For tests: a page that was never opened. */
export function forget() {
  controller?.abort();
  controller = null;
  conversation = null;
  generation += 1;
  emit();
}
