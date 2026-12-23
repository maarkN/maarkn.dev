"use client";

import { useEffect, useRef, type RefObject } from "react";
import { registerScene, type Scene } from "./scene";

/**
 * Registers a scene while the component is mounted, on the element of `ref`
 * (or with none: every frame). The latest `read` and `write` are used, so
 * they may close over props without registering again.
 */
export function useScene<R, E extends Element = Element>(
  ref: RefObject<E | null> | null,
  scene: Omit<Scene<R>, "element">,
) {
  const latest = useRef(scene);
  useEffect(() => {
    latest.current = scene;
  });
  useEffect(() => {
    const element = ref ? ref.current : null;
    if (ref && !element) return;
    return registerScene<R>({
      element,
      read: (frame) => latest.current.read?.(frame) as R,
      write: (measured, frame) => latest.current.write(measured, frame),
    });
  }, [ref]);
}
