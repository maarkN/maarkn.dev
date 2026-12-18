"use client";

import { useEffect } from "react";
import { currentSection, isFound } from "@/lib/site/discovery";
import { LEGACY_SECTIONS as SECTIONS, type LegacySectionKey as SectionKey } from "@/lib/site/pages";
import { onRail, railNow, readSection, type RailState } from "@/components/site/rail-state";

/** How far down the screen a section's top has to come for it to be the one being read. */
const LINE = 0.4;

/**
 * Where each section's tag is (docs/design/projecao.md), on its slot: `here`
 * while the section is being read and not found yet, `rail` once found. A
 * tag not yet reached, or already in the rail, is not shown in its section;
 * the stylesheet does that, and only with JavaScript.
 */
function markTags({ found, current }: RailState) {
  for (const slot of document.querySelectorAll<HTMLElement>("[data-tag-slot]")) {
    const section = slot.dataset.tagSlot as SectionKey;
    const where = isFound(found, section) ? "rail" : section === current ? "here" : null;
    if (where) slot.dataset.tag = where;
    else delete slot.dataset.tag;
  }
}

/**
 * Says which section of the home is being read, as the page scrolls, and so
 * which ones were found: reaching one finds every one before it (a link or a
 * fast scroll skips nothing), and the end of the page finds the last. Nothing
 * to render.
 */
export function HomeTracker() {
  useEffect(() => {
    const sections = SECTIONS.flatMap((section) => {
      const element = document.getElementById(section);
      return element ? [{ section, element }] : [];
    });
    let frame = 0;
    const measure = () => {
      frame = 0;
      const page = document.scrollingElement ?? document.documentElement;
      const atEnd = page.scrollTop > 0 && page.scrollTop + window.innerHeight >= page.scrollHeight - 2;
      const tops = sections.map(({ section, element }) => ({
        section: section as SectionKey,
        top: element.getBoundingClientRect().top,
      }));
      readSection(currentSection(tops, window.innerHeight * LINE, atEnd), atEnd);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const stop = onRail(markTags);
    markTags(railNow());
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      stop();
      readSection(null);
    };
  }, []);
  return null;
}
