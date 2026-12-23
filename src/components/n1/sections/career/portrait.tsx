"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { useReducedMotion } from "@/components/n1/kit/motion-preference";
import { measure, requestScene, useScene } from "@/components/n1/motion";
import { MIN_PHOTO, arrivedOpen, pilotTop, portraitFrame, portraitOpen, type PilotStage } from "@/lib/n1/motion/career";
import styles from "./about.module.css";

/**
 * The portrait of About me (spec site-home, "Sobre mim"; D34, D38). The
 * helmet covers the photo, still, until the portrait is whole on the screen;
 * then the scroll takes it off: the photo opens as a circle while the helmet
 * rises, turns and fades, as if Marco took it off, and the ring of marks
 * turns. The circle is a round window scaled up with the photo scaled down
 * inside it by the same amount, so the photo keeps its size and only
 * `transform` and `opacity` change (src/lib/n1/motion/career.ts).
 *
 * For that to last, something holds still with `position: sticky`
 * (about.module.css): from 761 px the whole frame of the section, this
 * component's parent, for 50svh; below, the portrait in its column (the
 * stage), for 15svh, with the words coming up under it. The probe is the band
 * of the small viewport the portrait must be inside to count as whole: below
 * the top bar and a room for the helmet rising, above the bottom.
 *
 * The server draws the last frame: the photo whole and no helmet, which is
 * also what reduced motion and a page without JavaScript see, and nothing
 * sticks then. The helmet is only rendered once the page answers, and never
 * with reduced motion, so it is not even downloaded then. A page that comes
 * with the portrait already on the screen (a link to #about, a reload there)
 * keeps the photo the server drew, with no helmet, until the portrait leaves
 * the screen or the scroll opens it all the way (`arrivedOpen`): the helmet
 * never snaps on over a photo the visitor already sees.
 */
export function Portrait({ photo, helmet }: { photo: ReactNode; helmet: ReactNode }) {
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const portrait = useRef<HTMLDivElement>(null);
  const round = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const hat = useRef<HTMLDivElement>(null);
  const rings = useRef<HTMLDivElement>(null);
  /** The frame's sticky offset as last written (`--stick`). */
  const stuck = useRef(0);
  /** Whether the scene's first frame found the portrait on the screen and kept it open (`undefined`: no frame yet). */
  const arrived = useRef<boolean | undefined>(undefined);

  useScene(stage, {
    read: (frame) => {
      const box = stage.current;
      const frameBox = box?.parentElement;
      const section = box?.closest("section");
      if (frame.reduced || !box || !frameBox || !section || !probe.current || !portrait.current) return null;
      // Every box from the cache. The stage and the probe never stick on
      // their own, so their distances to the frame hold even while it is stuck.
      const s = measure(section);
      const f = measure(frameBox);
      const g = measure(box);
      const p = measure(probe.current);
      const size = measure(portrait.current).height;
      const top = p.top - g.top;
      const bottom = top + p.height;
      // Below 761 px the stage is taller than the portrait: that is its track.
      const own = g.height - size;
      const stick = Math.min(0, Math.round(bottom - f.height));
      const place: PilotStage =
        own > 1
          ? { from: g.top - s.top, stick: top, track: own, offset: 0, size, top, bottom }
          : { from: 0, stick, track: Math.max(0, s.height - f.height), offset: g.top - f.top, size, top, bottom };
      return { section: s.top, place, stick: own > 1 ? 0 : stick };
    },
    write: (measured, context) => {
      /* A frame taller than the screen stays stuck by its bottom (as the flight's). */
      const frameBox = stage.current?.parentElement;
      const stick = measured?.stick ?? 0;
      if (frameBox && stick !== stuck.current) {
        stuck.current = stick;
        if (stick) frameBox.style.setProperty("--stick", `${stick}px`);
        else frameBox.style.removeProperty("--stick");
      }

      let open = 1;
      if (measured) {
        const scrolled = portraitOpen(measured.section, measured.place);
        const top = pilotTop(measured.section, measured.place);
        arrived.current = arrivedOpen(arrived.current, { open: scrolled, top, size: measured.place.size, vh: context.vh });
        open = arrived.current ? 1 : scrolled;
      }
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
    <div ref={stage} className={styles.stage}>
      <span ref={probe} className={styles.probe} aria-hidden="true" />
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
    </div>
  );
}
