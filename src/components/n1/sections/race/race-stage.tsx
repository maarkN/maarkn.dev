"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { motionReduced, useReducedMotion } from "@/components/n1/kit/motion-preference";
import { measure, registerScene, requestScene } from "@/components/n1/motion";
import { launched, restingSpeed, type Speed } from "@/lib/n1/motion/speed";
import {
  dialFrame,
  INSPECT_MIN,
  INSPECTIONS,
  LAUNCH_BELOW,
  NO_FIT,
  PHONE_MAX,
  phoneFit,
  raceFrame,
  restFrame,
  windStyle,
  type PhoneFit,
} from "@/lib/n1/scenes/race";
import { onReplay, raceState, resetRace, subscribeRace } from "./race-state";

/**
 * The race on the page (group 4): the server renders the art and the three
 * laps; this registers the scene with the motion engine and paints it.
 *
 * - Every frame reads the boxes of the opening, the engineering lap and the
 *   projects (cached by `measure`) and writes only `transform` and `opacity`,
 *   and only what changed. Nothing runs while the page stands still.
 * - The launch: on load, once the car's image is decoded, only at the top of
 *   the page (under 80 px, no anchor); otherwise the car is parked where the
 *   scroll puts it. "Repetir largada" launches again. Never with reduced
 *   motion, which also stops a launch under way.
 * - The pointer moves the camera only with a fine pointer, over the opening.
 * - On the phone the car is fitted between the supporting line and the
 *   actions, as a transform (`phoneFit`), measured again only on a resize.
 */

const $ = <T extends Element = HTMLElement>(root: ParentNode, name: string) =>
  root.querySelector<T>(`[data-race="${name}"]`);

/** An element's top inside `root`, through its offset parents (no transform counts). */
function offsetWithin(element: HTMLElement, root: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node && node !== root) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
}

const token = (element: Element, name: string, fallback: string) =>
  getComputedStyle(element).getPropertyValue(name).trim() || fallback;

