"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Icon } from "@/components/n1/kit/icon";
import { closeAssistant, openAssistant, useAssistant } from "@/components/site/assistant/assistant-state";
import type { AssistantPanelProps } from "@/components/site/assistant/assistant-panel";
import type { SiteLabels } from "@/components/site/labels";
import { SCROLLED_ATTR } from "@/lib/n1/motion/masthead";
import { useHydrated } from "./hydrated";
import { loadPart } from "./load-part";
import styles from "./chrome.module.css";

/** Still while the page passes (n1.css); inline because a CSS module would rename them. */
const STILL_FULL = { viewTransitionName: "n1-radio" } as const;
const STILL_COMPACT = { viewTransitionName: "n1-radio-compact" } as const;

/** `?ask` in the address: the old chat page sends here (`/[lang]/chat`). */
const ASK = "ask";

const scrolled = () => document.documentElement.hasAttribute(SCROLLED_ATTR);

/**
 * The Rádio button (spec `site-chrome`, "Botão do Rádio"), at the bottom
 * right of every page: the icon and the name; a circle with the icon only
 * once the top is scrolled, and up in the top, beside the mark, on the phone.
 * It pulses twice after the load. It exists only once the page answers.
 *
 * The two forms are two buttons, each with a box that never changes, and
 * `html[data-n1-scrolled]` shows one of them (chrome.module.css): passing
 * from one to the other is opacity and scale, so the page never shifts (spec
 * `site-motion`, "Movimento sem deslocar a página"). The hidden one is out of
 * the focus order and of the reader; when the form changes under the focus,
 * the focus goes along to the one that shows.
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
  const full = useRef<HTMLButtonElement>(null);
  const compact = useRef<HTMLButtonElement>(null);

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
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const [from, to] = scrolled() ? [full.current, compact.current] : [compact.current, full.current];
      if (from && document.activeElement === from) to?.focus({ preventScroll: true });
    });
    observer.observe(root, { attributes: true, attributeFilter: [SCROLLED_ATTR] });
    return () => observer.disconnect();
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(ASK)) return;
    url.searchParams.delete(ASK);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    (scrolled() ? compact : full).current?.focus({ preventScroll: true });
    openAssistant();
  }, [hydrated]);

  if (!hydrated) return null;
  const button = {
    type: "button",
    "aria-label": label,
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    onClick: () => openAssistant(),
  } as const;
  return (
    <>
      <button ref={full} className={`n1-root n1-island ${styles.radio}`} style={STILL_FULL} data-radio="full" {...button}>
        <Icon name="radio" />
        <span className={styles.radioWords}>{label}</span>
      </button>
      <button
        ref={compact}
        className={`n1-root n1-island ${styles.radio} ${styles.compact}`}
        style={STILL_COMPACT}
        data-radio="compact"
        {...button}
      >
        <Icon name="radio" />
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
