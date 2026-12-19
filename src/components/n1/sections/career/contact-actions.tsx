"use client";

import clsx from "clsx";
import { useRef, useState, type ComponentType } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { loadPart } from "@/components/n1/chrome/load-part";
import { Button, IconButton } from "@/components/n1/kit/button";
import { copyText } from "@/components/n1/kit/notice";
import type { N1Words } from "../types";
import type { MessageWindowProps } from "./message-window";
import styles from "./contact.module.css";

/*
 * What only works with JavaScript in Contact: copying the email and writing a
 * message. Both are in the HTML from the start, invisible until the page
 * answers (so nothing moves), and gone without JavaScript (contact.tsx).
 */

/** Copies the email and says "Copiado"; a browser that refuses shows the email in the notice. */
export function CopyEmail({ email, label, copied, className }: { email: string; label: string; copied: string; className?: string }) {
  const hydrated = useHydrated();
  return (
    <IconButton
      icon="copy"
      label={label}
      className={clsx(styles.copyEmail, className)}
      data-ready={hydrated ? "" : undefined}
      onClick={() => void copyText(email, copied)}
    />
  );
}

/**
 * "Escrever mensagem": opens the window with the form, downloaded the first
 * time (`loadPart`). The window stays mounted after that, and keeps what was
 * written when it is closed and opened again.
 */
export function WriteMessage({
  email,
  labels,
  closeLabel,
  className,
}: {
  email: string;
  labels: N1Words["contact"];
  closeLabel: string;
  className?: string;
}) {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [Window, setWindow] = useState<ComponentType<MessageWindowProps> | null>(null);
  const loading = useRef(false);

  const show = () => {
    setOpen(true);
    if (Window || loading.current) return;
    loading.current = true;
    void loadPart(() => import("./message-window")).then((module) => {
      loading.current = false;
      if (module) setWindow(() => module.MessageWindow);
      else setOpen(false);
    });
  };

  return (
    <>
      <Button
        variant="primary"
        icon="ne"
        className={className}
        aria-haspopup="dialog"
        data-ready={hydrated ? "" : undefined}
        onClick={show}
      >
        {labels.write}
      </Button>
      {Window && <Window open={open} onClose={() => setOpen(false)} email={email} labels={labels} closeLabel={closeLabel} />}
    </>
  );
}
