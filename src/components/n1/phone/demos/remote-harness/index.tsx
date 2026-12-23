"use client";

import clsx from "clsx";
import type { FormEvent, ReactNode, RefObject } from "react";
import { Icon } from "@/components/n1/kit/icon";
import {
  RH_COMMAND,
  RH_GROUPS,
  RH_LOGIN,
  RH_NOTES,
  RH_SESSIONS,
  RH_SUBAGENTS,
  RH_SUBTASK,
  RH_WAITING,
  rhCount,
  rhFolder,
  rhReduce,
  rhResult,
  rhStart,
  rhStatus,
  rhTerminal,
  rhVisible,
  type RhDecision,
  type RhLine,
  type RhState,
} from "@/lib/n1/phone/remote-harness";
import { Picture, TitleBar, demoStyles as kit, useDemo, useScrollToEnd } from "../kit";
import type { DemoProps } from "../types";
import styles from "./remote-harness.module.css";

/*
 * Remote Harness, in English (D10): the sessions of coding agents on a
 * computer, followed from the phone. One asks for permission to run the
 * login tests; the visitor allows or denies it, and the console says what
 * happened. Fictional, and nothing runs.
 */

const ANSWERS: readonly { decision: RhDecision; label: string }[] = [
  { decision: "deny", label: "Deny" },
  { decision: "always", label: "Always" },
  { decision: "allow", label: "Allow" },
];

function Console({ lines }: { lines: readonly RhLine[] }) {
  return lines.map((line, i) => {
    if (line.kind === "tool") return <b key={i}>{line.text}</b>;
    if (line.kind === "file") return <small key={i}>{line.text}</small>;
    if (line.kind === "code") return <code key={i}>{line.text}</code>;
    return <p key={i}>{line.text}</p>;
  });
}

