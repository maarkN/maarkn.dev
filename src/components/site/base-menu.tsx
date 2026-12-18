"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import { clsx } from "clsx";
import { controlClass, HoloButton } from "@/components/holo/button";
import { HoloFrame } from "@/components/holo/frame";
import { HoloLink } from "@/components/holo/link";
import { isFound } from "@/lib/site/discovery";
import { ariaCurrent, currentPage, LEGACY_SECTIONS as SECTIONS, PAGES } from "@/lib/site/pages";
import { pageLink, sectionLink } from "./links";
import { progressOf } from "./rail";
import { revealAll, revealSection, useRail } from "./rail-state";
import type { SiteLabels } from "./labels";
import styles from "./site.module.css";

/**
 * Pages and sections, at the base of the screen, where the top and the rail
 * have no room. A <details>, so it opens and its links work without
 * JavaScript; with it, choosing, `Esc`, the focus leaving and a tap outside
 * close it. Its button says where the visitor is (the section, on the home)
 * and how much of the home was found; the sections not found yet are dim,
 * and still links.
 */
export function BaseMenu({ locale, labels }: { locale: string; labels: SiteLabels }) {
  const pathname = usePathname();
  const details = useRef<HTMLDetailsElement>(null);
  const sections = useRef<HTMLUListElement>(null);
  const { found, current } = useRail();
  const here = currentPage(pathname)?.page ?? "home";
  const where = here === "home" && current ? labels.sections[current] : labels.pages[here];

  const showAll = () => {
    revealAll();
    sections.current?.querySelector<HTMLElement>("a")?.focus();
  };

  const close = () => {
    if (details.current) details.current.open = false;
  };

  useEffect(close, [pathname]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!details.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !details.current?.open) return;
    event.preventDefault();
    close();
    details.current.querySelector("summary")?.focus();
  };

  /** Any link, the one to the page the visitor is already on included. */
  const onChoose = (event: MouseEvent) => {
    if ((event.target as Element).closest("a")) close();
  };

  const onBlur = (event: FocusEvent) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
  };

  return (
    <nav className={clsx("site-root site-island", styles.base)} aria-label={labels.menu}>
      <details ref={details} onKeyDown={onKeyDown} onBlur={onBlur}>
        <summary data-holo="" className={controlClass({ size: "lg", className: styles.baseButton })}>
          <HoloFrame seed={labels.menu} />
          <span className={styles.baseLabel}>
            <Menu className={styles.whenClosed} aria-hidden="true" />
            <X className={styles.whenOpen} aria-hidden="true" />
            <span>{labels.menu}</span>
            <span className={styles.baseHere}>{where}</span>
            <span className={styles.baseProgress} aria-hidden="true">
              {SECTIONS.map((section) => (
                <span key={section} data-section={section} data-found={isFound(found, section) ? "" : undefined} />
              ))}
            </span>
          </span>
        </summary>
        <div className={styles.basePanel} onClick={onChoose}>
          <ul className={styles.basePages}>
            {PAGES.map((page) => (
              <li key={page}>
                <HoloLink {...pageLink(locale, page)} size="sm" aria-current={ariaCurrent(pathname, page)}>
                  {labels.pages[page]}
                </HoloLink>
              </li>
            ))}
          </ul>
          <ul ref={sections} aria-label={labels.rail.label}>
            {SECTIONS.map((section) => (
              <li key={section} data-section={section} data-found={isFound(found, section) ? "" : undefined}>
                <HoloLink
                  {...sectionLink(locale, section)}
                  size="sm"
                  aria-current={here === "home" && current === section ? "location" : undefined}
                  onFocus={() => revealSection(section)}
                >
                  {labels.sections[section]}
                </HoloLink>
              </li>
            ))}
          </ul>
          <div className={styles.baseFoot}>
            <span aria-hidden="true">{progressOf(labels.rail, found.length)}</span>
            {found.length < SECTIONS.length && (
              <HoloButton size="sm" onClick={showAll}>
                {labels.rail.showAll}
              </HoloButton>
            )}
          </div>
        </div>
      </details>
    </nav>
  );
}