export function RaceStage({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const stop = useRef<() => void>(() => {});
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const art = $(root, "art");
    const lane = $(root, "lane");
    const ground = $(root, "ground");
    const carPosition = $(root, "car-position");
    const inspection = $(root, "inspection");
    const car = $(root, "car");
    const flow = $<SVGSVGElement>(root, "flow");
    const trails = $(root, "trails");
    const shade = $(root, "shade");
    const tag = $(root, "tag");
    const copy = $(root, "copy");
    const lead = $(root, "lead");
    const actions = $(root, "actions");
    const digits = [...($(root, "speed")?.children ?? [])] as HTMLElement[];
    const bars = [...($(root, "rev")?.children ?? [])] as HTMLElement[];
    const start = document.getElementById("start");
    const engineering = document.getElementById("engineering");
    if (!art || !lane || !ground || !carPosition || !inspection || !car || !flow || !start || !engineering) return;
    root.setAttribute("data-ready", "");

    /* ── what was written, so a frame writes only what changed ── */
    const written = new Map<string, string>();
    const put = (key: string, element: HTMLElement | SVGElement | null, property: "transform" | "opacity", value: string | number) => {
      const text = String(value);
      if (!element || written.get(key) === text) return;
      written.set(key, text);
      element.style[property] = text;
    };
    const flag = (key: string, element: Element | null, attribute: string, on: boolean) => {
      if (!element || (written.get(key) === "1") === on) return;
      written.set(key, on ? "1" : "0");
      if (on) element.setAttribute(attribute, "");
      else element.removeAttribute(attribute);
    };

    /* ── the state of the scene ── */
    let speed: Speed = restingSpeed(window.scrollY, performance.now());
    let pan = { x: 0, y: 0 };
    let fit: PhoneFit = NO_FIT;
    let dial = "080";
    let lit = -1;

    const scene = registerScene({
      element: art,
      read: () => ({
        first: measure(start),
        second: measure(engineering),
        project: (() => {
          const projects = document.getElementById("projects");
          return projects ? measure(projects) : { top: 1e6, height: 1, bottom: 1e6 };
        })(),
      }),
      write: (boxes, frame) => {
        const mobile = frame.vw <= PHONE_MAX;
        const { wind, measure: chosen } = raceState();
        const input = { vh: frame.vh, vw: frame.vw, mobile, ...boxes, panX: pan.x, panY: pan.y, wind, fit };
        const styles = frame.reduced ? restFrame(input) : raceFrame(input);
        flag("intro", root, "data-intro", boxes.first.bottom > -frame.vh * 0.5 && boxes.first.top < frame.vh * 1.5);
        if (!styles) return false;
        put("lane", lane, "transform", styles.lane);
        put("ground", ground, "transform", styles.ground);
        put("car", carPosition, "transform", styles.car);
        put("flow-o", flow, "opacity", styles.flowOpacity);
        put("flow-t", flow, "transform", styles.flow);
        flag("flow", flow, "data-flow", styles.flowOpacity > 0.003);
        put("tag", tag, "opacity", styles.tag);
        put("copy", copy, "transform", mobile ? "" : styles.copy);
        put("shade", shade, "opacity", styles.shade);
        const inspect = !frame.reduced && styles.detailing && frame.vw >= INSPECT_MIN;
        put("inspection", inspection, "transform", inspect ? (INSPECTIONS[chosen] ?? "none") : "none");

        const next = dialFrame(speed, frame.y, frame.now, frame.reduced, frame.vh);
        speed = next.speed;
        put("trails", trails, "opacity", Number(next.trails.toFixed(3)));
        if (next.dial !== dial) {
          next.dial.split("").forEach((digit, i) => {
            if (digits[i] && digits[i].textContent !== digit) digits[i].textContent = digit;
          });
          dial = next.dial;
        }
        if (next.lit !== lit) {
          bars.forEach((bar, i) => bar.toggleAttribute("data-lit", i < next.lit));
          lit = next.lit;
        }
        return next.moving;
      },
    });

    /* ── the launch ── */
    let carRun: Animation | null = null;
    let groundRun: Animation | null = null;
    /** The car comes from below the track; `false` when it cannot (reduced motion, no Web Animations). */
    const launch = () => {
      if (motionReduced() || typeof car.animate !== "function") return false;
      root.setAttribute("data-launch", "go");
      const ease = token(root, "--ease-launch", "ease-out");
      carRun?.cancel();
      carRun = car.animate(
        [
          { transform: "translateY(103%)", easing: ease },
          { transform: "translateY(-2%)", offset: 0.65, easing: ease },
          { transform: "translateY(0)" },
        ],
        { duration: 1320 },
      );
      groundRun?.cancel();
      groundRun = ground.animate([{ translate: "0 -10%" }, { translate: "0 0" }], {
        duration: 1470,
        easing: token(root, "--ease-track", "ease-out"),
      });
      speed = launched(speed, performance.now());
      requestScene();
      return true;
    };
    const park = () => root.setAttribute("data-launch", "parked");
    let decided = false;
    const decide = () => {
      if (decided) return;
      decided = true;
      const anchored = window.location.hash !== "" && window.location.hash !== "#start";
      if (motionReduced() || window.scrollY >= LAUNCH_BELOW || anchored || !launch()) park();
    };
    if (motionReduced()) {
      decided = true;
      park();
    } else {
      const image = car.querySelector("img");
      const late = window.setTimeout(decide, 3000);
      (image?.decode ? image.decode() : Promise.resolve())
        .catch(() => undefined)
        .then(() => {
          window.clearTimeout(late);
          decide();
        });
    }
    const forget = onReplay(() => void launch());
    stop.current = () => {
      carRun?.cancel();
      groundRun?.cancel();
      park();
    };

    /* ── the pointer, over the opening ── */
    const fine = window.matchMedia("(pointer: fine)");
    const onPointer = (event: PointerEvent) => {
      if (!fine.matches || motionReduced()) return;
      pan = { x: (event.clientX / window.innerWidth - 0.5) * 2, y: (event.clientY / window.innerHeight - 0.5) * 2 };
      requestScene();
    };
    start.addEventListener("pointermove", onPointer, { passive: true });

    /* ── the car on the phone, between the words and the actions ── */
    const refit = () => {
      fit =
        lead && actions && window.innerWidth <= PHONE_MAX
          ? phoneFit({
              vw: window.innerWidth,
              leadBottom: offsetWithin(lead, root) + lead.offsetHeight,
              actionsTop: offsetWithin(actions, root),
              laneCenter: lane.offsetTop,
              laneSize: lane.offsetWidth,
            })
          : NO_FIT;
      requestScene();
    };
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refit);
    [lead, actions, start, lane].forEach((element) => element && sizes?.observe(element));
    refit();

    /* ── the tunnel's wind and the benchmark's operation ── */
    const onState = () => {
      const { duration, stroke } = windStyle(raceState().wind);
      flow.style.setProperty("--wind", duration);
      flow.style.strokeWidth = String(stroke);
      requestScene();
    };
    const unsubscribe = subscribeRace(onState);

    return () => {
      scene();
      forget();
      unsubscribe();
      sizes?.disconnect();
      start.removeEventListener("pointermove", onPointer);
      carRun?.cancel();
      groundRun?.cancel();
      resetRace();
    };
  }, []);

  // Reduced motion chosen in the footer stops a launch under way (n1.css stops the CSS ones).
  useEffect(() => {
    if (reduced) stop.current();
  }, [reduced]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
