"use client";

import { useEffect } from "react";
import { currentSection } from "@/lib/site/discovery";
import { SECTIONS, type SectionKey } from "@/lib/site/pages";
import { readSection } from "@/components/site/rail-state";

/** How far down the screen a section's top has to come for it to be the one being read. */
const LINE = 0.4;

/**
 * Says which section of the home is being read, as the page scrolls, and so
 * which ones were found: reaching one finds every one before it (a link or a
 * fast scroll skips nothing). Nothing to render.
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
      readSection(currentSection(tops, window.innerHeight * LINE, atEnd));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      readSection(null);
    };
  }, []);
  return null;
}
