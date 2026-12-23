/**
 * The motion engine of N1 on the page. The arithmetic is src/lib/n1/motion/
 * (pure); this side reads the page and paints:
 *
 * - `registerScene` / `useScene`: a scene's `read` (measure) and `write`
 *   (paint), batched in one frame for every scene near the screen.
 * - `requestScene`: asks for that frame; nothing runs unless something asks.
 * - `measure`: an element's box, cached until a size changes.
 * - `RevealRoot`, `useReveal`, `observeReveal`: entering on scroll, once.
 * - `useReducedMotion`, `motionReduced`, `setMotionPreference`: the one
 *   switch, `html[data-motion="reduce"]`, set by the boot script and the
 *   footer's button.
 */
export { measure, registerScene, requestScene, type FrameContext, type Scene } from "./scene";
export { useScene } from "./use-scene";
export { observeReveal, RevealRoot, useReveal } from "./reveal";
export { motionReduced, setMotionPreference, useReducedMotion } from "@/components/n1/kit/motion-preference";
