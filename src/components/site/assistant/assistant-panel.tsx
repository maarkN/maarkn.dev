"use client";

import { RotateCcw, Send, Square } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { HoloButton } from "@/components/holo/button";
import { HoloDialog } from "@/components/holo/dialog";
import { HoloField } from "@/components/holo/field";
import { BeamLink } from "@/components/holo/link";
import { HoloNotice } from "@/components/holo/notice";
import type { SiteLabels } from "@/components/site/labels";
import { streamChat, type ChatError, type ChatTurn } from "@/lib/chat-client";
import { site } from "@/lib/site";
import { AnswerText } from "./answer-text";
import { takeQuestion } from "./assistant-state";
import styles from "./assistant.module.css";

type Labels = SiteLabels["assistant"];

export type AssistantPanelProps = {
  open: boolean;
  onClose: () => void;
  locale: string;
  labels: Labels;
  /** The chat client; the real one, except in tests. */
  stream?: typeof streamChat;
};

type Turn =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; state: "streaming" | "done" | "stopped" | "failed" };

/** What went wrong with the last answer, and what the visitor can do about it. */
type Trouble = { kind: "limit"; retryAt: number } | { kind: "unavailable" } | { kind: "cut" } | null;

/** Repaints of a streaming answer, at most this often. */
const REPAINT_MS = 32;

/** The longest wait `setTimeout` keeps; a longer one would fire at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * The assistant, in a window at the side: suggested questions, the answer as
 * it arrives, a way to stop it, and what to do when it cannot answer (the
 * limit, with when to come back, or a failure, with a way to try again), with
 * the address to write to instead. The conversation lasts while the page is
 * open, closed panel included; `/api/chat` and its limits are the ones of
 * the CLI version's `ask`.
 */
