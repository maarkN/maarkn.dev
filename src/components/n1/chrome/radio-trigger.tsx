"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Icon } from "@/components/n1/kit/icon";
import { closeAssistant, openAssistant, useAssistant } from "@/components/site/assistant/assistant-state";
import type { AssistantPanelProps } from "@/components/site/assistant/assistant-panel";
import type { SiteLabels } from "@/components/site/labels";
import { useHydrated } from "./hydrated";
import { loadPart } from "./load-part";
import styles from "./chrome.module.css";

/** Still while the page passes (n1.css, `n1-radio`); inline because a CSS module would rename it. */
const STILL = { viewTransitionName: "n1-radio" } as const;

/** `?ask` in the address: the old chat page sends here (`/[lang]/chat`). */
const ASK = "ask";

/**
 * The Rádio button (spec `site-chrome`, "Botão do Rádio"), at the bottom
 * right of every page: the icon and the name; a circle with the icon only
 * once the top is scrolled, and up in the top, beside the mark, on the phone.
 * It pulses twice after the load. It exists only once the page answers.
 *
 * Until group 9 builds the Rádio, it opens the assistant's panel of the site
 * before N1 (src/components/site/assistant), downloaded the first time.
 */
export function RadioTrigger({
  locale,
  label,
  assistant,
}: {
  locale: string;
  label: string;
  assistant: SiteLabels["assistant"];
}) {
  const hydrated = useHydrated();
  const { open } = useAssistant();
  const [Panel, setPanel] = useState<ComponentType<AssistantPanelProps> | null>(null);
  const loading = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || loading.current || Panel) return;
    loading.current = true;
    loadPart(() => import("@/components/site/assistant/assistant-panel")).then((module) => {
      loading.current = false;
      if (module) setPanel(() => module.AssistantPanel);
      else closeAssistant();
    });
  }, [open, Panel]);

  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(ASK)) return;
    url.searchParams.delete(ASK);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    button.current?.focus({ preventScroll: true });
    openAssistant();
  }, [hydrated]);

  if (!hydrated) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`n1-root n1-island ${styles.radio}`}
        style={STILL}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => openAssistant()}
      >
        <Icon name="radio" />
        <span className={styles.radioWords}>{label}</span>
      </button>
      {/* The panel before N1 has the old site's tokens only inside `.site-root`. */}
      {Panel && (
        <div className="site-root site-island">
          <Panel open={open} onClose={closeAssistant} locale={locale} labels={assistant} />
        </div>
      )}
    </>
  );
}
