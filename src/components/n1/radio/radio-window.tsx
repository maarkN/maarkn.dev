"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { n1SectionLink } from "@/components/n1/chrome/links";
import { Button, IconButton } from "@/components/n1/kit/button";
import { Chip } from "@/components/n1/kit/chip";
import { Dialog } from "@/components/n1/kit/dialog";
import { Icon } from "@/components/n1/kit/icon";
import { InlineAnchor, InlineLink } from "@/components/n1/kit/link";
import type { streamChat } from "@/lib/chat-client";
import { fill, TOPIC_TARGETS, TOPICS, type Persona } from "@/lib/n1/radio";
import { site } from "@/lib/site";
import type { TerminalLocale } from "@/lib/terminal/locale";
import {
  begin,
  canAsk,
  clearLimit,
  retry,
  say,
  snapshot,
  stop,
  subscribe,
  switchChannel,
  type AskContext,
  type Conversation,
  type RadioMessage,
} from "./conversation";
import type { RadioLabels } from "./labels";
import { takeQuestion, useRadio } from "./state";
import styles from "./radio.module.css";

export type RadioWindowProps = {
  open: boolean;
  onClose: () => void;
  locale: TerminalLocale;
  labels: RadioLabels;
  /** The chat client; the real one, except in tests. */
  stream?: typeof streamChat;
};

type AnswerProps = { text: string; lead?: string; newTabLabel?: string };

/** The name the CV downloads with, the home's. */
const CV_FILE = "Marco-Filho-CV.pdf";
/** The longest question; the route cuts at 2000. */
const MAX_QUESTION = 400;
/** The longest wait `setTimeout` keeps; a longer one would fire at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;
/** How close to the end the transcript counts as following the conversation. */
const PINNED_PX = 48;

const lastId = (conversation: Conversation | null) => conversation?.messages.at(-1)?.id ?? 0;

/**
 * The Rádio (spec `site-assistant`): a window at the bottom right, by its
 * button, or along the foot of a phone. The channel with the persona and
 * "Trocar canal", the conversation, the eight suggestions, the question and
 * the note that the Rádio can be wrong and needs no name. The answer arrives
 * little by little and can be stopped; the limit says when to come back, a
 * failure offers to try again, both with the address to write to. Each new
 * message is announced once and is the only one that moves.
 *
 * Downloaded the first time the Rádio opens (chrome/radio-trigger.tsx), and
 * the text renderer with the first answer.
 */
