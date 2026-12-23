"use client";

import { useEffect, useRef } from "react";
import { measure, registerScene, requestScene } from "@/components/n1/motion";
import {
  appOpen,
  foldTransform,
  PACKETS,
  packetDelays,
  packetTrip,
  packetVars,
  PHONE_APP_ATTR,
  PHONE_ATTR,
  PHONE_STAGE_ATTR,
  sameEnds,
  SIGNAL_LINES,
  SIGNAL_MIN_WIDTH,
  signalOpacity,
  signalPath,
  signalSeen,
  signalStartY,
  TALK_MOBILE_MAX,
  talkFold,
  type SignalEnds,
} from "@/lib/n1/talk";
import styles from "./talk.module.css";

/**
 * Where the phone of the projects is (group 5): its stage carries
 * `data-phone-stage` and `data-app`; the phone inside it is `data-phone`,
 * and the row of the phone's tools comes after it.
 */
const STAGE = `#projects [${PHONE_STAGE_ATTR}]`;
const PHONE = `[${PHONE_ATTR}]`;

/** The documentation's place in the section, as laid out: its fold (a transform) is not counted. */
function offsetIn(element: HTMLElement, section: Element) {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  while (node && node !== section) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return node === section ? { x, y } : null;
}

type Measured = { join: number; ends: SignalEnds | null };

/**
 * The two scroll scenes of Talk+, on the motion engine (T1). The
 * documentation unfolds as the section comes in (only `transform`; flat in
 * the server's HTML and with reduced motion). Above 1030 px, three lines
 * carry packets from the phone of the projects down to it: the ends are read
 * on the frames the scroll asks for, and the lines are drawn again only when
 * an end moved (the phone opened an app, a size changed). The packets ride
 * keyframes of `transform` (talk.module.css), which the compositor runs; they
 * exist only while the signal shows (`data-live`), and n1.css pauses them
 * away from the screen and stops them with reduced motion. Without the
 * phone's stage, nothing is drawn.
 */
export function TalkSignal() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const signal = ref.current;
    const section = signal?.closest("section");
    const doc = section?.querySelector<HTMLElement>("[data-talk-doc]");
    if (!signal || !section || !doc) return;
    const paths = [...signal.querySelectorAll("path")];
    const lanes = [...signal.querySelectorAll<HTMLElement>("[data-lane]")];

    let stage: Element | null = null;
    let docAt: { x: number; y: number } | null = null;
    let wired: SignalEnds | null = null;
    let lastFold: string | null = null;
    let lastOpacity = "";
    let lastLive = false;

    // A size changed (the documentation after a filter, the phone): the next frame reads the ends again.
    const sizes = new ResizeObserver(() => {
      docAt = null;
      requestScene();
    });
    const stageWatch = new MutationObserver(() => requestScene());
    sizes.observe(doc);
    // The section is the scene: n1.css pauses the packets by the signal's own `data-scene`, so it follows.
    const nearWatch = new MutationObserver(() => signal.toggleAttribute("data-near", section.hasAttribute("data-near")));
    nearWatch.observe(section, { attributes: true, attributeFilter: ["data-near"] });

    /** The phone's stage, found again when it mounts (the projects load it) or is replaced. */
    const findStage = () => {
      if (stage?.isConnected) return stage;
      if (stage) sizes.unobserve(stage);
      stageWatch.disconnect();
      stage = document.querySelector(STAGE);
      if (stage) {
        sizes.observe(stage);
        stageWatch.observe(stage, { attributes: true, attributeFilter: [PHONE_STAGE_ATTR, PHONE_APP_ATTR] });
      }
      return stage;
    };

    const readEnds = (): SignalEnds | null => {
      const phoneStage = findStage();
      if (!phoneStage) return null;
      docAt ??= offsetIn(doc, section);
      if (!docAt) return null;
      const box = section.getBoundingClientRect();
      const at = phoneStage.getBoundingClientRect();
      if (at.width === 0 && at.height === 0) return null;
      const open = appOpen(phoneStage.getAttribute(PHONE_STAGE_ATTR), phoneStage.getAttribute(PHONE_APP_ATTR));
      const handset = phoneStage.querySelector<HTMLElement>(PHONE)?.offsetHeight ?? null;
      return {
        x0: at.left + at.width / 2 - box.left,
        y0: signalStartY(at, handset, open) - box.top,
        x1: docAt.x + doc.offsetWidth * 0.35,
        y1: docAt.y,
      };
    };

    const wire = (ends: SignalEnds) => {
      wired = ends;
      SIGNAL_LINES.forEach((line, i) => {
        const d = signalPath(ends, line);
        paths[i]?.setAttribute("d", d);
        const lane = lanes[i];
        if (!lane) return;
        const trip = packetTrip(d);
        for (const [name, value] of Object.entries(packetVars(trip))) lane.style.setProperty(name, value);
        const delays = packetDelays(trip.duration, line, trip.packets);
        [...lane.children].forEach((packet, k) => {
          const style = (packet as HTMLElement).style;
          style.display = k < delays.length ? "" : "none";
          if (k < delays.length) style.animationDelay = `${delays[k]}s`;
        });
      });
    };

    const stop = registerScene<Measured>({
      element: section,
      read: ({ vw, vh, reduced }) => {
        const join = measure(section).top;
        // The signal is read only where it can show: wide, moving, the section's top on its way in or just past.
        const ends = vw >= SIGNAL_MIN_WIDTH && !reduced && join < vh && join > -vh ? readEnds() : null;
        return { join, ends };
      },
      write: ({ join, ends }, { vh, vw, reduced }) => {
        const fold = talkFold(join, vh, reduced);
        const transform = foldTransform(fold, vw <= TALK_MOBILE_MAX);
        if (transform !== lastFold) {
          doc.style.transform = transform;
          doc.style.willChange = transform ? "transform" : "";
          lastFold = transform;
        }
        if (ends && !(wired && sameEnds(wired, ends))) wire(ends);
        const opacity = ends ? signalOpacity(join, vh, reduced) : 0;
        const live = !!ends && opacity > 0 && signalSeen(ends, join, vh);
        if (live !== lastLive) {
          signal.toggleAttribute("data-live", live);
          lastLive = live;
        }
        const value = String(live ? opacity : 0);
        if (value !== lastOpacity) {
          signal.style.opacity = value;
          lastOpacity = value;
        }
      },
    });

    return () => {
      stop();
      sizes.disconnect();
      stageWatch.disconnect();
      nearWatch.disconnect();
      doc.style.transform = "";
      doc.style.willChange = "";
    };
  }, []);

  return (
    <div ref={ref} className={styles.signal} aria-hidden="true" data-scene="">
      <svg className={styles.wires} fill="none" focusable="false">
        {SIGNAL_LINES.map((line) => (
          <path key={line} className={line ? styles.wireSide : styles.wire} />
        ))}
      </svg>
      {SIGNAL_LINES.map((line) => (
        <div key={line} className={styles.lane} data-lane={line}>
          {Array.from({ length: PACKETS }, (_, k) => (
            <i key={k} className={styles.packet} />
          ))}
        </div>
      ))}
    </div>
  );
}
