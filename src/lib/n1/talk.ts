import { flatten, sample } from "./motion/lap";
import { ease } from "./motion/math";

/**
 * Talk+ (src/components/n1/sections/talk/), pure: the routes of the API
 * documentation as the dictionaries give them (D11), what the filters show,
 * the pieces a path and a JSON body are drawn from, and the two scroll scenes
 * (the documentation unfolding, the signal from the phone of the projects).
 */

/**
 * A text with its emphasis (`Talk*+*`, T6): between asterisks is emphasised.
 * Nothing else is markup; a lone asterisk stays as written.
 */
export function emphasisParts(text: string): { text: string; em: boolean }[] {
  return text
    .split(/(\*[^*]+\*)/)
    .filter(Boolean)
    .map((part) => (/^\*[^*]+\*$/.test(part) ? { text: part.slice(1, -1), em: true } : { text: part, em: false }));
}

/* ── the routes ─────────────────────────────────────────────────────────── */

export type TalkMethod = "get" | "post" | "ws";
export const TALK_METHODS: readonly TalkMethod[] = ["get", "post", "ws"];

/** A JSON value of an example: a request body or a mock response. */
export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type TalkParam = { name: string; text: string; example: string };

export type TalkRoute = {
  id: string;
  method: TalkMethod;
  path: string;
  title: string;
  text: string;
  detail: string;
  params: TalkParam[];
  request?: Json;
  response: { code: number; body: Json };
};

export type TalkGroup = { id: string; label: string; routes: TalkRoute[] };

/** `site.n1.talk.doc.groups`, as the dictionary has it. */
type GroupWords = Record<
  string,
  {
    label: string;
    routes: Record<
      string,
      {
        method: string;
        path: string;
        title: string;
        text: string;
        detail: string;
        params?: Record<string, { text: string; example: string }>;
        request?: unknown;
        response: { code: number; body: unknown };
      }
    >;
  }
>;

/** The groups and their routes, in the dictionary's order, typed. */
export function readTalkGroups(words: object): TalkGroup[] {
  return Object.entries(words as GroupWords).map(([id, group]) => ({
    id,
    label: group.label,
    routes: Object.entries(group.routes).map(([routeId, route]) => {
      if (!TALK_METHODS.includes(route.method as TalkMethod)) {
        throw new Error(`talk: route ${routeId} has an unknown method "${route.method}"`);
      }
      return {
        id: routeId,
        method: route.method as TalkMethod,
        path: route.path,
        title: route.title,
        text: route.text,
        detail: route.detail,
        params: Object.entries(route.params ?? {}).map(([name, param]) => ({ name, ...param })),
        ...(route.request === undefined ? {} : { request: route.request as Json }),
        response: { code: route.response.code, body: route.response.body as Json },
      };
    }),
  }));
}

/** What the filters need of a group: its id and the ids of its routes. */
type Listed = readonly { id: string; routes: readonly { id: string }[] }[];

/** The filter that shows every group, as an API reference does. */
export const ALL_GROUPS = "all";

/** The filter chosen at first: the first group, as in the prototype ("Todas" shows them all). */
export const firstFilter = (groups: Listed) => groups[0]?.id ?? ALL_GROUPS;

/** Whether a group shows under a filter. */
export const groupShown = (filter: string, group: string) => filter === ALL_GROUPS || filter === group;

/** The route that opens when a filter is chosen: the first one it shows (spec site-home, "Escolher um grupo"). */
export function firstRoute(groups: Listed, filter: string): string | null {
  return groups.find((group) => groupShown(filter, group.id))?.routes[0]?.id ?? null;
}

/** Every route id, to check both languages list the same ones. */
export const routeIds = (groups: Listed) => groups.flatMap((group) => group.routes.map((route) => route.id));

/** The path, cut where its parameters are (`{id}`), so they can be told apart. */
export function pathParts(path: string): { text: string; param: boolean }[] {
  return path
    .split(/(\{[^}]+\})/)
    .filter(Boolean)
    .map((text) => ({ text, param: /^\{[^}]+\}$/.test(text) }));
}

/* ── JSON, as an API reference prints it ────────────────────────────────── */

export type JsonTokenKind = "key" | "string" | "number" | "literal" | "punct";
export type JsonToken = { kind: JsonTokenKind; text: string };

/** The JSON of an example, indented by two spaces: what is shown and what "Copiar JSON" copies. */
export const printJson = (value: Json) => JSON.stringify(value, null, 2);

