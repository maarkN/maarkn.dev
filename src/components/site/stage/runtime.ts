/**
 * The stage's frame loop (docs/design/projecao.md), downloaded once the page
 * is idle: one loop for the projection, the guide line, the tags and the
 * shards. It reads the markers of the section being read and its neighbours,
 * and writes only to decoration: nothing here takes the focus or speaks, and
 * the tags a visitor reaches are the ones the server rendered.
 *
 * `moving` is false with reduced motion: then the guide line is drawn whole,
 * tags reach the rail without flying, and nothing moves.
 */
import { decode, flight, guide, lead, type Rect } from "@/lib/projection/choreography";
import { isFound } from "@/lib/site/discovery";
import { LEGACY_SECTIONS as SECTIONS, type LegacySectionKey as SectionKey } from "@/lib/site/pages";
import { onRail, railNow, type RailState } from "@/components/site/rail-state";
import type { Projection } from "./projection";

const FLIGHT_MS = 760;
const DECODE_MS = 520;
/** How long the guide line draws, then the frame of the tag, before its text decodes. */
const DECODE_DELAY_MS = 620;

type Flight = { clone: HTMLElement; from: Rect; ceiling: number; started: number; to: () => Rect | null; landing: HTMLElement | null };
type Decoding = { label: HTMLElement; overlay: HTMLElement; text: string; started: number };

const boxOf = (element: Element): Rect => {
  const r = element.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
};
const shown = (element: Element | null): element is HTMLElement =>
  !!element && (element as HTMLElement).checkVisibility?.({ opacityProperty: false, visibilityProperty: false }) !== false && element.getClientRects().length > 0;
const path = (points: { x: number; y: number }[]) => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
const onScreen = (r: Rect) => r.y + r.height > 0 && r.y < window.innerHeight && r.width > 0;

