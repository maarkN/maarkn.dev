"use client";

import { useRef, type ReactNode } from "react";
import { measure, useScene } from "@/components/n1/motion";
import { hangarScale } from "@/lib/n1/motion/career";

/**
 * The hangar behind Contact: 14% closer while the section rises from the
 * bottom of the screen, at its size once the section reaches the top
 * (`transform` only). The box measured is the section's, which the scale
 * does not change; the server's frame, and reduced motion's, is the hangar
 * at its size.
 */
export function HangarArt({ className, children }: { className: string; children: ReactNode }) {
  const art = useRef<HTMLDivElement>(null);
  useScene(art, {
    read: (frame) => {
      const section = art.current?.parentElement;
      return frame.reduced || !section ? 1 : hangarScale(measure(section), frame.vh);
    },
    write: (scale) => {
      if (art.current) art.current.style.transform = scale <= 1 ? "" : `scale(${scale.toFixed(4)})`;
    },
  });
  return (
    <div ref={art} className={className} aria-hidden="true">
      {children}
    </div>
  );
}
