"use client";

import { useEffect, useRef } from "react";
import { conditions, stillReason } from "@/lib/projection/support";
import styles from "./stage.module.css";

/**
 * Corners of the window's HUD: a cut, a drop, a cut, and a run along the
 * base. The left one runs under the rail; the right one stays in the page's
 * margin, where no text passes.
 */
const CORNERS = { left: "M1 1L27 27V51L45 69H179", right: "M1 21L13 33V51L31 69H43" };

/**
 * The stage of the home (docs/design/projecao.md): what is drawn behind and
 * around the sections and never answers. The projection, the guide line, the
 * ring around the form, the window's HUD. All of it is decoration
 * (`aria-hidden`, no pointer), so the page reads, scrolls and is touched the
 * same with it or without it.
 *
 * Nothing moves until the text is on screen and the page is idle: then the
 * runtime is downloaded, and with it the engine, unless the visitor asked for
 * reduced motion or to save data (the still images stay). Without WebGL the
 * engine says so and the still images stay too.
 */
export function Stage() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const reason = stillReason(conditions(window));
    root.dataset.projectionState = reason ? `still:${reason}` : "waiting";
    let stop: (() => void) | undefined;
    let cancelled = false;
    let idle = 0;

    const start = () => {
      performance.mark("projection:load");
      import("./runtime")
        .then(({ run }) => {
          if (!cancelled) stop = run(root, { moving: reason !== "reduced-motion", projection: reason === null });
        })
        .catch(() => {
          root.dataset.projectionState = "still:error";
        });
    };
    const whenIdle = () => {
      idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 3000 }) : window.setTimeout(start, 800);
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", whenIdle);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      stop?.();
    };
  }, []);

  return (
    <div ref={ref} className={styles.stage} aria-hidden="true" data-stage="">
      <svg className={styles.lines} data-stage-lines="" focusable="false">
        <g className={styles.ring} data-ring="">
          <circle r="1" pathLength={100} />
          <path d="M0 -1.08V-0.94M0 0.94V1.08M-1.08 0H-0.94M0.94 0H1.08" />
        </g>
        <path className={styles.lead} data-lead="" />
        <path className={styles.lead} data-lead="" />
        <path className={styles.lead} data-lead="" />
        <path className={styles.guide} data-guide="" pathLength={1} />
        <g className={styles.mark} data-guide-mark="">
          <circle r="9" />
          <circle r="3.5" />
        </g>
      </svg>
      <svg className={`${styles.corner} ${styles.left}`} viewBox="0 0 180 70" focusable="false">
        <path d={CORNERS.left} />
      </svg>
      <svg className={`${styles.corner} ${styles.right}`} viewBox="0 0 44 70" focusable="false">
        <path d={CORNERS.right} />
      </svg>
    </div>
  );
}