export function run(root: HTMLElement, { moving, projection }: { moving: boolean; projection: boolean }): () => void {
  const main = (root.closest("main") as HTMLElement | null) ?? document.body;
  const svg = root.querySelector<SVGSVGElement>("[data-stage-lines]")!;
  const guideLine = svg.querySelector<SVGPathElement>("[data-guide]")!;
  const guideMark = svg.querySelector<SVGGElement>("[data-guide-mark]")!;
  const ring = svg.querySelector<SVGGElement>("[data-ring]")!;
  const leads = [...svg.querySelectorAll<SVGPathElement>("[data-lead]")];
  const slotOf = (section: string) => main.querySelector<HTMLElement>(`[data-tag-slot="${section}"]`);
  const projectionOf = (section: string) => main.querySelector<HTMLElement>(`[data-projection-slot="${section}"]`);
  const railItem = (section: SectionKey) => {
    const rail = document.querySelector<HTMLElement>(`nav li[data-section="${section}"] > a`);
    if (shown(rail)) return rail;
    const mark = document.querySelector<HTMLElement>(`summary [data-section="${section}"]`);
    return shown(mark) ? mark : null;
  };

  /**
   * The markers by section ("opening" for the opening), read once: a frame
   * measures only those of the section being read and its neighbours.
   */
  type Group = { reading: HTMLElement[]; shards: HTMLElement[] };
  const groups = new Map<string, Group>();
  const index = () => {
    groups.clear();
    const add = (element: HTMLElement, key: "reading" | "shards") => {
      const id = element.closest("section")?.id || "opening";
      if (!groups.has(id)) groups.set(id, { reading: [], shards: [] });
      groups.get(id)![key].push(element);
    };
    for (const element of main.querySelectorAll<HTMLElement>("[data-reading]")) add(element, "reading");
    for (const element of main.querySelectorAll<HTMLElement>("[data-shard]")) add(element, "shards");
  };
  index();
  const ORDER = ["opening", ...SECTIONS];
  const around = (): Group[] => {
    const at = ORDER.indexOf(railNow().current ?? "opening");
    return ORDER.slice(Math.max(0, at - 1), at + 2).flatMap((id) => groups.get(id) ?? []);
  };
  const figures = [...main.querySelectorAll<HTMLElement>("[data-figure]")];

  let engine: Projection | null = null;
  let frame = 0;
  let last = 0;
  let lastScroll = { y: window.scrollY, at: performance.now(), speed: 0 };
  let settleUntil = 0;
  let paused = document.visibilityState === "hidden";
  let stopped = false;
  let here: SectionKey | null = null;
  const flights = new Set<Flight>();
  const decodings = new Set<Decoding>();
  let drawnFor: SectionKey | null = null;

  /* ── the tags ───────────────────────────────────────────────────────── */

  /** The section `section` starts being read: guide line, frame and text, in that order. */
  const assemble = (section: SectionKey) => {
    const slot = slotOf(section);
    const tag = slot?.querySelector<HTMLElement>("a");
    const label = tag?.querySelector<HTMLElement>(":scope > span:not([aria-hidden])") ?? null;
    if (!slot || !tag || !label || !moving) return;
    slot.removeAttribute("data-assembling");
    void slot.offsetWidth; // a fresh start for the animations
    slot.setAttribute("data-assembling", "");
    for (const p of tag.querySelectorAll("svg path")) p.setAttribute("pathLength", "1");
    const overlay = document.createElement("span");
    overlay.setAttribute("aria-hidden", "true");
    overlay.dataset.decode = "";
    tag.append(overlay);
    // The text stays where it is, for whoever reads it; only its ink waits for the decoding.
    label.style.color = "transparent";
    decodings.add({ label, overlay, text: label.textContent ?? "", started: performance.now() + DECODE_DELAY_MS });
    guideLine.removeAttribute("data-drawn");
    drawnFor = null;
  };

  /** Done assembling: the frame and the text as the server drew them. */
  const settle = (section: string) => {
    const slot = slotOf(section);
    if (!slot) return;
    slot.removeAttribute("data-assembling");
    for (const p of slot.querySelectorAll("svg path")) p.removeAttribute("pathLength");
    for (const d of decodings) {
      if (!slot.contains(d.overlay)) continue;
      d.overlay.remove();
      d.label.style.color = "";
      decodings.delete(d);
    }
  };

  /**
   * The section was left behind: its tag flies from where it is to its place
   * in the rail. Scrolled past the top of the window, it comes back in at the
   * edge it left by.
   */
  const lift = (section: SectionKey) => {
    const tag = slotOf(section)?.querySelector<HTMLElement>("a");
    const landing = document.querySelector<HTMLElement>(`nav li[data-section="${section}"]`);
    if (!tag || !moving || !railItem(section)) {
      blink(section);
      return;
    }
    const box = boxOf(tag);
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--site-top")) || 0;
    const from = { ...box, y: Math.min(Math.max(box.y, top + 8), window.innerHeight - box.height - 8) };
    const clone = tag.cloneNode(true) as HTMLElement;
    for (const name of ["id", "href", "aria-current"]) clone.removeAttribute(name);
    clone.querySelector("[data-decode]")?.remove();
    clone.querySelector<HTMLElement>(":scope > span:not([aria-hidden])")?.style.removeProperty("color");
    clone.setAttribute("tabindex", "-1");
    clone.dataset.flying = "";
    Object.assign(clone.style, { left: `${from.x}px`, top: `${from.y}px`, width: `${from.width}px`, height: `${from.height}px` });
    root.append(clone);
    landing?.setAttribute("data-landing", "");
    const to = () => {
      const item = railItem(section);
      return item ? boxOf(item) : null;
    };
    flights.add({ clone, from, ceiling: top + 8, started: performance.now(), to, landing });
  };

  /** In the rail: it blinks, and stays. */
  const blink = (section: SectionKey) => {
    if (!moving) return;
    for (const item of document.querySelectorAll<HTMLElement>(`nav li[data-section="${section}"], summary [data-section="${section}"]`)) {
      item.removeAttribute("data-landed");
      void item.offsetWidth;
      item.setAttribute("data-landed", "");
      setTimeout(() => item.removeAttribute("data-landed"), 600);
    }
  };

  const hereOf = ({ found, current }: RailState) => (current && !isFound(found, current) ? current : null);

  const stopRail = onRail((next, before) => {
    for (const section of SECTIONS) {
      if (isFound(next.found, section) && !isFound(before.found, section)) {
        if (hereOf(before) === section) lift(section);
        else blink(section);
      }
    }
    const now = hereOf(next);
    if (now !== here) {
      if (here) settle(here);
      here = now;
      if (here) assemble(here);
    }
    wake();
  });
  here = hereOf(railNow());

  /* ── each frame ─────────────────────────────────────────────────────── */

  const tick = (now: number) => {
    frame = 0;
    if (paused || stopped) return;
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    const y = window.scrollY;
    if (y !== lastScroll.y) {
      lastScroll = { y, at: now, speed: ((y - lastScroll.y) / Math.max(1, now - lastScroll.at)) * 1000 };
      settleUntil = now + 250;
    } else if (now - lastScroll.at > 120) lastScroll.speed = 0;

    // The reading zones: the text of the section being read and its neighbours.
    const near = around();
    engine?.setZones(near.flatMap((g) => g.reading).map(boxOf).filter(onScreen));
    const drawn = engine?.frame(now, dt, lastScroll) ?? null;

    // The guide line, from the projection (or its still image) to the tag
    // being read; only with the form at its place: on the way to the next
    // section the line is gone, and nothing crosses the text.
    const tag = here ? slotOf(here)?.querySelector<HTMLElement>("a") : null;
    const marker = here ? projectionOf(here) : null;
    const slot = marker ? boxOf(marker) : null;
    const place = drawn ?? slot;
    const settled = !!place && !!slot && Math.hypot(place.x - slot.x, place.y - slot.y) < slot.width * 0.12;
    if (here && tag && place && settled && onScreen(boxOf(tag))) {
      const t = boxOf(tag);
      const center = { x: place.x + place.width / 2, y: place.y + place.height / 2 };
      const dir = Math.sign(t.x + t.width / 2 - center.x) || 1;
      const start = { x: center.x - dir * place.width * 0.27, y: center.y - place.height * 0.32 };
      guideLine.setAttribute("d", path(guide(start, { left: t.x, right: t.x + t.width, y: t.y + t.height + 6 })));
      guideMark.setAttribute("transform", `translate(${start.x.toFixed(1)} ${start.y.toFixed(1)})`);
      if (drawnFor !== here) {
        drawnFor = here;
        guideLine.setAttribute("data-drawn", moving ? "drawing" : "");
      }
      svg.dataset.guideOn = "";
    } else {
      delete svg.dataset.guideOn;
    }

    // The ring of the HUD around the form of the section being read (the
    // opening's figures stand where it would pass).
    const opening = projectionOf("opening");
    const ringed = here && settled ? place : null;
    if (ringed) {
      const r = Math.max(ringed.width, ringed.height) * 0.62;
      ring.setAttribute("transform", `translate(${(ringed.x + ringed.width / 2).toFixed(1)} ${(ringed.y + ringed.height / 2).toFixed(1)}) scale(${r.toFixed(1)})`);
      svg.dataset.ringOn = "";
    } else delete svg.dataset.ringOn;

    // The opening's three figures, led from the lens: from the projection
    // while the opening is being read, from the lens's place otherwise. Not
    // from `!here`: with every section found no tag is in its section, and
    // the lines would leave the form of another section, across its text.
    const lens = opening ? (drawn && railNow().current === null ? drawn : boxOf(opening)) : null;
    const beside = lens && figures.length && figures.every((figure) => boxOf(figure).x > lens.x + lens.width * 0.9);
    if (lens && beside && onScreen(lens)) {
      const c = { x: lens.x + lens.width / 2, y: lens.y + lens.height / 2, r: lens.width * 0.4 };
      figures.forEach((figure, i) => {
        const f = boxOf(figure);
        const end = { x: f.x - 16, y: f.y + 18 };
        const angle = (i - 1) * 0.62;
        leads[i]?.setAttribute("d", path(lead({ x: c.x + c.r * Math.cos(angle), y: c.y + c.r * Math.sin(angle) }, end)));
      });
      svg.dataset.leadsOn = "";
    } else delete svg.dataset.leadsOn;

    // The tags in flight, and the ones whose text is decoding.
    for (const f of flights) {
      const to = f.to();
      const t = (now - f.started) / FLIGHT_MS;
      if (!to || t >= 1) {
        f.clone.remove();
        f.landing?.removeAttribute("data-landing");
        flights.delete(f);
        const section = f.landing?.dataset.section as SectionKey | undefined;
        if (section) blink(section);
        continue;
      }
      const { dx, dy, scale } = flight(f.from, to, t, f.ceiling);
      f.clone.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
      f.clone.style.opacity = String(Math.min(1, 1.6 - t));
    }
    for (const d of decodings) {
      const t = (now - d.started) / DECODE_MS;
      if (t >= 1 || !d.overlay.isConnected) {
        d.overlay.remove();
        d.label.style.color = "";
        decodings.delete(d);
        continue;
      }
      d.overlay.textContent = t < 0 ? "" : decode(d.text, t, Math.floor(now / 50));
    }

    // The shards, a little behind or ahead of the page.
    if (moving) {
      for (const shard of near.flatMap((g) => g.shards)) {
        const r = shard.parentElement!.getBoundingClientRect();
        if (r.bottom < -200 || r.top > window.innerHeight + 200) continue;
        const depth = Number(shard.dataset.shard) || 0.1;
        shard.style.transform = `translateY(${Math.round((r.top + r.height / 2 - window.innerHeight / 2) * -depth)}px)`;
      }
    }

    if (engine || flights.size || decodings.size || now < settleUntil) wake();
  };

  function wake() {
    if (!frame && !paused && !stopped) frame = requestAnimationFrame(tick);
  }

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    engine?.setPointer(event.clientX, event.clientY, true);
  };
  const onLeave = () => engine?.setPointer(0, 0, false);
  const onVisibility = () => {
    paused = document.visibilityState === "hidden";
    if (paused) {
      cancelAnimationFrame(frame);
      frame = 0;
      root.setAttribute("data-paused", "");
    } else {
      root.removeAttribute("data-paused");
      last = 0;
      wake();
    }
  };
  const onResize = () => {
    index();
    engine?.refresh();
    wake();
  };
  window.addEventListener("scroll", wake, { passive: true });
  window.addEventListener("resize", onResize);
  window.addEventListener("pointermove", onPointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", onVisibility);

  const still = (why: string) => {
    engine = null;
    main.dataset.projection = "still";
    root.dataset.projectionState = `still:${why}`;
  };

  if (projection) {
    root.dataset.projectionState = "loading";
    import("./projection")
      .then(({ startProjection }) => {
        if (stopped) return;
        engine = startProjection(root, (why) => still(why));
        if (!engine) return still("no-webgl");
        performance.mark("projection:live");
        main.dataset.projection = "live";
        root.dataset.projectionState = "live";
        wake();
      })
      .catch(() => still("error"));
  }

  if (paused) root.setAttribute("data-paused", "");
  if (here) assemble(here);
  wake();

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    stopRail();
    engine?.stop();
    engine = null;
    for (const f of flights) f.clone.remove();
    for (const d of decodings) {
      d.overlay.remove();
      d.label.style.color = "";
    }
    window.removeEventListener("scroll", wake);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("pointermove", onPointer);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    document.removeEventListener("visibilitychange", onVisibility);
    delete main.dataset.projection;
  };
}
