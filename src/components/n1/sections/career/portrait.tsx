"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { useReducedMotion } from "@/components/n1/kit/motion-preference";
import { measure, requestScene, useScene } from "@/components/n1/motion";
import { MIN_PHOTO, portraitFrame, portraitOpen } from "@/lib/n1/motion/career";
import styles from "./about.module.css";

/**
 * The portrait of About me: as it rises on the screen, the photo opens as a
 * circle while the helmet over it rises, turns and fades, as if Marco took it
 * off, and the ring of marks turns. The circle is a round window scaled up
 * with the photo scaled down inside it by the same amount, so the photo keeps
 * its size and only `transform` and `opacity` change (src/lib/n1/motion/career.ts).
 *
 * The server draws the last frame: the photo whole and no helmet, which is
 * also what reduced motion and a page without JavaScript see. The helmet is
 * only rendered once the page answers, and never with reduced motion, so it
 * is not even downloaded then.
 */
export function Portrait({ photo, helmet }: { photo: ReactNode; helmet: ReactNode }) {
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const portrait = useRef<HTMLDivElement>(null);
  const round = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const hat = useRef<HTMLDivElement>(null);
  const rings = useRef<HTMLDivElement>(null);

  useScene(portrait, {
    read: (frame) => (frame.reduced || !portrait.current ? 1 : portraitOpen(measure(portrait.current), frame.vh)),
    write: (open) => {
      const frame = portraitFrame(open);
      const scale = Math.max(MIN_PHOTO, frame.photo);
      if (round.current && inner.current) {
        round.current.style.transform = scale >= 1 ? "" : `scale(${scale.toFixed(4)})`;
        round.current.style.opacity = frame.photo < MIN_PHOTO ? "0" : "";
        inner.current.style.transform = scale >= 1 ? "" : `scale(${(1 / scale).toFixed(4)})`;
      }
      if (hat.current) {
        const { opacity, y, rotate, scale: grow } = frame.helmet;
        hat.current.style.opacity = opacity.toFixed(3);
        hat.current.style.transform = `translateY(${y.toFixed(2)}%) rotate(${rotate.toFixed(2)}deg) scale(${grow.toFixed(4)})`;
      }
      if (rings.current) rings.current.style.transform = `rotate(${frame.rings.toFixed(2)}deg)`;
    },
  });

  // The helmet arrives after the first frame: paint it where the scroll is.
  const helmeted = hydrated && !reduced;
  useEffect(() => {
    if (helmeted) requestScene();
  }, [helmeted]);

  return (
    <div ref={portrait} className={styles.portrait}>
      <div ref={rings} className={styles.rings} aria-hidden="true" />
      <div ref={round} className={styles.window}>
        <div ref={inner} className={styles.inner}>
          {photo}
        </div>
      </div>
      {helmeted && (
        <div ref={hat} className={styles.helmet} aria-hidden="true">
          {helmet}
        </div>
      )}
    </div>
  );
}
