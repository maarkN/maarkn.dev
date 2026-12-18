"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { clsx } from "clsx";
import { HoloButton } from "@/components/holo/button";
import { HoloTag } from "@/components/holo/tag";
import { isFound } from "@/lib/site/discovery";
import { currentPage, LEGACY_SECTIONS as SECTIONS } from "@/lib/site/pages";
import { sectionLink } from "./links";
import { revealAll, revealSection, useRail } from "./rail-state";
import type { SiteLabels } from "./labels";
import styles from "./site.module.css";

/** "3/8": how many sections were found. */
export const progressOf = (labels: SiteLabels["rail"], count: number) =>
  labels.progress.replace("{count}", String(count)).replace("{total}", String(SECTIONS.length));

/**
 * The rail (docs/design/projecao.md): the eight sections of the home, on the
 * left from 1180px, on every page. A section shows once found and stays,
 * here and on the inner pages, for the tab's session. Finding is only how it
 * looks: all eight are links in the HTML from the start, for the keyboard and
 * for a screen reader, and one that takes the focus shows itself. The section
 * being read is marked.
 */
export function SiteRail({ locale, labels }: { locale: string; labels: SiteLabels }) {
  const pathname = usePathname();
  const { found, current } = useRail();
  const list = useRef<HTMLOListElement>(null);
  const home = currentPage(pathname)?.page === "home";

  const showAll = () => {
    revealAll();
    list.current?.querySelector<HTMLElement>("a")?.focus();
  };

  return (
    <nav className={clsx("site-root site-island", styles.rail)} aria-label={labels.rail.label}>
      <ol ref={list}>
        {SECTIONS.map((section) => (
          <li key={section} data-section={section} data-found={isFound(found, section) ? "" : undefined}>
            <HoloTag
              {...sectionLink(locale, section)}
              place="rail"
              current={home && current === section}
              onFocus={() => revealSection(section)}
            >
              {labels.sections[section]}
            </HoloTag>
          </li>
        ))}
      </ol>
      <div className={styles.railFoot}>
        <span aria-hidden="true">{progressOf(labels.rail, found.length)}</span>
        {found.length < SECTIONS.length && (
          <HoloButton size="sm" onClick={showAll}>
            {labels.rail.showAll}
          </HoloButton>
        )}
      </div>
    </nav>
  );
}
