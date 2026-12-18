"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import type { OverviewWindowProps } from "@/components/n1/sections/career/overview-window";
import type { TerminalLocale } from "@/lib/terminal/locale";
import { useHydrated } from "./hydrated";
import type { N1Labels } from "./labels";
import { loadPart } from "./load-part";
import styles from "./chrome.module.css";

/*
 * The Resumo: a window over the page, opened from the top, the phone menu
 * and the opening (group 4). Its content is the career's (group 8,
 * src/components/n1/sections/career/overview-window.tsx), downloaded the
 * first time it opens. Without JavaScript the same item is a link to the
 * 1-minute summary page.
 */

let open = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  open = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const openOverview = () => set(true);
export const closeOverview = () => set(false);

export function OverviewHost({ locale, labels }: { locale: TerminalLocale; labels: N1Labels }) {
  const shown = useSyncExternalStore(subscribe, () => open, () => false);
  const [Window, setWindow] = useState<ComponentType<OverviewWindowProps> | null>(null);
  const loading = useRef(false);

  useEffect(() => {
    if (!shown || Window || loading.current) return;
    loading.current = true;
    loadPart(() => import("@/components/n1/sections/career/overview-window")).then((module) => {
      loading.current = false;
      if (module) setWindow(() => module.OverviewWindow);
      else closeOverview();
    });
  }, [shown, Window]);

  return Window ? (
    <Window open={shown} onClose={closeOverview} locale={locale} labels={labels.overview} closeLabel={labels.close} />
  ) : null;
}

/** The track of the prototype's fast lap, which the orange dot runs around. */
export const LAP = "M9 28 29 8Q33 4 40 5L69 10C77 11 76 19 70 20L53 22Q48 22 49 27C50 36 46 40 40 36L29 28Q25 25 21 29L15 35C9 40 2 35 9 28Z";

function Lap() {
  return (
    <svg className={styles.lap} viewBox="0 0 80 42" fill="none" aria-hidden="true" focusable="false">
      <path d={LAP} stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <circle r="5" fill="#ff5b1b" />
    </svg>
  );
}

/**
 * "Resumo" with the fast lap. A button that opens the window once the page
 * answers; before that, and without JavaScript, the link to the summary page.
 */
export function OverviewTrigger({
  label,
  summaryHref,
  className,
  onOpen,
}: {
  label: string;
  summaryHref: string;
  className?: string;
  onOpen?: () => void;
}) {
  const hydrated = useHydrated();
  const classes = [styles.overview, className].filter(Boolean).join(" ");
  if (!hydrated) {
    return (
      <a className={classes} href={summaryHref}>
        <Lap />
        <span>{label}</span>
      </a>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      aria-haspopup="dialog"
      onClick={() => {
        onOpen?.();
        openOverview();
      }}
    >
      <Lap />
      <span>{label}</span>
    </button>
  );
}
