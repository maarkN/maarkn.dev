"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { submitContact, type ContactState } from "@/app/_actions/contact";
import { Button } from "@/components/n1/kit/button";
import { Dialog } from "@/components/n1/kit/dialog";
import { Field } from "@/components/n1/kit/field";
import { cooldownLeft, defaultStorage, rememberSent } from "@/lib/contact-cooldown";
import type { N1Words } from "../types";
import styles from "./message.module.css";

const FIELDS = ["name", "email", "company", "message"] as const;
type FieldName = (typeof FIELDS)[number];
type Values = Record<FieldName, string>;

const EMPTY: Values = { name: "", email: "", company: "", message: "" };

/**
 * The longest each field may be, as `contactSchema` takes it (the email has no
 * limit there: 254 is the longest address mail carries). `required` and these
 * only describe the fields; the form has `noValidate`, so the server's answer
 * still says what is wrong.
 */
const LIMITS = { name: 80, email: 254, company: 120, message: 4000 } as const;

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "sent" } | { kind: "failed" } | { kind: "wait"; seconds: number };

export type MessageWindowProps = {
  open: boolean;
  onClose: () => void;
  email: string;
  labels: N1Words["contact"];
  closeLabel: string;
  /** The transport; the server action, except in tests. */
  send?: (state: ContactState, data: FormData) => Promise<ContactState>;
};

/**
 * The contact form, in a window (spec site-home, "Contato"): the same server
 * action, validation and limit of one message a minute as the CLI's `mail`
 * (`submitContact`, `contact-cooldown`). A field the server refuses says how
 * to fix it and takes the focus, the first one first; a message that does
 * not go out keeps what was written, with a way to try again and the address
 * to write to instead. What was written lives here, outside the window's
 * content, so closing and opening it again keeps it.
 */
export function MessageWindow({ open, onClose, email, labels, closeLabel, send = submitContact }: MessageWindowProps) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const form = useRef<HTMLFormElement>(null);
  const trap = useRef<HTMLInputElement>(null);
  const firstError = useRef<FieldName | null>(null);
  const result = useRef<HTMLDivElement>(null);
  // "Escrever outra" takes away the panel that held the focus: the name gets it.
  const writeAgain = useRef(false);

  useEffect(() => {
    const field = firstError.current;
    if (!field) return;
    firstError.current = null;
    form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  }, [errors]);

  // The result takes the focus, so it is read and the keyboard is where it can act.
  useEffect(() => {
    if (status.kind === "sent" || status.kind === "failed") result.current?.focus();
    if (status.kind === "idle" && writeAgain.current) {
      writeAgain.current = false;
      form.current?.querySelector<HTMLElement>('[name="name"]')?.focus();
    }
  }, [status.kind]);

  const change = (field: FieldName, value: string) => {
    setValues((before) => ({ ...before, [field]: value }));
    if (status.kind === "wait") setStatus({ kind: "idle" });
    if (!errors[field]) return;
    setErrors((before) => ({ ...before, [field]: undefined }));
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (status.kind === "sending") return;
    const left = cooldownLeft(Date.now(), defaultStorage());
    if (left > 0) {
      setStatus({ kind: "wait", seconds: Math.ceil(left / 1000) });
      return;
    }

    setStatus({ kind: "sending" });
    const data = new FormData();
    for (const field of FIELDS) data.set(field, values[field]);
    data.set("website", trap.current?.value ?? "");
    data.set("source", "form");

    let answer: ContactState;
    try {
      answer = await send({ status: "idle" }, data);
    } catch {
      answer = { status: "error", errors: {}, message: "send_failed" };
    }

    if (answer.status === "success") {
      rememberSent(Date.now(), defaultStorage());
      setValues(EMPTY);
      setErrors({});
      setStatus({ kind: "sent" });
      return;
    }
    const refused = answer.status === "error" ? FIELDS.filter((field) => answer.errors[field]) : [];
    if (refused.length > 0) {
      firstError.current = refused[0]!;
      setErrors(Object.fromEntries(refused.map((field) => [field, labels.errors[field]])));
      setStatus({ kind: "idle" });
      return;
    }
    setStatus({ kind: "failed" });
  };

  const close = () => {
    // A sent message leaves an empty form behind it; anything else stays as it was.
    if (status.kind === "sent" || status.kind === "wait") setStatus({ kind: "idle" });
    onClose();
  };

  const sending = status.kind === "sending";
  const [before, after] = labels.failed.body.split("{email}");

  return (
    <Dialog open={open} onClose={close} title={labels.title} closeLabel={closeLabel} className={styles.window}>
      {status.kind === "sent" ? (
        <div ref={result} className={styles.sent} tabIndex={-1} role="status">
          <p className={styles.resultTitle}>{labels.sent.title}</p>
          <p className="fine">{labels.sent.body}</p>
          <Button
            compact
            className={styles.again}
            onClick={() => {
              writeAgain.current = true;
              setStatus({ kind: "idle" });
            }}
          >
            {labels.sent.again}
          </Button>
        </div>
      ) : (
        <form
          ref={form}
          className={styles.form}
          aria-label={labels.form}
          noValidate
          onSubmit={submit}
          onFocus={(event) => {
            // With the phone's keyboard open, the field that takes the focus stays in view.
            if (event.target.matches("input, textarea")) event.target.scrollIntoView({ block: "nearest" });
          }}
        >
          <Field
            label={labels.name}
            name="name"
            autoComplete="name"
            required
            maxLength={LIMITS.name}
            value={values.name}
            error={errors.name}
            onChange={(event) => change("name", event.target.value)}
          />
          <Field
            label={labels.from}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            maxLength={LIMITS.email}
            value={values.email}
            error={errors.email}
            onChange={(event) => change("email", event.target.value)}
          />
          <Field
            label={labels.company}
            name="company"
            autoComplete="organization"
            maxLength={LIMITS.company}
            value={values.company}
            error={errors.company}
            onChange={(event) => change("company", event.target.value)}
          />
          <Field
            multiline
            label={labels.message}
            name="message"
            rows={4}
            required
            maxLength={LIMITS.message}
            value={values.message}
            error={errors.message}
            onChange={(event) => change("message", event.target.value)}
          />
          {/* For bots: people never see it, and a filled one is dropped by the server. */}
          <div className={styles.trap} aria-hidden="true">
            <input ref={trap} name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
          </div>

          <Button type="submit" variant="primary" icon="send" className={styles.send} aria-disabled={sending || undefined}>
            {sending ? labels.sending : labels.send}
          </Button>

          <div aria-live="polite" className={styles.live}>
            {status.kind === "wait" && (
              <p className={styles.wait}>{labels.wait.replace("{seconds}", String(status.seconds))}</p>
            )}
          </div>
          {status.kind === "failed" && (
            <div ref={result} className={styles.failed} tabIndex={-1} role="alert">
              <p className={styles.resultTitle}>{labels.failed.title}</p>
              <p className="fine">
                {before}
                <a href={`mailto:${email}`}>{email}</a>
                {after}
              </p>
              <Button compact onClick={() => void submit()}>
                {labels.retry}
              </Button>
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}
