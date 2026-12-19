"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { n1SectionLink } from "@/components/n1/chrome/links";
import { loadPart } from "@/components/n1/chrome/load-part";
import { useHydrated } from "@/components/n1/chrome/hydrated";
import { Icon } from "@/components/n1/kit/icon";
import { motionReduced, useReducedMotion } from "@/components/n1/kit/motion-preference";
import { measure, requestScene, useScene } from "@/components/n1/motion";
import { approach } from "@/lib/n1/motion/math";
import { NOTIFYING_APP, PHONE_APPS, type AppKey, type PhoneStage } from "@/lib/n1/phone/apps";
import {
  STILL_POSE,
  WEDGE_DEPTH,
  WEDGE_LIFT,
  garageFrame,
  phonePose,
  phoneTransform,
  pointerTilt,
  wedgeDepth,
} from "@/lib/n1/phone/motion";
import type { DemoMedia } from "@/components/n1/phone/demos/types";
import { demos, keepFieldsStill, keepScroll, loadDemo, loadViewer, prefetchDemo, prefetchViewer } from "@/components/n1/phone/parts";
import device from "@/components/n1/phone/phone.module.css";
import { usePhoneClock } from "@/components/n1/phone/use-phone-clock";
import type { ViewerProps } from "@/components/n1/phone/viewer";
import styles from "./garage.module.css";

/*
 * The garage on the page (T7, spec "Garagem de projetos", "Demonstrações no
 * telefone"): the list of the apps, the phone and the panel of the case. The
 * server renders all three readable and still (src/components/n1/sections/
 * garage/projects.tsx); here they answer.
 *
 * - The phone's stage says what it shows to the rest of the page, Talk+'s
 *   signal included: `data-phone-stage` (home | app | expanded) and `data-app`,
 *   and the phone inside it is `data-phone` (the row of its tools comes after).
 * - A demo is downloaded when the projects near the screen, when an app is
 *   pointed at, touched or focused, and at the latest when it is opened
 *   (`loadPart`: a failure says so, and the phone stays on its home screen).
 * - A demo lives in one element, outside React's place for it (a portal), so
 *   the same element moves into the expanded window and back with everything
 *   the visitor did; opening an app again starts it over.
 * - One scene paints the section's diagonal, the lift of the text beside it
 *   and the phone's turn, from the scroll and the pointer, only `transform`.
 */

export type GarageApp = {
  key: AppKey;
  name: string;
  type: string;
  /** The app's icon (a server picture). */
  icon: ReactNode;
  /** The project's page, when it is published. */
  href: string | null;
  /** What the list says without JavaScript: the role, the work, the technologies. */
  details: ReactNode;
  /** The case panel, while the app is open. */
  panel: ReactNode;
};

export type GarageWords = {
  list: string;
  phone: string;
  homeScreen: string;
  expand: string;
  /** "{name} demo". */
  demo: string;
  notification: string;
  talk: string;
  close: string;
  copied: string;
};

type Props = {
  lang: string;
  apps: readonly GarageApp[];
  words: GarageWords;
  /** The paragraph under the title. */
  body: ReactNode;
  /** The panel while no app is open. */
  start: ReactNode;
  /** The lock screen's art (a server picture). */
  wallpaper: ReactNode;
  media: DemoMedia;
};

const CLOSE_MS = 340;
const SWIPE = 24;
const PHONE_WIDTH = 760;
const FOCUSABLE = "a[href], :is(button, input, select, textarea):not(:disabled), summary, [tabindex]";

const hoverPointer = () => typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

/** The screen's own element, made once: the place every demo is rendered into. */
function useDemoElement() {
  const [element] = useState(() => {
    if (typeof document === "undefined") return null;
    const made = document.createElement("div");
    made.className = device.demo;
    return made;
  });
  return element;
}