export function RadioWindow({ open, onClose, locale, labels, stream }: RadioWindowProps) {
  const conversation = useSyncExternalStore(subscribe, snapshot, () => null);
  const [draft, setDraft] = useState("");
  /** What the live region says now; `n` makes each announcement a new node, so the same words are said again. */
  const [said, setSaid] = useState<{ text: string; n: number } | null>(null);
  const [Answer, setAnswer] = useState<ComponentType<AnswerProps> | null>(null);
  const loadingAnswer = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const pinned = useRef(true);
  /** The last message before this opening: only those after it arrive moving. */
  const [baseline, setBaseline] = useState<number | null>(null);
  if (open && baseline === null) setBaseline(lastId(snapshot()));
  if (!open && baseline !== null) {
    setBaseline(null);
    setSaid(null);
  }
  /** What was announced: each message once, by its id and how it ended. */
  const announced = useRef(new Set<string>());
  /** What waits to be announced, together, and when. */
  const pending = useRef<string[]>([]);
  const sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const context: AskContext = { locale, labels, stream };
  const busy = conversation?.busy ?? false;
  const limited = conversation?.trouble?.kind === "limit";

  // The first opening draws the persona and greets; every opening puts the
  // focus in the field (after the kit's window opened, in its own effect)
  // and the conversation at its end.
  useLayoutEffect(() => {
    if (!open) return;
    begin();
    pinned.current = true;
    input.current?.focus();
  }, [open]);

  // Opened with a question (from the search), or sent one while open: asked
  // at once, never taken for a name. With an answer still on its way, or over
  // the limit, it waits (`state.ts` keeps it) and goes as soon as it can.
  const request = useRadio();
  useEffect(() => {
    if (!open || !canAsk()) return;
    const question = takeQuestion();
    if (question) say(question, context, { asked: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request, busy, limited]);

  // The renderer of the answers comes with the first one; until then, the text as it is.
  const answering = conversation?.messages.some((message) => message.from === "radio" && message.kind === "answer");
  useEffect(() => {
    if (!answering || Answer || loadingAnswer.current) return;
    loadingAnswer.current = true;
    import("./answer-text").then(
      (module) => setAnswer(() => module.AnswerText),
      () => {
        loadingAnswer.current = false;
      },
    );
  }, [answering, Answer]);

  // The newest line stays in view while the visitor follows the conversation,
  // also when the transcript gets shorter (the phone's keyboard, a smaller window).
  useLayoutEffect(() => {
    const scroller = log.current;
    if (open && scroller && pinned.current) scroller.scrollTop = scroller.scrollHeight;
  }, [open, conversation, Answer]);
  useEffect(() => {
    const scroller = log.current;
    if (!open || !scroller || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (pinned.current) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [open]);

  // Each message, once whole, is said once to whoever hears the page.
  useEffect(() => {
    if (!open || !conversation) return;
    const lines: string[] = [];
    for (const message of conversation.messages) {
      if (message.from !== "radio") continue;
      if (message.kind === "answer" && message.state === "streaming") continue;
      const key = `${message.id}:${message.kind === "answer" ? message.state : ""}`;
      if (announced.current.has(key)) continue;
      announced.current.add(key);
      const text = spoken(message, conversation.persona, labels);
      if (text) lines.push(text);
    }
    const { trouble } = conversation;
    if (trouble) {
      const key = `trouble:${lastId(conversation)}:${trouble.kind}`;
      if (!announced.current.has(key)) {
        announced.current.add(key);
        lines.push(labels[trouble.kind].title);
      }
    }
    if (lines.length === 0) return;
    pending.current.push(...lines);
    // A moment after the window is on screen (a live region that appears with
    // its text is not read), and not later: the next answer does not hold it.
    sayTimer.current ??= setTimeout(() => {
      sayTimer.current = null;
      const text = pending.current.join(" ");
      setSaid((before) => ({ text, n: (before?.n ?? 0) + 1 }));
      pending.current = [];
    }, 80);
  }, [open, conversation, labels]);
  useEffect(
    () => () => {
      if (sayTimer.current) clearTimeout(sayTimer.current);
      sayTimer.current = null;
      pending.current = [];
    },
    [open],
  );

  // The limit lasts until the time it gave, and then goes with its notice.
  const retryAt = conversation?.trouble?.kind === "limit" ? conversation.trouble.retryAt : null;
  useEffect(() => {
    if (retryAt === null) return;
    const timer = setTimeout(() => clearLimit(retryAt), Math.min(Math.max(0, retryAt - Date.now()), MAX_TIMER_MS));
    return () => clearTimeout(timer);
  }, [retryAt]);

  // With the phone's keyboard open, the window sits above it, not behind it.
  useEffect(() => {
    const view = window.visualViewport;
    const dialog = input.current?.closest("dialog");
    if (!open || !view || !dialog) return;
    const place = () => {
      // Zoomed in, the visible part is smaller for another reason: the window stays as it is.
      if (Math.abs(view.scale - 1) > 0.01) {
        dialog.style.removeProperty("--radio-below");
        dialog.style.removeProperty("--radio-view");
        return;
      }
      const below = Math.max(0, window.innerHeight - view.height - view.offsetTop);
      dialog.style.setProperty("--radio-below", `${Math.round(below)}px`);
      dialog.style.setProperty("--radio-view", `${Math.round(view.height)}px`);
    };
    place();
    view.addEventListener("resize", place);
    view.addEventListener("scroll", place);
    return () => {
      view.removeEventListener("resize", place);
      view.removeEventListener("scroll", place);
      dialog.style.removeProperty("--radio-below");
      dialog.style.removeProperty("--radio-view");
    };
  }, [open]);

  const send = (text: string, options?: Parameters<typeof say>[2]) => {
    pinned.current = true;
    return say(text, context, options);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Over the limit, or with an answer on its way, the question waits in the field.
    if (send(draft)) setDraft("");
  };

  const choose = (topic: (typeof TOPICS)[number], event: MouseEvent) => {
    if (!canAsk()) return;
    send(labels.topics[topic].question, { topic });
    // By the keyboard (no pointer, `detail` 0), back to the field; a tap keeps the phone's keyboard closed.
    if (event.detail === 0) input.current?.focus();
  };

  const persona = conversation?.persona ?? "tower";
  const voice = labels.personas[persona];

  return (
    <Dialog open={open} onClose={onClose} title={labels.title} closeLabel={labels.close} width={444} className={styles.window}>
      <div className={styles.channel}>
        <Icon name="radio" />
        <b className={styles.persona}>{voice.name}</b>
        <Chip className={styles.switch} onClick={() => switchChannel()} data-persona={persona}>
          {labels.switch}
        </Chip>
      </div>

      <ol
        ref={log}
        className={styles.log}
        aria-label={labels.log}
        tabIndex={0}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          pinned.current = scrollHeight - scrollTop - clientHeight < PINNED_PX;
        }}
      >
        {conversation?.messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            fresh={message.id > (baseline ?? 0)}
            persona={persona}
            labels={labels}
            locale={locale}
            Answer={Answer}
          />
        ))}
        {conversation?.trouble && (
          <li className={styles.trouble} data-trouble={conversation.trouble.kind}>
            <Trouble trouble={conversation.trouble} labels={labels} locale={locale} onRetry={() => retry(context)} />
          </li>
        )}
      </ol>

      <p className={styles.hidden} aria-live="polite" aria-atomic="true">
        {said && <span key={said.n}>{said.text}</span>}
      </p>

      <div role="group" aria-label={labels.topicsLabel} className={styles.topics}>
        {TOPICS.map((topic) => (
          <Chip
            key={topic}
            className={styles.topic}
            aria-disabled={busy || limited || undefined}
            onClick={(event) => choose(topic, event)}
          >
            {labels.topics[topic].label}
          </Chip>
        ))}
      </div>

      <form className={styles.send} onSubmit={submit}>
        <input
          ref={input}
          className={styles.input}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={labels.field}
          placeholder={labels.placeholder}
          autoComplete="off"
          enterKeyHint="send"
          maxLength={MAX_QUESTION}
        />
        {busy ? (
          <IconButton icon="pause" label={labels.stop} className={styles.action} onClick={stop} />
        ) : (
          <IconButton
            type="submit"
            icon="send"
            label={labels.send}
            className={styles.action}
            aria-disabled={limited || undefined}
          />
        )}
      </form>

      <p className={styles.foot}>{labels.foot}</p>
    </Dialog>
  );
}