export default function RemoteHarness({ media, restart }: DemoProps) {
  const [state, dispatch, page] = useDemo(rhReduce, rhStart, "main");
  const consoleEnd = useScrollToEnd(state.screen === "task" ? `${state.decision}:${state.replies.length}` : null);

  const answer = (
    <div className={styles.answers}>
      {ANSWERS.map(({ decision, label }) => (
        <button key={decision} type="button" data-answer={decision} onClick={() => dispatch({ type: "decide", decision })}>
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div ref={page} className={clsx(kit.page, styles.rh)}>
      {state.screen === "main" ? (
        <Sessions state={state} dispatch={dispatch} media={media} answer={answer} />
      ) : state.screen === "settings" ? (
        <>
          <TitleBar title="Settings" back={() => dispatch({ type: "go", screen: "main" })} backLabel="Sessions" />
          <div className={clsx(kit.scroll, styles.settings)}>
            <small>CONNECTION</small>
            <b>● MacBook Pro</b>
            <p>Connected · End-to-end encrypted</p>
            <small>PERMISSIONS</small>
            <b>Ask before running commands</b>
            <p>Only this demo session is affected.</p>
            <button type="button" className={clsx(kit.primary, styles.primary)} onClick={restart}>
              Reset demo
            </button>
          </div>
        </>
      ) : state.screen === "new" ? (
        <>
          <TitleBar title="New session" back={() => dispatch({ type: "go", screen: "main" })} backLabel="Sessions" />
          <div className={styles.settings}>
            <small>WORKING DIRECTORY</small>
            <b>~/code/acme-api</b>
            <small>AGENT</small>
            <b>Claude Code</b>
            <small>PROMPT</small>
            <p>Run the login tests</p>
            <button type="button" className={clsx(kit.primary, styles.primary)} onClick={() => dispatch({ type: "start" })}>
              Start demo session
            </button>
          </div>
        </>
      ) : (
        <Task state={state} dispatch={dispatch} media={media} answer={answer} consoleEnd={consoleEnd} />
      )}
    </div>
  );
}

type Dispatch = (action: Parameters<typeof rhReduce>[1]) => void;

function Sessions({
  state,
  dispatch,
  media,
  answer,
}: {
  state: RhState;
  dispatch: Dispatch;
  media: DemoProps["media"];
  answer: ReactNode;
}) {
  const { waitBox, sessions, nothing } = rhVisible(state);
  const waiting = RH_SESSIONS[RH_WAITING];
  return (
    <>
      <div className={styles.head}>
        <h3>
          <Picture picture={media.rh} className={styles.mini} /> Sessions
        </h3>
        <button type="button" aria-label="Settings" onClick={() => dispatch({ type: "go", screen: "settings" })}>
          <Icon name="settings" />
        </button>
      </div>
      <p className={styles.count}>
        <i />
        {rhCount(state)}
      </p>
      <div className={styles.filters} role="group" aria-label="Groups">
        {RH_GROUPS.map((group) => (
          <button
            key={group}
            type="button"
            aria-pressed={state.group === group}
            onClick={() => dispatch({ type: "group", group })}
          >
            {group}
          </button>
        ))}
      </div>
      <label className={styles.search}>
        <Icon name="search" />
        <input
          type="search"
          name="search"
          aria-label="Search sessions"
          placeholder="Search by name or folder…"
          maxLength={45}
          value={state.query}
          onChange={(event) => dispatch({ type: "search", query: event.target.value })}
        />
      </label>
      <div className={clsx(kit.scroll, styles.list)} data-scroll="">
        {waitBox && (
          <div className={styles.waitBox}>
            <div className={styles.line}>
              <strong>△ WAITING FOR YOU · 1</strong>
              <small>0:13</small>
            </div>
            <button type="button" className={styles.task} onClick={() => dispatch({ type: "open", task: RH_WAITING })}>
              <Picture picture={media.agent} className={styles.agent} />
              {waiting.name}
            </button>
            <div className={styles.command}>Bash · {RH_COMMAND}</div>
            {answer}
          </div>
        )}
        {sessions.map((i) => {
          const session = RH_SESSIONS[i];
          const status = rhStatus(state, i);
          return (
            <button
              key={i}
              type="button"
              className={clsx(styles.session, status === "waiting" && styles.await)}
              onClick={() => dispatch({ type: "open", task: i })}
            >
              <span className={styles.line}>
                <Picture picture={media.agent} className={styles.agent} />
                <strong>{session.name}</strong>
                <small>{session.age}</small>
              </span>
              <span className={styles.folder}>
                {rhFolder(session)} ⑂ {session.branch} ⌄
              </span>
              <span className={styles.line}>
                <span className={styles.state} data-state={status}>
                  ● {status}
                </span>
                <span className={styles.group} data-group={session.group}>
                  {session.group}
                </span>
                {i === 0 && ` · ${RH_SUBAGENTS}`}
                {status === "waiting" && " · 1 permission"}
                <Icon name="chev" />
              </span>
              {i === 0 && <span className={styles.sub}>{RH_SUBTASK}</span>}
            </button>
          );
        })}
        {nothing && <p className={kit.empty}>No sessions found</p>}
      </div>
      <button type="button" className={styles.newTask} aria-label="New session" onClick={() => dispatch({ type: "go", screen: "new" })}>
        <Icon name="plus" />
      </button>
    </>
  );
}

function Task({
  state,
  dispatch,
  media,
  answer,
  consoleEnd,
}: {
  state: RhState;
  dispatch: Dispatch;
  media: DemoProps["media"];
  answer: ReactNode;
  consoleEnd: RefObject<HTMLDivElement | null>;
}) {
  const index = state.task;
  const session = RH_SESSIONS[index];
  const login = index === RH_WAITING;
  const terminal = state.screen === "terminal";
  const result = login ? rhResult(state) : null;

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("message") as HTMLInputElement | null;
    if (!field?.value.trim()) return;
    dispatch({ type: "reply", text: field.value });
    field.value = "";
  };

  return (
    <>
      <div className={styles.detail}>
        <button type="button" aria-label="Sessions" onClick={() => dispatch({ type: "go", screen: "main" })}>
          <Icon name="left" />
        </button>
        <h3>{session.name}</h3>
        <button
          type="button"
          aria-label={terminal ? "Show the chat" : "Show the terminal"}
          onClick={() => dispatch({ type: "terminal", on: !terminal })}
        >
          <Icon name={terminal ? "chat" : "terminal"} />
        </button>
      </div>
      <p className={styles.meta}>
        <Picture picture={media.agent} className={styles.agent} /> {session.group} · {rhFolder(session)}{" "}
        <span className={styles.state} data-state={rhStatus(state, index)}>
          ● {rhStatus(state, index)}
        </span>
      </p>
      <p className={styles.context}>
        Opus 5.5 · high　⑂ {session.branch}　ctx 38%
      </p>
      <div ref={consoleEnd} className={clsx(kit.scroll, styles.console)} data-scroll="" aria-live="polite">
        {terminal ? (
          <pre>{rhTerminal(state)}</pre>
        ) : (
          <>
            <Console lines={login ? RH_LOGIN : (RH_NOTES[index] ?? [])} />
            {result && <code data-result="">{result}</code>}
          </>
        )}
        {!terminal &&
          state.replies
            .filter((reply) => reply.task === index)
            .map((reply, i) => (
              <div key={i} className={styles.reply}>
                <p>› {reply.text}</p>
                <small>Message saved in this demo.</small>
              </div>
            ))}
      </div>
      {login && !state.decision && (
        <div className={clsx(styles.waitBox, styles.ask)}>
          <strong>
            <Icon name="shield" /> Bash({RH_COMMAND})
          </strong>
          <div className={styles.command}>{RH_COMMAND}</div>
          {answer}
        </div>
      )}
      <form className={styles.compose} onSubmit={send}>
        <input name="message" aria-label="Message Claude Code" placeholder="Message Claude Code…" required maxLength={90} autoComplete="off" />
        <button type="submit" aria-label="Send">
          <Icon name="send" />
        </button>
      </form>
    </>
  );
}