export function Garage({ lang, apps, words, body, start, wallpaper, media }: Props) {
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const { time, date } = usePhoneClock(lang);

  /** The app open, or none: the home screen. */
  const [open, setOpen] = useState<AppKey | null>(null);
  /** The demo on the screen, which stays while the screen closes over it. */
  const [shown, setShown] = useState<AppKey | null>(null);
  /** Each opening starts the demo over. */
  const [run, setRun] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [Viewer, setViewer] = useState<ComponentType<ViewerProps> | null>(null);
  /** Where the window is rendered: the page's root, outside the paper. */
  const [page, setPage] = useState<HTMLElement | null>(null);

  const demoElement = useDemoElement();
  const stage = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const wedge = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement | null>(null);
  const icons = useRef<Partial<Record<AppKey, HTMLButtonElement | null>>>({});
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const request = useRef(0);
  const focusDemo = useRef(false);
  const focusIcon = useRef<AppKey | null>(null);
  const swipe = useRef<number | null>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const tilt = useRef({ x: 0, y: 0, target: { x: 0, y: 0 } });
  /** The phone's box as laid out, before its turn: read once per pointer visit, again after a scroll. */
  const tiltBox = useRef<{ left: number; top: number; width: number; height: number } | null>(null);

  const phoneStage: PhoneStage = expanded ? "expanded" : open ? "app" : "home";
  const showing = open ?? shown;

  // The demo's element sits in the phone's screen, unless the window has it.
  useLayoutEffect(() => {
    if (demoElement && screen.current && !demoElement.parentNode) screen.current.append(demoElement);
  });

  useLayoutEffect(() => {
    section.current = stage.current?.closest("section") ?? null;
  }, []);

  useEffect(() => {
    if (!demoElement) return;
    const scroll = keepScroll(demoElement);
    const fields = keepFieldsStill(demoElement);
    return () => {
      scroll();
      fields();
    };
  }, [demoElement]);

  // Near the projects: the demos and the window come ahead of the first click.
  useEffect(() => {
    const element = section.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        for (const app of apps) prefetchDemo(app.key);
        prefetchViewer();
      },
      { rootMargin: "50% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [apps]);

  useEffect(() => () => clearTimeout(closing.current), []);

  // The focus after the screen changed: into the app opened by the keyboard,
  // or back to the icon of the app that closed.
  useEffect(() => {
    if (focusDemo.current && open) {
      focusDemo.current = false;
      root.current?.focus({ preventScroll: true });
    }
    if (focusIcon.current && !open) {
      icons.current[focusIcon.current]?.focus({ preventScroll: true });
      focusIcon.current = null;
    }
  }, [open, run]);

  /**
   * Puts the phone and its tools where the visitor sees them whole, between
   * the header and the bottom, as an app opens. On a phone it always centres
   * them; wider, only when they are cut.
   */
  const bringIntoView = () => {
    const phone = wrap.current?.getBoundingClientRect();
    const tools = stage.current?.lastElementChild?.getBoundingClientRect();
    if (!phone || !tools) return;
    const head = document.querySelector("header.n1-island")?.getBoundingClientRect().height ?? 64;
    const height = tools.bottom - phone.top;
    const cut = phone.top < head || tools.bottom > window.innerHeight - 8;
    if (window.innerWidth > PHONE_WIDTH && !cut) return;
    const top = phone.top + window.scrollY - head - Math.max(8, (window.innerHeight - head - height) / 2);
    window.scrollTo({ top, behavior: motionReduced() ? "instant" : "smooth" });
  };

  const openApp = async (key: AppKey, keyboard: boolean) => {
    const serial = ++request.current;
    if (!(await loadDemo(key))) return;
    if (serial !== request.current) return;
    clearTimeout(closing.current);
    focusDemo.current = keyboard;
    setOpen(key);
    setShown(key);
    setRun((count) => count + 1);
    bringIntoView();
  };

  const goHome = useCallback(
    (keyboard: boolean) => {
      if (!open) return;
      request.current++;
      const active = document.activeElement;
      const inside = !!active && (!!stage.current?.contains(active) || !!demoElement?.contains(active));
      if (keyboard || inside || active === document.body) focusIcon.current = open;
      setOpen(null);
      clearTimeout(closing.current);
      closing.current = setTimeout(() => setShown(null), motionReduced() ? 0 : CLOSE_MS);
    },
    [open, demoElement],
  );

  const restart = useCallback(() => {
    focusDemo.current = !!root.current?.contains(document.activeElement);
    setRun((count) => count + 1);
  }, []);

  const expand = async () => {
    if (!open) return;
    if (!Viewer || !page) {
      const serial = request.current;
      const part = Viewer ? null : await loadPart(loadViewer);
      if ((!Viewer && !part) || serial !== request.current) return;
      // The window mounts closed and opens on the next commit: one born open
      // loses its hold on the page when React mounts it twice (StrictMode, kit
      // Dialog). It belongs to the page, not to the paper of this section: its
      // colours are the dark surface's, as every other window's.
      flushSync(() => {
        setPage(stage.current?.closest<HTMLElement>(".n1-root") ?? document.body);
        if (part) setViewer(() => part.default);
      });
    }
    // The window gives the focus back to what had it when it opened. A click
    // does not focus a button in Safari or Firefox on macOS, so the focus
    // could still be in the demo, which goes into the window and back.
    expandButton.current?.focus({ preventScroll: true });
    setExpanded(true);
  };

  const onPhoneKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape" || !open || expanded) return;
    event.preventDefault();
    goHome(true);
  };

  // Inside the window, the demo is the window's last part: past its last
  // control the focus goes round to the window's first, as the kit's
  // windows do (the demo is rendered here, so their own handler never sees it).
  const onDemoKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || !expanded) return;
    const dialog = root.current?.closest("dialog");
    const active = document.activeElement;
    if (!dialog || !active) return;
    const stops = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (element) => element.tabIndex >= 0 && (element.checkVisibility?.() ?? true),
    );
    const ahead = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
    if (stops.some((stop) => active.compareDocumentPosition(stop) & ahead)) return;
    event.preventDefault();
    stops.at(event.shiftKey ? -1 : 0)?.focus();
  };

  // The swipe up from the bar at the foot of the screen.
  const onLineDown = (event: PointerEvent<HTMLButtonElement>) => {
    swipe.current = event.clientY;
  };
  const onLineUp = (event: PointerEvent<HTMLButtonElement>) => {
    const from = swipe.current;
    swipe.current = null;
    if (from !== null && from - event.clientY > SWIPE) goHome(false);
  };

  /**
   * The tilt follows the pointer over the phone as it is laid out, not as it
   * is turned: the stage is never transformed, and the phone's offsets in it
   * ignore its own transform. Read on the first move over the phone and again
   * after a scroll (the stage is sticky between 761 and 1030 px, so the
   * engine's cached `measure` would not follow it), never per move or frame.
   */
  const forgetTiltBox = useCallback(() => {
    tiltBox.current = null;
  }, []);
  useEffect(() => () => window.removeEventListener("scroll", forgetTiltBox), [forgetTiltBox]);
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const phone = wrap.current;
    if (event.pointerType !== "mouse" || !hoverPointer() || !phone || !stage.current) return;
    if (!tiltBox.current) {
      const box = stage.current.getBoundingClientRect();
      tiltBox.current = { left: box.left + phone.offsetLeft, top: box.top + phone.offsetTop, width: phone.offsetWidth, height: phone.offsetHeight };
      window.addEventListener("scroll", forgetTiltBox, { passive: true });
    }
    tilt.current.target = pointerTilt(event.clientX, event.clientY, tiltBox.current);
    requestScene();
  };
  const onPointerLeave = () => {
    window.removeEventListener("scroll", forgetTiltBox);
    tiltBox.current = null;
    tilt.current.target = { x: 0, y: 0 };
    requestScene();
  };

  useScene(section, {
    read: () => (section.current ? measure(section.current) : null),
    write: (box, frame) => {
      if (!box) return;
      const passage = garageFrame(box.top, box.bottom, frame.vh);
      const depth = wedgeDepth(passage, frame.vw, frame.reduced);
      if (wedge.current) wedge.current.style.transform = depth > 0.001 ? `scaleY(${depth.toFixed(4)})` : "";
      const lift = depth * WEDGE_DEPTH * frame.vh * WEDGE_LIFT;
      const frameElement = stage.current?.parentElement;
      frameElement?.querySelectorAll<HTMLElement>(":scope > p, :scope > h2, :scope > [data-lift]").forEach((element) => {
        element.style.translate = lift > 0.1 ? `0 ${lift.toFixed(1)}px` : "";
      });

      const state = tilt.current;
      const target = frame.reduced || open ? { x: 0, y: 0 } : state.target;
      state.x = approach(state.x, target.x, 0.12, frame.dt);
      state.y = approach(state.y, target.y, 0.12, frame.dt);
      const settled = Math.abs(state.x - target.x) < 0.02 && Math.abs(state.y - target.y) < 0.02;
      if (settled) {
        state.x = target.x;
        state.y = target.y;
      }
      const pose = frame.reduced ? STILL_POSE : phonePose(passage);
      if (wrap.current) wrap.current.style.transform = phoneTransform(pose, frame.reduced ? undefined : state);
      return !settled;
    },
  });

  // Opening or closing an app changes the phone's tilt: one more frame.
  useEffect(() => requestScene(), [open, reduced]);

  const Demo = showing ? demos[showing] : undefined;
  const showingApp = showing ? PHONE_APPS[showing] : null;
  const label = (key: AppKey) => words.demo.replace("{name}", PHONE_APPS[key].name);
  const panel = apps.find((app) => app.key === open)?.panel;

  return (
    <>
      <div ref={wedge} className={styles.wedge} aria-hidden="true">
        <i />
        <i />
      </div>

      <div className={styles.copy} data-lift="">
        {body}
        <ul className={styles.list} aria-label={words.list}>
          {apps.map((app) => {
            const content = (
              <>
                <span className={styles.listIcon}>{app.icon}</span>
                <span className={styles.listName}>
                  <b>{app.name}</b>
                  <small>{app.type}</small>
                </span>
                <Icon name="chev" />
              </>
            );
            return (
              <li key={app.key}>
                {hydrated ? (
                  <button
                    type="button"
                    className={styles.listItem}
                    aria-pressed={open === app.key}
                    onClick={(event) => void openApp(app.key, event.detail === 0)}
                    onPointerEnter={() => prefetchDemo(app.key)}
                    onPointerDown={() => prefetchDemo(app.key)}
                    onFocus={() => prefetchDemo(app.key)}
                  >
                    {content}
                  </button>
                ) : app.href ? (
                  <a className={styles.listItem} href={app.href}>
                    {content}
                  </a>
                ) : (
                  <span className={styles.listItem}>{content}</span>
                )}
                <noscript>{app.details}</noscript>
              </li>
            );
          })}
        </ul>
        <Link className={styles.talk} {...n1SectionLink(lang, "talk")}>
          <Icon name="braces" />
          <span>{words.talk}</span>
          <Icon name="down" />
        </Link>
      </div>

      <div ref={stage} className={styles.stage} data-phone-stage={phoneStage} data-app={open ?? undefined}>
        <div
          ref={wrap}
          className={device.wrap}
          data-phone=""
          onKeyDown={onPhoneKey}
          onPointerMove={onPointerMove}
          onPointerLeave={onPointerLeave}
        >
          <div className={device.phone} role="group" aria-label={words.phone}>
            <i className={device.key} aria-hidden="true" />
            <i className={device.key} aria-hidden="true" />
            <i className={device.key} aria-hidden="true" />
            <i className={device.key} aria-hidden="true" />
            <div className={device.glass}>
              <div className={device.springboard} inert={!!open}>
                <div className={device.wallpaper} aria-hidden="true">
                  {wallpaper}
                </div>
                <div className={device.lock} aria-hidden="true">
                  <p>{date}</p>
                  <p className={device.hour}>{time}</p>
                </div>
                <div className={device.dock}>
                  {apps.map((app) =>
                    hydrated ? (
                      <button
                        key={app.key}
                        ref={(element) => {
                          icons.current[app.key] = element;
                        }}
                        type="button"
                        onClick={(event) => void openApp(app.key, event.detail === 0)}
                        onPointerEnter={() => prefetchDemo(app.key)}
                        onPointerDown={() => prefetchDemo(app.key)}
                        onFocus={() => prefetchDemo(app.key)}
                      >
                        {app.icon}
                        <span>{app.name}</span>
                      </button>
                    ) : (
                      <span key={app.key}>
                        {app.icon}
                        <span>{app.name}</span>
                      </span>
                    ),
                  )}
                </div>
                {(() => {
                  const app = apps.find((item) => item.key === NOTIFYING_APP);
                  if (!app) return null;
                  const content = (
                    <>
                      {app.icon}
                      <span>
                        <b>{app.name}</b>
                        <small>{words.notification}</small>
                      </span>
                      <Icon name="chev" />
                    </>
                  );
                  return hydrated ? (
                    <button
                      type="button"
                      className={device.live}
                      onClick={(event) => void openApp(app.key, event.detail === 0)}
                      onPointerEnter={() => prefetchDemo(app.key)}
                      onPointerDown={() => prefetchDemo(app.key)}
                      onFocus={() => prefetchDemo(app.key)}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className={device.live}>{content}</div>
                  );
                })()}
              </div>
              <div
                ref={screen}
                className={device.screen}
                inert={!open}
                data-open={open ? "" : undefined}
                style={showingApp ? ({ transformOrigin: showingApp.origin } as CSSProperties) : undefined}
              />
              <div className={device.status} aria-hidden="true">
                <span>{time}</span>
                <i className={device.island} />
                <span className={device.signal}>
                  <Icon name="signal" />
                  <Icon name="wifi" />
                  <Icon name="battery" />
                </span>
              </div>
              {/* The gesture bar, for the pointer: a click or a swipe up. The
                  keyboard and a screen reader have "Home screen" below. */}
              <button
                type="button"
                className={device.homeLine}
                tabIndex={-1}
                aria-hidden="true"
                data-home-line=""
                disabled={!open}
                onClick={() => goHome(false)}
                onPointerDown={onLineDown}
                onPointerUp={onLineUp}
              />
            </div>
          </div>
          {hydrated &&
            demoElement &&
            createPortal(
              showing && Demo && showingApp ? (
                <div
                  ref={root}
                  className={device.demoRoot}
                  role="group"
                  aria-label={label(showing)}
                  tabIndex={-1}
                  data-demo-root=""
                  onKeyDown={onDemoKey}
                >
                  <div lang={showingApp.lang} className={device.demoLang}>
                    <Demo key={run} media={media} copied={words.copied} restart={restart} />
                  </div>
                </div>
              ) : null,
              demoElement,
            )}
        </div>
        <div className={styles.tools}>
          <button type="button" disabled={!open} onClick={(event) => goHome(event.detail === 0)}>
            <Icon name="home" />
            <span>{words.homeScreen}</span>
          </button>
          <button ref={expandButton} type="button" disabled={!open} aria-haspopup="dialog" onClick={() => void expand()}>
            <Icon name="zoom" />
            <span>{words.expand}</span>
          </button>
        </div>
      </div>

      <aside className={styles.case} aria-live="polite" data-start={open ? undefined : ""}>
        <div key={open ?? "start"} className={styles.casePanel}>
          {panel ?? start}
        </div>
      </aside>

      {Viewer &&
        demoElement &&
        showing &&
        page &&
        createPortal(
          <Viewer
            open={expanded}
            onClose={() => setExpanded(false)}
            title={PHONE_APPS[showing].name}
            closeLabel={words.close}
            demo={demoElement}
            phone={screen}
          />,
          page,
        )}
    </>
  );
}