/**
 * The printed JSON cut into tokens for colour: keys, strings, numbers,
 * `true`/`false`/`null`, and the rest (punctuation and white space). The
 * tokens, joined, are the text exactly, so what is copied is what is read.
 */
export function jsonTokens(text: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g;
  let last = 0;
  const punct = (end: number) => {
    if (end > last) tokens.push({ kind: "punct", text: text.slice(last, end) });
  };
  for (const match of text.matchAll(pattern)) {
    const at = match.index;
    punct(at);
    const [whole, string, colon, number, literal] = match;
    if (string !== undefined) {
      tokens.push({ kind: colon ? "key" : "string", text: string });
      if (colon) tokens.push({ kind: "punct", text: colon });
    } else if (number !== undefined) tokens.push({ kind: "number", text: number });
    else if (literal !== undefined) tokens.push({ kind: "literal", text: literal });
    last = at + whole.length;
  }
  punct(text.length);
  return tokens;
}

/* ── the scroll: the documentation unfolds, the signal comes from the phone ─ */

/** Up to this width the page is the phone's: a flat fold, one column. */
export const TALK_MOBILE_MAX = 760;
/** From this width the projects and the talk sit side by side enough for the signal (prototype: `innerWidth > 1030`). */
export const SIGNAL_MIN_WIDTH = 1031;

/**
 * How folded the documentation is, 1 to 0, from the top of the section
 * (`join`, in px from the top of the viewport): 1 while the section is still
 * at the foot of the screen, 0 once its top is at 36% of the height. Reduced
 * motion: always 0, flat.
 */
export function talkFold(join: number, vh: number, reduced = false): number {
  if (reduced) return 0;
  return 1 - ease((vh - join) / (vh * 0.64));
}

const round = (value: number, digits = 3) => Number(value.toFixed(digits));

/**
 * The documentation's transform for a fold: on a phone it rises and grows a
 * little; wider, it turns in from the left, tilted and half its size, about
 * its top edge. Flat is the empty string: no transform, and sharp text.
 */
export function foldTransform(fold: number, mobile: boolean): string {
  if (fold < 0.001) return "";
  if (mobile) return `translateY(${round(fold * 28, 2)}px) scale(${round(1 - 0.08 * fold, 4)})`;
  return (
    `translateX(${round(-26 * fold, 2)}%) perspective(1600px) rotateX(${round(16 * fold, 2)}deg) ` +
    `rotateY(${round(27 * fold, 2)}deg) scale(${round(1 - 0.51 * fold, 4)})`
  );
}

/** The signal's opacity: it comes in as the section rises, whole once its top passes 52% of the screen. */
export function signalOpacity(join: number, vh: number, reduced = false): number {
  if (reduced) return 0;
  return round(ease((vh - join) / (0.48 * vh)));
}

/** What the phone stage tells the signal (contract with the projects, group 5). */
export type PhoneStage = "home" | "app" | "expanded";
export const PHONE_STAGE_ATTR = "data-phone-stage";
export const PHONE_APP_ATTR = "data-app";
/** The phone itself, inside the stage; the row of its tools comes after it. */
export const PHONE_ATTR = "data-phone";

/** With an app open, the signal leaves from under the phone's tools; on the home screen, from the phone's foot. */
export const appOpen = (stage: string | null, app: string | null) =>
  !!app || stage === "app" || stage === "expanded";

/**
 * Where the signal leaves the phone, in px of the viewport (prototype,
 * `wireSignal`). The stage holds the phone and, under it, the row of its
 * tools, kept in its place but unseen on the home screen. With an app open,
 * 4 px under the stage, below the tools that now show; on the home screen,
 * the phone's own foot: the stage's top plus the phone's height as laid out
 * (its tilt, a transform, is not counted). Without the phone, the stage's foot.
 */
export function signalStartY(stage: { top: number; bottom: number }, phoneHeight: number | null, open: boolean): number {
  if (open) return stage.bottom + 4;
  return phoneHeight ? stage.top + phoneHeight : stage.bottom;
}

/** From the phone (`x0`, `y0`) to the documentation (`x1`, `y1`), in px of the section; `y0` is above it, negative. */
export type SignalEnds = { x0: number; y0: number; x1: number; y1: number };

/** The three lines, side by side, 8 px apart, each a cubic from the phone down to the top of the documentation. */
export const SIGNAL_LINES = [-1, 0, 1] as const;

