"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import type { OverviewWindowProps } from "@/components/n1/sections/career/overview-window";
import { LAP, LAP_BOX } from "@/lib/n1/motion/lap";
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

/**
 * The prototype's fast lap: the track, and the orange dot that runs it. The
 * dot is a layer over the drawing, moved by `transform` (src/lib/n1/motion/lap.ts),
 * so it runs on the compositor and costs the page nothing while it waits.
 */
function Lap() {
  return (
    <span className={styles.lap} aria-hidden="true">
      <svg viewBox={`0 0 ${LAP_BOX.width} ${LAP_BOX.height}`} fill="none" focusable="false">
        <path d={LAP} stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <i className={styles.lapDot} />
    </span>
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
