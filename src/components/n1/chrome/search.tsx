"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { Icon } from "@/components/n1/kit/icon";
import type { TerminalLocale } from "@/lib/terminal/locale";
import type { N1Labels } from "./labels";
import { loadPart } from "./load-part";
import type { SearchWindowProps } from "./search-window";
import styles from "./chrome.module.css";

/*
 * The search: one window for the document, opened by the top's button, the
 * phone menu's and ⌘K or Ctrl+K. The window, its matching and its index are
 * downloaded the first time it opens (`loadPart`); if that fails, the next
 * attempt tries again.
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

export const openSearch = () => set(true);
export const closeSearch = () => set(false);
const toggleSearch = () => set(!open);

/** The window, mounted once by the chrome. */
export function SearchHost({ locale, labels }: { locale: TerminalLocale; labels: N1Labels["search"] }) {
  const shown = useSyncExternalStore(subscribe, () => open, () => false);
  const [Window, setWindow] = useState<ComponentType<SearchWindowProps> | null>(null);
  const loading = useRef(false);

  useEffect(() => {
    if (!shown || Window || loading.current) return;
    loading.current = true;
    loadPart(() => import("./search-window")).then((module) => {
      loading.current = false;
      if (module) setWindow(() => module.SearchWindow);
      else closeSearch();
    });
  }, [shown, Window]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey) return;
      if (!event.metaKey && !event.ctrlKey) return;
      event.preventDefault();
      if (!event.repeat) toggleSearch();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return Window ? <Window open={shown} onClose={closeSearch} locale={locale} labels={labels} /> : null;
}

/** The button of the top (`shortcut`: it carries the keyboard shortcut) or of the phone menu. */
export function SearchButton({
  label,
  shortcut = false,
  className,
  children,
}: {
  label: string;
  shortcut?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const onClick = useCallback(() => openSearch(), []);
  return (
    <button
      type="button"
      className={className ?? styles.search}
      aria-label={children ? undefined : label}
      aria-keyshortcuts={shortcut ? "Meta+K Control+K" : undefined}
      aria-haspopup="dialog"
      data-js=""
      onClick={onClick}
    >
      <Icon name="search" />
      {children}
    </button>
  );
}