export function signalPath({ x0, y0, x1, y1 }: SignalEnds, line: number): string {
  const dx = line * 8;
  const dy = line * 15;
  const p = (value: number) => round(value, 1);
  return `M${p(x0 + dx)} ${p(y0)} C${p(x0 + dx)} ${p(y1 * 0.65 + dy)} ${p(x1 + dx)} ${p(y0 * 0.3 + dy)} ${p(x1 + dx)} ${p(y1)}`;
}

/** Keyframes of a packet's trip: the `@keyframes packet` block of talk.module.css has `PACKET_STEPS + 1`. */
export const PACKET_STEPS = 16;
/** The prototype's dashes: one every 130 px of the line, running 130 px every 1.8 s. */
export const PACKET_GAP = 130;
export const PACKET_SPEED = PACKET_GAP / 1.8;
/** At most this many packets on a line at once (the elements each lane has). */
export const PACKETS = 6;

export type PacketTrip = {
  /** Points at equal distances along the line, in px of the section, with the heading (deg) at each. */
  points: { x: number; y: number; angle: number }[];
  /** The line's length (px), the time a packet takes to run it (s), and how many run it at once. */
  length: number;
  duration: number;
  packets: number;
};

/**
 * A packet's trip along a line, for keyframes of `transform` (the compositor
 * runs them; the prototype moved a dash with `stroke-dashoffset`, painted on
 * every frame). The heading is unwrapped, so a turn never spins the long way.
 */
export function packetTrip(path: string, steps = PACKET_STEPS): PacketTrip {
  const line = flatten(path, 48);
  let length = 0;
  for (let k = 1; k < line.length; k++) length += Math.hypot(line[k]![0] - line[k - 1]![0], line[k]![1] - line[k - 1]![1]);
  const at = sample(line, steps);
  let previous = 0;
  const points = at.map(([x, y], s) => {
    const [ax, ay] = at[Math.max(0, s - 1)]!;
    const [bx, by] = at[Math.min(at.length - 1, s + 1)]!;
    let angle = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
    if (s > 0) {
      while (angle - previous > 180) angle -= 360;
      while (previous - angle > 180) angle += 360;
    }
    previous = angle;
    return { x: round(x, 1), y: round(y, 1), angle: round(angle, 1) };
  });
  return {
    points,
    length: round(length, 1),
    duration: round(Math.max(0.6, length / PACKET_SPEED), 2),
    packets: Math.min(PACKETS, Math.max(1, Math.round(length / PACKET_GAP))),
  };
}

/** When each packet of a line starts (negative: already on its way), spread over the trip, the lines offset as in the prototype. */
export function packetDelays(duration: number, line: number, packets: number): number[] {
  const offset = 0.46 * (line + 1);
  return Array.from({ length: packets }, (_, k) => -round(((k / packets) * duration + offset) % duration, 2));
}

/** Whether two readings of the ends draw the same lines (to the half pixel): the lines are drawn again only when one moved. */
export const sameEnds = (a: SignalEnds, b: SignalEnds) =>
  Math.abs(a.x0 - b.x0) < 0.5 && Math.abs(a.y0 - b.y0) < 0.5 && Math.abs(a.x1 - b.x1) < 0.5 && Math.abs(a.y1 - b.y1) < 0.5;

/** Whether any of the lines is on the screen, with the section's top `join` px from the viewport's. */
export const signalSeen = ({ y0, y1 }: SignalEnds, join: number, vh: number) =>
  join + Math.max(y0, y1) > 0 && join + Math.min(y0, y1) < vh;

/** The custom properties a line's packets read their keyframes from. */
export function packetVars(trip: PacketTrip): Record<string, string> {
  const vars: Record<string, string> = { "--trip": `${trip.duration}s` };
  trip.points.forEach(({ x, y, angle }, s) => {
    vars[`--x${s}`] = `${x}px`;
    vars[`--y${s}`] = `${y}px`;
    vars[`--a${s}`] = `${angle}deg`;
  });
  return vars;
}

/** The `@keyframes packet` block of talk.module.css: each step reads the line's points. */
export function packetKeyframes(steps = PACKET_STEPS): string {
  const frames = Array.from({ length: steps + 1 }, (_, s) => {
    const at = round((100 * s) / steps, 2);
    const fade = s === 0 || s === steps ? "\n    opacity: 0;" : s === 1 || s === steps - 1 ? "\n    opacity: 1;" : "";
    return `  ${at}% {\n    transform: translate(var(--x${s}), var(--y${s})) rotate(var(--a${s}));${fade}\n  }`;
  });
  return `@keyframes packet {\n${frames.join("\n")}\n}`;
}