/** A message of the conversation, as it shows and as a reader goes through it. */
function Message({
  message,
  fresh,
  persona,
  labels,
  locale,
  Answer,
}: {
  message: RadioMessage;
  fresh: boolean;
  persona: Persona;
  labels: RadioLabels;
  locale: TerminalLocale;
  Answer: ComponentType<AnswerProps> | null;
}) {
  const voice = labels.personas[persona];
  const bubble = (from: "radio" | "visitor", children: ReactNode) => (
    <li className={from === "visitor" ? `${styles.bubble} ${styles.visitor}` : styles.bubble} data-from={from} data-fresh={fresh || undefined}>
      <span className={styles.who}>{from === "visitor" ? labels.you : voice.name}</span>
      {children}
    </li>
  );

  if (message.from === "visitor") return bubble("visitor", <p>{message.text}</p>);
  if (message.kind === "greeting" || message.kind === "named") {
    return bubble("radio", <p>{spoken(message, persona, labels)}</p>);
  }
  // A failure with nothing received leaves only its notice.
  if (message.state === "failed" && !message.text) return null;

  const target = message.state === "done" && message.topic ? TOPIC_TARGETS[message.topic] : null;
  return bubble(
    "radio",
    <div className={styles.answer} data-state={message.state}>
      {!message.text ? (
        <p>
          {message.opening}
          {message.state === "streaming" && (
            <>
              <span className={styles.dots} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className={styles.hidden}>{labels.waiting}</span>
            </>
          )}
        </p>
      ) : Answer ? (
        <Answer text={message.text} lead={message.opening} newTabLabel={labels.newTab} />
      ) : (
        <p className={styles.plain}>{`${message.opening} ${message.text}`}</p>
      )}
      {message.state === "stopped" && <p className={styles.note}>{labels.stopped}</p>}
      {target === "cv" ? (
        <InlineAnchor href={site.cvPath} download={CV_FILE} className={styles.link}>
          {labels.cv}
          <Icon name="download" />
        </InlineAnchor>
      ) : target ? (
        <InlineLink {...n1SectionLink(locale, target)} prefetch={false} className={styles.link}>
          {labels.toSection}
          <Icon name="ne" />
        </InlineLink>
      ) : null}
    </div>,
  );
}

/** The limit, with when to come back, or a failure, with a way to try again; the address in both. */
function Trouble({
  trouble,
  labels,
  locale,
  onRetry,
}: {
  trouble: NonNullable<Conversation["trouble"]>;
  labels: RadioLabels;
  locale: TerminalLocale;
  onRetry: () => void;
}) {
  const words = labels[trouble.kind];
  const values: Record<string, string> =
    trouble.kind === "limit"
      ? { time: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(trouble.retryAt) }
      : {};
  const [before, after] = fill(words.body, values).split("{email}");
  return (
    <>
      <strong>{words.title}</strong>
      <p>
        {before}
        <InlineAnchor href={`mailto:${site.email}`}>{site.email}</InlineAnchor>
        {after}
      </p>
      {trouble.kind !== "limit" && (
        <Button compact icon="replay" iconBefore onClick={onRetry} className={styles.retry}>
          {labels.retry}
        </Button>
      )}
    </>
  );
}

/** What a message of the Rádio says, in words only: the greeting by the hour, the name confirmed, an answer. */
function spoken(message: RadioMessage, persona: Persona, labels: RadioLabels): string {
  if (message.from !== "radio") return "";
  const voice = labels.personas[persona];
  if (message.kind === "greeting") return fill(voice.greeting, { greeting: labels.greetings[message.period] });
  if (message.kind === "named") return fill(voice.named, { name: message.name });
  if (message.state === "failed" && !message.text) return "";
  const text = message.text.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return [message.opening, text, message.state === "stopped" ? labels.stopped : ""].filter(Boolean).join(" ");
}
