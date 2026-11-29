"use client";

import { Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { submitContact, type ContactState } from "@/app/_actions/contact";
import { HoloButton } from "@/components/holo/button";
import { HoloField } from "@/components/holo/field";
import { BeamLink } from "@/components/holo/link";
import { HoloNotice } from "@/components/holo/notice";
import { cooldownLeft, defaultStorage, rememberSent } from "@/lib/contact-cooldown";
import styles from "./home.module.css";

const FIELDS = ["name", "email", "company", "message"] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;

const EMPTY: Values = { name: "", email: "", company: "", message: "" };

export type ContactFormLabels = {
  form: string;
  name: string;
  email: string;
  company: string;
  message: string;
  send: string;
  sending: string;
  errors: Record<Field, string>;
  sent: { title: string; body: string };
  failed: { title: string; body: string };
  retry: string;
  wait: string;
  dismiss: string;
};

type Status = { kind: "idle" } | { kind: "sending" } | { kind: "sent" } | { kind: "failed" } | { kind: "wait"; seconds: number };

/**
 * The contact form: the same server action, validation and limit as the `mail`
 * command. A field the server refuses says how to fix it and takes the focus,
 * the first one first; a message that does not go out keeps what was written,
 * with a way to try again and the address to write to instead. Without
 * JavaScript the channels beside it are the way.
 */
export function ContactForm({
  labels,
  email,
  send = submitContact,
}: {
  labels: ContactFormLabels;
  email: string;
  /** The transport; the server action, except in tests. */
  send?: (state: ContactState, data: FormData) => Promise<ContactState>;
}) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const form = useRef<HTMLFormElement>(null);
  const trap = useRef<HTMLInputElement>(null);
  const firstError = useRef<Field | null>(null);

  useEffect(() => {
    const field = firstError.current;
    if (!field) return;
    firstError.current = null;
    form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  }, [errors]);

  const change = (field: Field, value: string) => {
    setValues((before) => ({ ...before, [field]: value }));
    if (!errors[field]) return;
    setErrors((before) => {
      const next = { ...before };
      delete next[field];
      return next;
    });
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

    let result: ContactState;
    try {
      result = await send({ status: "idle" }, data);
    } catch {
      result = { status: "error", errors: {}, message: "send_failed" };
    }

    if (result.status === "success") {
      rememberSent(Date.now(), defaultStorage());
      setValues(EMPTY);
      setErrors({});
      setStatus({ kind: "sent" });
      return;
    }
    const refused = result.status === "error" ? FIELDS.filter((field) => result.errors[field]) : [];
    if (refused.length > 0) {
      firstError.current = refused[0]!;
      setErrors(Object.fromEntries(refused.map((field) => [field, labels.errors[field]])));
      setStatus({ kind: "idle" });
      return;
    }
    setStatus({ kind: "failed" });
  };

  const sending = status.kind === "sending";
  const [before, after] = labels.failed.body.split("{email}");

  return (
    <form
      ref={form}
      className={styles.contactForm}
      aria-label={labels.form}
      noValidate
      onSubmit={submit}
      onFocus={(event) => {
        // The browser brings a field it focuses into view only when none of it
        // shows; on a phone with the keyboard open, its start may be behind the
        // menu at the base. `nearest` keeps the margins of site.css.
        if (event.target.matches("input, textarea")) event.target.scrollIntoView({ block: "nearest" });
      }}
    >
      <div className={styles.fieldRow}>
        <HoloField
          label={labels.name}
          name="name"
          autoComplete="name"
          value={values.name}
          error={errors.name}
          onChange={(event) => change("name", event.target.value)}
        />
        <HoloField
          label={labels.email}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          error={errors.email}
          onChange={(event) => change("email", event.target.value)}
        />
      </div>
      <HoloField
        label={labels.company}
        name="company"
        autoComplete="organization"
        value={values.company}
        error={errors.company}
        onChange={(event) => change("company", event.target.value)}
      />
      <HoloField
        multiline
        label={labels.message}
        name="message"
        value={values.message}
        error={errors.message}
        onChange={(event) => change("message", event.target.value)}
      />
      {/* For bots: people never see it, and a filled one is dropped by the server. */}
      <div className={styles.trap} aria-hidden="true">
        <input ref={trap} name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      <div className={styles.formEnd}>
        <HoloButton type="submit" variant="primary" size="lg" aria-disabled={sending || undefined}>
          <Send aria-hidden="true" />
          {sending ? labels.sending : labels.send}
        </HoloButton>
      </div>

      {status.kind === "sent" && (
        <HoloNotice
          tone="ok"
          title={labels.sent.title}
          onDismiss={() => setStatus({ kind: "idle" })}
          dismissLabel={labels.dismiss}
        >
          <p>{labels.sent.body}</p>
        </HoloNotice>
      )}
      {status.kind === "wait" && (
        <HoloNotice tone="warn" title={labels.wait.replace("{seconds}", String(status.seconds))} />
      )}
      {status.kind === "failed" && (
        <HoloNotice tone="bad" title={labels.failed.title}>
          <p>
            {before}
            <BeamLink href={`mailto:${email}`} prefetch={false}>
              {email}
            </BeamLink>
            {after}
          </p>
          <HoloButton size="sm" onClick={() => void submit()}>
            {labels.retry}
          </HoloButton>
        </HoloNotice>
      )}
    </form>
  );
}