export function AssistantPanel({ open, onClose, locale, labels, stream = streamChat }: AssistantPanelProps) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [trouble, setTrouble] = useState<Trouble>(null);
  const [said, setSaid] = useState("");
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const busy = turns.at(-1)?.role === "assistant" && (turns.at(-1) as { state: string }).state === "streaming";
  const limited = trouble?.kind === "limit";

  const ask = async (question: string, before: Turn[] = turns) => {
    const text = question.trim();
    if (!text || controller.current) return;
    // At the limit nothing is sent, by the button, by Enter or from the
    // search, until the time it gave: the question waits in the field.
    if (limited) {
      setDraft(question);
      return;
    }
    const history: ChatTurn[] = [
      ...before.flatMap((turn): ChatTurn[] =>
        turn.role === "user"
          ? [{ role: "user", content: turn.text }]
          : turn.text && turn.state === "done"
            ? [{ role: "assistant", content: turn.text }]
            : [],
      ),
      { role: "user", content: text },
    ];
    const aborter = new AbortController();
    controller.current = aborter;
    setTrouble(null);
    setSaid("");
    setDraft("");
    setTurns([...before, { role: "user", text }, { role: "assistant", text: "", state: "streaming" }]);

    const paint = (answer: string, state: "streaming" | "done" | "stopped" | "failed") =>
      setTurns((now) => [...now.slice(0, -1), { role: "assistant", text: answer, state }]);
    let last = 0;
    const result = await stream({
      messages: history,
      locale,
      signal: aborter.signal,
      onToken: (_, answer) => {
        const time = performance.now();
        if (time - last < REPAINT_MS) return;
        last = time;
        paint(answer, "streaming");
      },
    });
    controller.current = null;

    if (result.status === "done") {
      paint(result.text, "done");
      setSaid(result.text);
    } else if (result.status === "aborted") {
      paint(result.text, "stopped");
    } else {
      paint(result.text, "failed");
      setTrouble(troubleOf(result.error, result.text));
    }
  };

  // Opened with a question (from the search): it is asked at once, once the
  // window is on screen. `ask` reads the turns of this render; only opening
  // matters here.
  useEffect(() => {
    if (!open) return;
    const question = takeQuestion();
    if (question) queueMicrotask(() => void ask(question));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The newest line is the one in view.
  useLayoutEffect(() => {
    const scroller = scrollerOf(body.current);
    scroller?.scrollTo({ top: scroller.scrollHeight });
  }, [turns, trouble]);

  // The limit lasts until the time it gave, and then goes with its notice.
  useEffect(() => {
    if (trouble?.kind !== "limit") return;
    const wait = Math.min(Math.max(0, trouble.retryAt - Date.now()), MAX_TIMER_MS);
    const timer = setTimeout(() => setTrouble((now) => (now === trouble ? null : now)), wait);
    return () => clearTimeout(timer);
  }, [trouble]);

  // Stopped when the page goes away, so nothing is left writing to it.
  useEffect(() => () => controller.current?.abort(), []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(draft);
  };

  const retry = () => {
    const at = turns.findLastIndex((turn) => turn.role === "user");
    if (at === -1) return;
    void ask(turns[at]!.text, turns.slice(0, at));
  };

  const reset = () => {
    controller.current?.abort();
    setTurns([]);
    setTrouble(null);
    setSaid("");
    input.current?.focus();
  };

  const mail = (
    <BeamLink href={`mailto:${site.email}`} prefetch={false}>
      {site.email}
    </BeamLink>
  );
  const withMail = (text: string, values: Record<string, string> = {}) => {
    const filled = Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, value), text);
    const [before, after] = filled.split("{email}");
    return (
      <p>
        {before}
        {mail}
        {after}
      </p>
    );
  };

  return (
    <HoloDialog open={open} onClose={onClose} title={labels.title} closeLabel={labels.close} width={460} className={styles.panel}>
      <div ref={body} className={styles.body}>
        <p className={styles.intro}>{labels.intro}</p>

        {turns.length > 0 && (
          <ol className={styles.log}>
            {turns.map((turn, i) => (
              <li key={i} data-role={turn.role}>
                <span className={styles.who}>{turn.role === "user" ? labels.you : labels.answer}</span>
                {turn.role === "user" ? (
                  <p>{turn.text}</p>
                ) : turn.text ? (
                  <div className={styles.answer}>
                    <AnswerText text={turn.text} />
                    {turn.state === "stopped" && <p className={styles.note}>{labels.stopped}</p>}
                  </div>
                ) : turn.state === "streaming" ? (
                  <p className={styles.note}>{labels.thinking}</p>
                ) : turn.state === "stopped" ? (
                  <p className={styles.note}>{labels.stopped}</p>
                ) : null}
              </li>
            ))}
          </ol>
        )}

        {/* The answer, once whole, for whoever hears the page instead of seeing it. */}
        <p className={styles.visuallyHidden} role="status">
          {said}
        </p>

        {trouble?.kind === "limit" && (
          <HoloNotice tone="warn" title={labels.limit.title}>
            {withMail(labels.limit.body, {
              time: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(trouble.retryAt),
            })}
          </HoloNotice>
        )}
        {(trouble?.kind === "unavailable" || trouble?.kind === "cut") && (
          <HoloNotice tone="bad" title={labels[trouble.kind].title}>
            {withMail(labels[trouble.kind].body)}
            <HoloButton size="sm" onClick={retry}>
              <RotateCcw aria-hidden="true" />
              {labels.retry}
            </HoloButton>
          </HoloNotice>
        )}

        {turns.length === 0 && (
          <ul className={styles.suggestions} aria-label={labels.suggestionsLabel}>
            {labels.suggestions.map((question) => (
              <li key={question}>
                <HoloButton size="sm" onClick={() => void ask(question)}>
                  {question}
                </HoloButton>
              </li>
            ))}
          </ul>
        )}

        <form className={styles.form} onSubmit={submit}>
          <HoloField
            ref={input}
            multiline
            rows={2}
            label={labels.label}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void ask(draft);
              }
            }}
            enterKeyHint="send"
          />
          <div className={styles.actions}>
            {busy ? (
              <HoloButton size="md" onClick={() => controller.current?.abort()}>
                <Square aria-hidden="true" />
                {labels.stop}
              </HoloButton>
            ) : (
              <HoloButton type="submit" size="md" variant="primary" aria-disabled={!draft.trim() || limited || undefined}>
                <Send aria-hidden="true" />
                {labels.send}
              </HoloButton>
            )}
            {turns.length > 0 && !busy && (
              <HoloButton size="md" onClick={reset}>
                {labels.reset}
              </HoloButton>
            )}
          </div>
        </form>
      </div>
    </HoloDialog>
  );
}

/** What scrolls the panel: the window's body. */
function scrollerOf(element: HTMLElement | null): HTMLElement | null {
  for (let parent = element?.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") return parent;
  }
  return null;
}

function troubleOf(error: ChatError, received: string): Trouble {
  if (error.kind === "rate_limited") return { kind: "limit", retryAt: error.rateLimit?.retryAt ?? Date.now() + 3_600_000 };
  if (error.kind === "stream" || received) return { kind: "cut" };
  return { kind: "unavailable" };
}
