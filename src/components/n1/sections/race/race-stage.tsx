"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { motionReduced, useReducedMotion } from "@/components/n1/kit/motion-preference";
import { measure, registerScene, requestScene } from "@/components/n1/motion";
import { ANCHORED_ATTR, isAnchoredHash } from "@/lib/n1/anchored";
import { launched, restingSpeed, type Speed } from "@/lib/n1/motion/speed";
import {
  CAR_SIZES,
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
 * - The launch: the server's HTML already paints the car at its start, below
 *   the track (race.module.css, D28); on load, once the image is decoded and
 *   only at the top of the page (under 80 px, no anchor), it leaves from there;
 *   otherwise the car is parked where the scroll puts it. Opened at an anchor, the art waits hidden (race.module.css)
 *   until the browser's smooth scroll to it stops, and the dial ignores that
 *   scroll: the scene appears at the frame of the section, never playing the
 *   ones on the way. Scripts that arrive after the CSS already showed the car
 *   (5 s, race.module.css) leave it where it is. "Repetir largada" launches
 *   again. Never with reduced motion, which also stops a launch under way.
 * - The pointer moves the camera only with a fine pointer, over the opening.
 * - On the phone the car is fitted between the supporting line and the
 *   actions, as a transform (`phoneFit`), measured again only on a resize.
 * - The car's first paint is the light file (`CAR_SIZES.rest`); the sharper
 *   one is fetched when the page is idle, off the document, and swapped in
 *   after the first scroll, when the camera starts to zoom.
 * - The airflow repaints every frame (`stroke-dashoffset`): it stops after
 *   `STILL_MS` with no input from the visitor, and runs again at the next one.
 */

/** With no input from the visitor for this long, the airflow stands still. */
export const STILL_MS = 6000;
/** Waiting for the anchor's smooth scroll: before the first scroll, after the last, and at most. */
const SETTLE = { first: 400, quiet: 160, most: 2500 } as const;

/** Calls `done` once the page stops scrolling (or at once if no scroll comes); the result cancels. */
function afterScroll(done: () => void): () => void {
  let quiet = 0;
  const cancel = () => {
    window.clearTimeout(quiet);
    window.clearTimeout(most);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("scrollend", finish);
  };
  const finish = () => {
    cancel();
    done();
  };
  const arm = (ms: number) => {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(finish, ms);
  };
  const onScroll = () => arm(SETTLE.quiet);
  const most = window.setTimeout(finish, SETTLE.most);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("scrollend", finish);
  arm(SETTLE.first);
  return cancel;
}

/** When the page has nothing better to do (a timer where the browser has no idle callback); the result cancels. */
function whenIdle(task: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(task, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, 1500);
  return () => window.clearTimeout(id);
}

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

/** The CSS's own launch began: the scripts came after the 5 s it waits (race.module.css, `--race-late`). */
const lateLaunch = (race: Element) => Number(token(race, "--race-late", "0")) > 0;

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
    /* The CSS launches the car by itself when the scripts take 5 s (they failed, or the
       network is that slow): read before `data-ready` ends it, so a car already on its way stays. */
    const late = !motionReduced() && lateLaunch(root);
    root.setAttribute("data-ready", "");
    const picture = car.querySelector("picture");
    const image = picture?.querySelector("img") ?? car.querySelector("img");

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

    /* ── the car, sharp once the camera comes close ── */
    /** rest → fetching (the sharper file, off the document) → ready → near (swapped in). */
    let sharp: "rest" | "fetching" | "ready" | "near" = "rest";
    let wanted = false;
    let probe: HTMLImageElement | null = null;
    const swap = () => {
      if (sharp !== "ready" || !wanted || !picture || !image) return;
      sharp = "near";
      probe = null;
      // The browser keeps the light car on screen until the sharper one, already decoded, takes its place.
      image.decoding = "async";
      picture.querySelectorAll("source, img").forEach((element) => element.setAttribute("sizes", CAR_SIZES.near));
    };
    const fetchSharp = () => {
      if (sharp !== "rest" || motionReduced()) return;
      const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      const twin = document.createElement("img");
      if (!picture || !image || saving || typeof twin.decode !== "function") {
        sharp = "near"; // the light car stays: data saving, or a browser that cannot decode ahead
        return;
      }
      const copy = document.createElement("picture");
      // Sources first, the image last and its address after: it chooses once, among the sources.
      picture.querySelectorAll("source").forEach((source) => {
        const option = document.createElement("source");
        option.type = source.type;
        option.srcset = source.srcset;
        option.sizes = CAR_SIZES.near;
        copy.append(option);
      });
      sharp = "fetching";
      twin.decoding = "async";
      twin.fetchPriority = "low";
      twin.sizes = CAR_SIZES.near;
      copy.append(twin);
      twin.src = image.getAttribute("src") ?? "";
      probe = twin;
      twin.decode().then(
        () => {
          if (probe !== twin) return;
          sharp = "ready";
          swap();
        },
        () => {
          // No sharper car (a decoding error): the light one stays, and nobody asks again.
          if (probe === twin) sharp = "near";
        },
      );
    };
    const sharpen = () => {
      wanted = true;
      if (sharp === "rest") fetchSharp();
      else swap();
    };
    let idle = () => {};

    /* ── the state of the scene ── */
    let speed: Speed = restingSpeed(window.scrollY, performance.now());
    let pan = { x: 0, y: 0 };
    let fit: PhoneFit = NO_FIT;
    let dial = "080";
    let lit = -1;
    /** Opened at a section: the browser's smooth scroll to it is not the visitor's. */
    const anchored = isAnchoredHash(window.location.hash);
    /** While the anchor's scroll runs, from the first frame: the dial stays at rest, the art hidden. */
    let holding = anchored && !motionReduced() && !late;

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
        if (!frame.reduced && frame.y >= LAUNCH_BELOW) sharpen();

        if (holding) speed = restingSpeed(frame.y, frame.now);
        const next = dialFrame(speed, frame.y, frame.now, frame.reduced);
        speed = next.speed;
        put("trails", trails, "opacity", Number(next.trails.toFixed(3)));
        if (next.dial !== dial) {
          next.dial.split("").forEach((digit, i) => {
            // The text node itself: `textContent` would put a new node in its
            // place, and an insertion restyles far more than the digit.
            const node = digits[i]?.firstChild;
            if (node instanceof Text) {
              if (node.data !== digit) node.data = digit;
            } else if (digits[i] && digits[i].textContent !== digit) digits[i].textContent = digit;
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
    /** What the launch became; from here the art follows `data-launch`, and the load's mark is spent. */
    const markLaunch = (state: "go" | "parked" | "late") => {
      root.setAttribute("data-launch", state);
      document.documentElement.removeAttribute(ANCHORED_ATTR);
    };
    let carRun: Animation | null = null;
    let groundRun: Animation | null = null;
    /** The car comes from below the track; `false` when it cannot (reduced motion, no Web Animations). */
    const launch = () => {
      if (motionReduced() || typeof car.animate !== "function") return false;
      markLaunch("go");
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
    const park = () => markLaunch("parked");
    let decided = false;
    let slow = 0;
    let settling: (() => void) | null = null;
    // Left before the car's decode answered (a click on the top, a slow
    // network): nothing animates the detached scene or fetches for another page.
    const decide = () => {
      if (decided) return;
      decided = true;
      if (motionReduced()) return park();
      // The sharper car waits for this one: it never competes with the first paint.
      idle = whenIdle(fetchSharp);
      if (anchored) {
        holding = true;
        settling = afterScroll(() => {
          settling = null;
          holding = false;
          speed = restingSpeed(window.scrollY, performance.now());
          park();
          requestScene();
        });
        return;
      }
      if (window.scrollY >= LAUNCH_BELOW || !launch()) park();
    };
    if (motionReduced()) {
      decided = true;
      park();
    } else if (late) {
      decided = true;
      markLaunch("late");
    } else {
      slow = window.setTimeout(decide, 3000);
      (image?.decode ? image.decode() : Promise.resolve())
        .catch(() => undefined)
        .then(() => {
          window.clearTimeout(slow);
          decide();
        });
    }
    const forget = onReplay(() => void launch());
    stop.current = () => {
      carRun?.cancel();
      groundRun?.cancel();
      settling?.();
      settling = null;
      holding = false;
      park();
    };

    /* ── the airflow, still when the visitor is ── */
    let still = false;
    let lastInput = performance.now();
    let stillTimer = 0;
    const settle = () => {
      stillTimer = 0;
      const quiet = performance.now() - lastInput;
      if (quiet >= STILL_MS) {
        still = true;
        flow.setAttribute("data-still", "");
      } else stillTimer = window.setTimeout(settle, STILL_MS - quiet);
    };
    const wake = () => {
      lastInput = performance.now();
      if (still) {
        still = false;
        flow.removeAttribute("data-still");
      }
      if (!stillTimer) stillTimer = window.setTimeout(settle, STILL_MS);
    };
    const INPUTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    INPUTS.forEach((type) => window.addEventListener(type, wake, { passive: true }));
    wake();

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
      wake();
      requestScene();
    };
    const unsubscribe = subscribeRace(onState);

    return () => {
      decided = true;
      window.clearTimeout(slow);
      scene();
      forget();
      unsubscribe();
      sizes?.disconnect();
      start.removeEventListener("pointermove", onPointer);
      INPUTS.forEach((type) => window.removeEventListener(type, wake));
      window.clearTimeout(stillTimer);
      settling?.();
      idle();
      probe = null;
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
