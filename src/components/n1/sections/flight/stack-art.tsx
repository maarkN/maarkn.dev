"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { measure, motionReduced, registerScene, useReducedMotion } from "@/components/n1/motion";
import {
  TUNNEL_FRAME_MS,
  TUNNEL_STILL,
  carTransform,
  carTravel,
  scanPosition,
  stackInView,
  tunnelDraws,
  tunnelLines,
  tunnelOffset,
  tunnelSize,
  type TunnelLine,
} from "@/lib/n1/scenes/stack";
import styles from "./flight.module.css";

/**
 * The stack's scene: the race car (`children`, the server's picture), the
 * wind tunnel behind it and the beam over it. Decoration, hidden from
 * assistive technology.
 *
 * - The beam goes to the place of the area the visitor opens, and stays where
 *   it was when they close it.
 * - The car crosses the scene with the scroll, through the motion engine.
 * - The tunnel is a canvas of its own: at most 30 frames a second, only while
 *   it is on screen and the tab is visible; with reduced motion, one still
 *   frame. In the HTML, an empty canvas: the car is there without it.
 */
export function StackArt({ children }: { children: ReactNode }) {
  const art = useRef<HTMLDivElement>(null);
  const car = useRef<HTMLDivElement>(null);
  const tunnel = useRef<HTMLCanvasElement>(null);
  /* Starts the tunnel again, or paints its still frame: set by the tunnel's effect. */
  const restart = useRef<(() => void) | null>(null);
  const reduced = useReducedMotion();

  /* The beam, and one area open at a time also where `<details name>` is not known. */
  useEffect(() => {
    const scene = art.current;
    const section = scene?.closest("section");
    if (!scene || !section) return;
    const areas = [...section.querySelectorAll("details")];
    const onToggle = (event: Event) => {
      const area = event.target;
      if (!(area instanceof HTMLDetailsElement) || !area.open) return;
      const i = areas.indexOf(area);
      if (i < 0) return;
      scene.style.setProperty("--scan", `${scanPosition(i)}%`);
      for (const other of areas) if (other !== area && other.open) other.open = false;
    };
    section.addEventListener("toggle", onToggle, true);
    return () => section.removeEventListener("toggle", onToggle, true);
  }, []);

  /* The car across the scene. */
  useEffect(() => {
    const body = car.current;
    const section = body?.closest("section");
    if (!body || !section) return;
    let painted = "";
    return registerScene({
      element: section,
      read: () => measure(section),
      write: (box, context) => {
        if (!context.reduced && !stackInView(box, context.vh)) return;
        const transform = context.reduced ? "none" : carTransform(carTravel(box, context.vh));
        if (transform === painted) return;
        painted = transform;
        body.style.transform = transform === "none" ? "" : transform;
      },
    });
  }, []);

  /* The wind tunnel. */
  useEffect(() => {
    const canvas = tunnel.current;
    const pen = canvas?.getContext("2d");
    if (!canvas || !pen) return;
    let lines: { line: TunnelLine; path: Path2D; dash: number[] }[] = [];
    let onScreen = false;
    let frame = 0;
    let last = -Infinity;

    const draw = (now: number) => {
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.lineWidth = 1.2;
      lines.forEach(({ line, path, dash }, i) => {
        pen.setLineDash([]);
        pen.strokeStyle = line.base;
        pen.stroke(path);
        pen.setLineDash(dash);
        pen.lineDashOffset = tunnelOffset(i, now);
        pen.strokeStyle = line.dash;
        pen.stroke(path);
      });
    };
    // Woken for the next drawn frame only, about 30 times a second, and not
    // at the display's rate: a timer, then one frame to draw in.
    let timer = 0;
    const tick = (now: number) => {
      frame = 0;
      if (!onScreen || document.hidden || motionReduced()) return;
      if (tunnelDraws(now, last)) {
        draw(now);
        last = now;
      }
      const wait = Math.max(0, TUNNEL_FRAME_MS - (performance.now() - last) - 8);
      timer = window.setTimeout(() => {
        timer = 0;
        if (!frame) frame = requestAnimationFrame(tick);
      }, wait);
    };
    const halt = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      frame = 0;
      timer = 0;
    };
    const run = () => {
      if (motionReduced()) {
        halt();
        draw(TUNNEL_STILL);
      } else if (!frame && !timer && onScreen && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const size = () => {
      const box = canvas.getBoundingClientRect();
      const { width, height } = tunnelSize(box.width, box.height);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      lines = tunnelLines(width, height).map((line) => {
        const path = new Path2D();
        path.moveTo(...line.start);
        for (const curve of line.curves) path.bezierCurveTo(...curve);
        return { line, path, dash: [...line.pattern] };
      });
      // A new size is a blank canvas: draw it again now, still or moving.
      if (onScreen || motionReduced()) draw(motionReduced() ? TUNNEL_STILL : last > 0 ? last : TUNNEL_STILL);
    };

    restart.current = run;
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) run();
      else halt();
    });
    const sizes = new ResizeObserver(size);
    const onVisibility = () => (document.hidden ? halt() : run());
    seen.observe(canvas);
    sizes.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      halt();
      restart.current = null;
      seen.disconnect();
      sizes.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  /* Reduced motion turned on or off while the page is open. */
  useEffect(() => {
    restart.current?.();
  }, [reduced]);

  return (
    <div ref={art} className={styles.art} aria-hidden="true">
      <canvas ref={tunnel} className={styles.tunnel} />
      <div ref={car} className={styles.car}>
        {children}
      </div>
      <div className={styles.beam} />
    </div>
  );
}
