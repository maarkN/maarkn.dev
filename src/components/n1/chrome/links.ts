"use client";

import type { MouseEvent } from "react";
import { arriveAgain } from "@/components/site/arrival";
import { pageHref, sectionHref, type PageKey, type SectionKey } from "@/lib/site/pages";

/**
 * Links of N1's chrome, the same rules as src/components/site/links.tsx
 * without its frames: a link still answers when the visitor is already there
 * (`arriveAgain`), and the home puts itself back where it was, so the router
 * does not take it to the top first.
 */

/** A plain left click: the one a client navigation answers. */
export const plainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const linkTo = (href: string, after?: () => void) => ({
  href,
  onClick: (event: MouseEvent) => {
    after?.();
    if (plainClick(event) && arriveAgain(href)) event.preventDefault();
  },
});

export const n1PageLink = (locale: string, page: PageKey, after?: () => void) => ({
  ...linkTo(pageHref(locale, page), after),
  scroll: page !== "home",
});

export const n1SectionLink = (locale: string, section: SectionKey, after?: () => void) =>
  linkTo(sectionHref(locale, section), after);
