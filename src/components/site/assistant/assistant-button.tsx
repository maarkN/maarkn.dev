"use client";

import { Bot } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { clsx } from "clsx";
import { HoloIconButton } from "@/components/holo/button";
import type { SiteLabels } from "@/components/site/labels";
import { closeAssistant, openAssistant, useAssistant } from "./assistant-state";
import type { AssistantPanelProps } from "./assistant-panel";
import styles from "./assistant.module.css";

/** `?ask` in the address: the old chat page sends here (`/[lang]/chat`). */
const ASK = "ask";

/**
 * The button that opens the assistant, on every page of the site. The panel,
 * the chat client and the text renderer are downloaded the first time it
 * opens; if that fails, the next attempt tries again. An address with `?ask`
 * opens it at once, and loses the `?ask`, so a reload does not open it again.
 */
export function AssistantButton({ locale, labels }: { locale: string; labels: SiteLabels["assistant"] }) {
  const { open } = useAssistant();
  const [Panel, setPanel] = useState<ComponentType<AssistantPanelProps> | null>(null);
  const loading = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || loading.current) return;
    loading.current = true;
    import("./assistant-panel").then(
      (module) => setPanel(() => module.AssistantPanel),
      () => {
        loading.current = false;
        closeAssistant();
      },
    );
  }, [open]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(ASK)) return;
    url.searchParams.delete(ASK);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    // It is where the focus goes back to when the panel closes.
    button.current?.focus({ preventScroll: true });
    openAssistant();
  }, []);

  return (
    <div className={clsx("site-root site-island", styles.launcher)}>
      <HoloIconButton
        ref={button}
        size="lg"
        variant="primary"
        label={labels.open}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => openAssistant()}
      >
        <Bot aria-hidden="true" />
      </HoloIconButton>
      {/* Inside `.site-root`: the window has the site's tokens only there. */}
      {Panel && <Panel open={open} onClose={closeAssistant} locale={locale} labels={labels} />}
    </div>
  );
}
