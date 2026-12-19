"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { IconButton } from "@/components/n1/kit/button";
import { Chip } from "@/components/n1/kit/chip";
import { Icon } from "@/components/n1/kit/icon";
import { measure, registerScene, requestScene, useReducedMotion } from "@/components/n1/motion";
import { approach } from "@/lib/n1/motion/math";
import {
  IRIS_OPEN,
  flightFrame,
  flightInView,
  flightSweep,
  flightTransforms,
  kickerLift,
  scrolledScene,
  stepScene,
} from "@/lib/n1/scenes/flight";
import styles from "./flight.module.css";

export type FlightScene = { name: string; title: string; body: string };

export type FlightLabels = {
  scenes: string;
  previous: string;
  next: string;
  languages: { label: string; items: readonly { name: string; level: string }[] };
  failover: {
    label: string;
    primary: string;
    replica: string;
    on: string;
    off: string;
    standby: string;
    simulate: string;
    restore: string;
  };
};

/** How fast the iris finishes opening once the visitor took over (per 60 Hz frame). */
const SETTLE = 0.11;

/**
 * The flight (spec `site-home`, "Como trabalho"; T10). The section's frame is
 * pinned while the section scrolls; this paints over it the four scenes, the
 * four panels and the controls.
 *
 * Until the visitor chooses a scene, the scroll drives it: the camera dives
 * into the F1 cockpit while the flight deck opens from the centre in an iris,
 * with the sun and the horizon, and the panel goes from the first scene to the
 * second (and back, scrolling up) without being announced. The first choice
 * of a step or an arrow ends that until the page is reloaded: from then on
 * each scene is a still picture that fades in, and the panel the visitor
 * chose is read out. With reduced motion the section is not pinned
 * (flight.module.css) and it is that way from the start.
 *
 * The frames only write `transform` and `opacity`, through the motion engine,
 * and only near the screen; the pictures come from the server (`pictures`).
 */
