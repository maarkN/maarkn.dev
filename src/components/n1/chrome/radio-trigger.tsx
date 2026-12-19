"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Icon } from "@/components/n1/kit/icon";
import type { RadioLabels } from "@/components/n1/radio/labels";
import type { RadioWindowProps } from "@/components/n1/radio/radio-window";
import { closeRadio, openRadio, useRadio } from "@/components/n1/radio/state";
import { SCROLLED_ATTR } from "@/lib/n1/motion/masthead";
import type { TerminalLocale } from "@/lib/terminal/locale";
import { useHydrated } from "./hydrated";
import { loadPart } from "./load-part";
import styles from "./chrome.module.css";

/** Still while the page passes (n1.css); inline because a CSS module would rename them. */
const STILL_FULL = { viewTransitionName: "n1-radio" } as const;
const STILL_COMPACT = { viewTransitionName: "n1-radio-compact" } as const;

/** `?ask` in the address: the old chat page sends here (`/[lang]/chat`). */
const ASK = "ask";

/**
 * The compact form shows once the top is scrolled, and always on an inner
 * page on a phone, where the full one would lie on the page's text
 * (chrome.module.css, the same rule).
 */
const compactShown = () =>
  document.documentElement.hasAttribute(SCROLLED_ATTR) ||
  (window.matchMedia("(max-width: 760px)").matches && !document.querySelector("#content[data-home]"));

/**
 * The Rádio button (spec `site-chrome`, "Botão do Rádio"), at the bottom
 * right of every page: the icon and the name; a circle with the icon only
 * once the top is scrolled, and up in the top, beside the mark, on the phone
 * (from the first screen on an inner page, whose text reaches the corner).
 * It comes right after the top in the document, so on the phone, where it is
 * drawn in the top, the focus reaches it with the top's controls.
 * It pulses twice after the load. It exists only once the page answers.
 *
 * The two forms are two buttons, each with a box that never changes, and
 * `html[data-n1-scrolled]` shows one of them (chrome.module.css): passing
 * from one to the other is opacity and scale, so the page never shifts (spec
 * `site-motion`, "Movimento sem deslocar a página"). The hidden one is out of
 * the focus order and of the reader; when the form changes under the focus,
 * the focus goes along to the one that shows.
 *
 * It opens the Rádio (src/components/n1/radio), whose window is downloaded
 * the first time (`loadPart`): if it does not arrive, the notice says so and
 * the next click tries again.
 */
export function RadioTrigger({
  locale,
  label,
  radio,
}: {
  locale: TerminalLocale;
  label: string;
  radio: RadioLabels;
}) {
  const hydrated = useHydrated();
  const { open } = useRadio();
  const [Panel, setPanel] = useState<ComponentType<RadioWindowProps> | null>(null);
  const loading = useRef(false);
  const full = useRef<HTMLButtonElement>(null);
  const compact = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || loading.current || Panel) return;
    loading.current = true;
    loadPart(() => import("@/components/n1/radio/radio-window")).then((module) => {
      loading.current = false;
      if (module) setPanel(() => module.RadioWindow);
      else closeRadio();
    });
  }, [open, Panel]);

  useEffect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const [from, to] = compactShown() ? [full.current, compact.current] : [compact.current, full.current];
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
    (compactShown() ? compact : full).current?.focus({ preventScroll: true });
    openRadio();
  }, [hydrated]);

  if (!hydrated) return null;
  const button = {
    type: "button",
    "aria-label": label,
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    onClick: () => openRadio(),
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
      {/* Inside `.n1-root`: the window has N1's tokens only there. */}
      {Panel && (
        <div className="n1-root n1-island">
          <Panel open={open} onClose={closeRadio} locale={locale} labels={radio} />
        </div>
      )}
    </>
  );
}
