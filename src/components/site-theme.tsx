"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { N1_BAR } from "@/lib/n1/motion-preference";
import {
  isSiteTheme,
  PREFERS_LIGHT,
  resolveSiteTheme,
  SITE_THEME_ATTR,
  SITE_THEME_KEY,
  THEME_COLOR_ATTR,
  themeColor,
  type SiteTheme,
} from "@/lib/site-theme";

/*
 * The attribute on <html> is the state: the boot script writes it before React
 * exists, CSS reads it, and everything below follows it. Storage only keeps the
 * choice, and may be blocked.
 */

const listeners = new Set<() => void>();

/** The choice made in this visit, for when storage is blocked. */
let chosen: SiteTheme | null = null;

function savedTheme(): SiteTheme | null {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(SITE_THEME_KEY);
    return isSiteTheme(saved) ? saved : null;
  } catch {
    return null;
  }
}

function prefersLight(): boolean {
  return window.matchMedia?.(PREFERS_LIGHT).matches ?? false;
}

function currentTheme(): SiteTheme {
  const attr = document.documentElement.getAttribute(SITE_THEME_ATTR);
  return isSiteTheme(attr) ? attr : resolveSiteTheme(savedTheme(), prefersLight());
}

function apply(theme: SiteTheme) {
  document.documentElement.setAttribute(SITE_THEME_ATTR, theme);
  paintThemeColor();
  listeners.forEach((notify) => notify());
}

/**
 * The browser's bar takes the colour of the page: the theme's, N1's on a page
 * of the public site, or the CLI version's when it is the one on screen. The boot script did it on the load;
 * this follows a change of theme and a client navigation between the site and
 * the CLI version. The meta is created again if a navigation took it away.
 * `color` is for who knows it: N1's chrome, around a page that may still be of
 * the site before N1 (src/components/n1/chrome/bar.ts).
 */
export function paintThemeColor(color?: string) {
  const head = document.head;
  let meta = head.querySelector<HTMLMetaElement>(`meta[${THEME_COLOR_ATTR}]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.setAttribute(THEME_COLOR_ATTR, "");
    head.insertBefore(meta, head.firstChild);
  }
  const cli = document.querySelector("[data-terminal-route]") !== null;
  // A page of N1, the public site's one look, has the bar of its top whatever the theme.
  const n1 = !cli && document.querySelector(".n1-root:not(.n1-island)") !== null;
  meta.content = color ?? (n1 ? N1_BAR : themeColor(currentTheme(), cli));
}

/**
 * Changes the theme and keeps the choice. Uses a View Transition when there is
 * one and the visitor accepts motion; otherwise the change is immediate.
 */
export function setSiteTheme(theme: SiteTheme) {
  chosen = theme;
  try {
    localStorage.setItem(SITE_THEME_KEY, theme);
  } catch {
    /* blocked storage: the choice lasts until the page is left */
  }
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  if (reduced || typeof document.startViewTransition !== "function") {
    apply(theme);
    return;
  }
  // The new frame is captured when the callback returns, so React has to commit inside it.
  const transition = document.startViewTransition(() => flushSync(() => apply(theme)));
  // Skipped by the next change, or because nobody sees the page: the theme is
  // applied all the same, so there is nothing to report.
  transition.ready.catch(() => {});
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** The active theme; `null` on the server, which cannot know it. */
export function useSiteTheme(): SiteTheme | null {
  return useSyncExternalStore<SiteTheme | null>(subscribe, currentTheme, () => null);
}

/**
 * Mounted once by each layout that renders `.site-root`. Puts the attribute
 * back when a client navigation replaced <html> (the boot script only runs on
 * a full load), gives the browser's bar the page's colour again when the
 * visitor comes back from the CLI version, and follows the system while there
 * is no saved choice.
 */
export function SiteThemeSync() {
  useLayoutEffect(() => {
    if (!isSiteTheme(document.documentElement.getAttribute(SITE_THEME_ATTR))) {
      apply(currentTheme());
    } else {
      paintThemeColor();
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia?.(PREFERS_LIGHT);
    if (!media) return;
    const follow = () => {
      if (!savedTheme()) apply(resolveSiteTheme(null, media.matches));
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  return null;
}

/**
 * Mounted by the CLI version's layout: on a client navigation from the site,
 * the bar takes its colour. Going back, `SiteThemeSync` gives the site's.
 */
export function CliThemeColor() {
  useLayoutEffect(() => {
    paintThemeColor();
  }, []);
  return null;
}