export function Flight({
  scenes,
  labels,
  pictures,
}: {
  scenes: readonly FlightScene[];
  labels: FlightLabels;
  pictures: readonly ReactNode[];
}) {
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [manual, setManual] = useState(false);
  const [said, setSaid] = useState("");
  const rest = manual || reduced;

  const sight = useRef<HTMLDivElement>(null);
  const cockpit = useRef<HTMLDivElement>(null);
  const iris = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const rim = useRef<HTMLDivElement>(null);
  const sun = useRef<HTMLDivElement>(null);
  const horizon = useRef<HTMLDivElement>(null);
  const panels = useRef<HTMLDivElement>(null);

  /* What the scene reads from React without registering again. */
  const now = useRef({ index: 0, rest: false });
  useEffect(() => {
    now.current = { index, rest };
    requestScene();
  }, [index, rest]);

  /* The scroll: the dive, the iris, the sun, the horizon and the switch between the first two scenes. */
  useEffect(() => {
    const frame = sight.current?.parentElement;
    const section = frame?.closest("section");
    const layers = {
      cockpit: cockpit.current,
      iris: iris.current,
      deck: deck.current,
      rim: rim.current,
      sun: sun.current,
      horizon: horizon.current,
    };
    if (!frame || !section || Object.values(layers).some((layer) => !layer)) return;
    const { cockpit: dive, iris: lens, deck: inside, rim: edge, sun: light, horizon: level } = layers as {
      [K in keyof typeof layers]: HTMLDivElement;
    };
    let painted: number | null = null;
    let top = 0;
    /* The iris as last painted, so the visitor's choice opens it the rest of the way. */
    const open = { iris: IRIS_OPEN, deck: 1 };
    const paintIris = () => {
      lens.style.transform = `scale(${open.iris})`;
      inside.style.transform = `scale(${open.deck / open.iris})`;
    };

    return registerScene({
      element: section,
      read: () => ({ box: measure(section), height: measure(frame).height }),
      write: ({ box, height }, context) => {
        /* A frame taller than the screen stays pinned by its bottom, so nothing of it is out of reach. */
        const stick = context.reduced ? 0 : Math.min(0, Math.round(context.vh - height));
        if (stick !== top) {
          top = stick;
          // A custom property, as every write of a frame (AGENTS.md, "Motion");
          // the CSS reads it as the sticky offset, and it only changes with a size.
          if (stick) frame.style.setProperty("--stick", `${stick}px`);
          else frame.style.removeProperty("--stick");
        }

        if (now.current.rest) {
          if (painted !== null) {
            painted = null;
            for (const layer of [dive, lens, edge, light, level]) layer.style.removeProperty("opacity");
            dive.style.removeProperty("transform");
            level.style.removeProperty("transform");
          }
          if (context.reduced || (IRIS_OPEN - open.iris < 0.002 && open.deck - 1 < 0.001)) {
            open.iris = IRIS_OPEN;
            open.deck = 1;
            lens.style.removeProperty("transform");
            inside.style.removeProperty("transform");
            return;
          }
          open.iris = approach(open.iris, IRIS_OPEN, SETTLE, context.dt);
          open.deck = approach(open.deck, 1, SETTLE, context.dt);
          paintIris();
          return true;
        }

        if (!flightInView(box, context.vh)) return;
        const sweep = flightSweep(box, box.height - height, context.vh);
        if (sweep === painted) return;
        painted = sweep;
        const shot = flightFrame(sweep);
        const transforms = flightTransforms(shot);
        dive.style.transform = transforms.cockpit;
        lens.style.transform = transforms.iris;
        lens.style.opacity = `${shot.irisOpacity}`;
        inside.style.transform = transforms.deck;
        edge.style.opacity = `${shot.rim}`;
        light.style.opacity = `${shot.sun}`;
        level.style.transform = transforms.horizon;
        level.style.opacity = `${shot.horizon}`;
        open.iris = shot.iris;
        open.deck = shot.deck;
        const next = scrolledScene({ index: now.current.index, sweep, manual: false, reduced: false });
        if (next !== null) {
          now.current.index = next;
          setIndex(next);
        }
      },
    });
  }, []);

  /* The kicker sits on the panel shown: every panel is centred in a box the height of the tallest. */
  useEffect(() => {
    const box = panels.current;
    const frame = box?.parentElement;
    if (!box || !frame || typeof ResizeObserver === "undefined") return;
    let first = true;
    const place = () => {
      const shown = box.children[index] as HTMLElement | undefined;
      if (!shown) return;
      frame.style.setProperty("--lift", `${kickerLift(box.offsetHeight, shown.offsetHeight)}px`);
      if (first) {
        first = false;
        requestAnimationFrame(() => frame.style.setProperty("--lift-time", "640ms"));
      }
    };
    const sizes = new ResizeObserver(place);
    sizes.observe(box);
    for (const panel of box.children) sizes.observe(panel);
    return () => sizes.disconnect();
  }, [index]);

  const choose = (next: number) => {
    setManual(true);
    if (next === index) return;
    now.current.index = next;
    setIndex(next);
    const scene = scenes[next];
    const extra =
      next === 2 ? ` ${labels.languages.items.map((language) => `${language.name} ${language.level}`).join(", ")}.` : "";
    setSaid(`${scene.title} ${scene.body}${extra}`);
  };

  return (
    <>
      {/* The scene shown is `data-shot`: `data-scene` is the motion engine's
          mark of a section whose CSS loops pause away from the screen, and
          here it would hold the sun and the lights still for good. */}
      <div
        ref={sight}
        className={styles.sight}
        data-shot={index}
        data-mode={rest ? "rest" : "flight"}
        aria-hidden="true"
      >
        <div ref={cockpit} className={clsx(styles.layer, styles.cockpit)}>
          {pictures[0]}
        </div>
        <div ref={iris} className={styles.iris}>
          <div ref={deck} className={styles.deck}>
            {pictures[1]}
          </div>
          <div ref={rim} className={styles.rim} />
        </div>
        <div className={clsx(styles.layer, styles.still)} data-still="2">
          {pictures[2]}
        </div>
        <div className={clsx(styles.layer, styles.still)} data-still="3">
          {pictures[3]}
        </div>
        <div ref={sun} className={styles.sun} />
        <div className={styles.instrument} />
        <div className={styles.gradient} />
        <div ref={horizon} className={styles.horizon}>
          <i />
          <b />
          <i />
        </div>
      </div>

      <div ref={panels} className={styles.panels} data-enter="">
        {scenes.map((scene, i) => (
          <div key={scene.name} className={styles.panel} data-shown={i === index ? "" : undefined}>
            <h3 className={clsx("display", styles.title)}>{scene.title}</h3>
            <p className={clsx("body", styles.body)}>{scene.body}</p>
            {i === 2 && <Languages labels={labels.languages} />}
            {i === 3 && <Failover labels={labels.failover} ready={hydrated} />}
          </div>
        ))}
      </div>

      <div className={styles.nav} data-ready={hydrated ? "" : undefined}>
        <div role="group" aria-label={labels.scenes} className={styles.steps}>
          {scenes.map((scene, i) => (
            <Chip key={scene.name} className={styles.step} pressed={i === index} onClick={() => choose(i)}>
              {/* The number is the order the group already gives: the name is the scene's alone. */}
              <small aria-hidden="true">{String(i + 1).padStart(2, "0")}</small>
              {scene.name}
            </Chip>
          ))}
        </div>
        <div className={styles.arrows}>
          <IconButton icon="left" label={labels.previous} onClick={() => choose(stepScene(index, -1))} />
          <IconButton icon="right" label={labels.next} onClick={() => choose(stepScene(index, 1))} />
        </div>
      </div>
      <p className={styles.said} aria-live="polite">
        {said}
      </p>
    </>
  );
}

/** Marco's languages, in the leadership scene. */
function Languages({ labels }: { labels: FlightLabels["languages"] }) {
  return (
    <p className={styles.languages}>
      <span className={styles.said}>{labels.label}: </span>
      {labels.items.map((language, i) => (
        <span key={language.name}>
          {i > 0 && " · "}
          <b>{language.name}</b> {language.level}
        </span>
      ))}
    </p>
  );
}

/** The resilience scene's outage: the primary goes off and the replica takes over, until it is restored. */
function Failover({ labels, ready }: { labels: FlightLabels["failover"]; ready: boolean }) {
  const [failing, setFailing] = useState(false);
  return (
    <div role="group" aria-label={labels.label} className={styles.failover} data-ready={ready ? "" : undefined}>
      <p role="status" className={styles.replica} data-failing={failing ? "" : undefined}>
        <span>
          {labels.primary} · {failing ? labels.off : labels.on}
        </span>{" "}
        <Icon name="right" />{" "}
        <span>
          {labels.replica} · {failing ? labels.on : labels.standby}
        </span>
      </p>
      <Chip className={styles.outage} data-failing={failing ? "" : undefined} onClick={() => setFailing(!failing)}>
        {failing ? labels.restore : labels.simulate}
      </Chip>
    </div>
  );
}
