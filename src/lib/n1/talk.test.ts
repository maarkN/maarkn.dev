import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/dictionaries/en.json";
import ptBR from "@/dictionaries/pt-BR.json";
import { blend, contrast } from "@/lib/contrast";
import {
  ALL_GROUPS,
  appOpen,
  emphasisParts,
  firstFilter,
  firstRoute,
  foldTransform,
  groupShown,
  jsonTokens,
  PACKET_STEPS,
  PACKETS,
  packetDelays,
  packetKeyframes,
  packetTrip,
  packetVars,
  pathParts,
  printJson,
  readTalkGroups,
  sameEnds,
  signalOpacity,
  signalPath,
  signalSeen,
  signalStartY,
  talkFold,
} from "./talk";

const WORDS = { en: en.site.n1.talk, "pt-BR": ptBR.site.n1.talk };
const GROUPS = { en: readTalkGroups(WORDS.en.doc.groups), "pt-BR": readTalkGroups(WORDS["pt-BR"].doc.groups) };
const CSS = readFileSync(join(process.cwd(), "src/components/n1/sections/talk/talk.module.css"), "utf8");

describe("the routes of the Talk+ documentation (D11)", () => {
  it("are the same groups and routes in both languages, in the same order", () => {
    expect(GROUPS.en.map((group) => group.id)).toEqual(["extensions", "calls", "ai", "billing", "platform"]);
    expect(GROUPS["pt-BR"].map((group) => group.id)).toEqual(GROUPS.en.map((group) => group.id));
    const routeIds = (groups: (typeof GROUPS)["en"]) => groups.flatMap((group) => group.routes.map((route) => route.id));
    expect(routeIds(GROUPS["pt-BR"])).toEqual(routeIds(GROUPS.en));
    expect(GROUPS.en.every((group) => group.routes.length > 0)).toBe(true);
  });

  it("keep method, path, parameters, request and mock response identical; the words are the page's language", () => {
    const pt = GROUPS["pt-BR"].flatMap((group) => group.routes);
    GROUPS.en
      .flatMap((group) => group.routes)
      .forEach((route, i) => {
        const other = pt[i]!;
        expect(other.method).toBe(route.method);
        expect(other.path).toBe(route.path);
        expect(other.params.map(({ name, example }) => [name, example])).toEqual(
          route.params.map(({ name, example }) => [name, example]),
        );
        expect(other.request).toEqual(route.request);
        expect(other.response).toEqual(route.response);
        for (const key of ["title", "text", "detail"] as const) {
          expect(route[key].trim(), `${route.id}.${key}`).not.toBe("");
          expect(other[key], `${route.id}.${key} is translated`).not.toBe(route[key]);
        }
      });
  });

  it("give every path parameter its explanation and example, and nothing else in braces", () => {
    for (const route of GROUPS.en.flatMap((group) => group.routes)) {
      const inPath = pathParts(route.path)
        .filter((part) => part.param)
        .map((part) => part.text.slice(1, -1));
      expect(route.params.map((param) => param.name), route.id).toEqual(inPath);
    }
  });

  it("only use the methods the documentation colours, and status codes it names", () => {
    const status = Object.keys(WORDS.en.doc.status).map(Number);
    for (const route of GROUPS.en.flatMap((group) => group.routes)) {
      expect(["get", "post", "ws"]).toContain(route.method);
      expect(status, route.id).toContain(route.response.code);
      if (route.method === "ws") expect(route.response.code).toBe(101);
      if (route.method === "get") expect(route.request).toBeUndefined();
    }
    expect(Object.keys(WORDS["pt-BR"].doc.status)).toEqual(Object.keys(WORDS.en.doc.status));
  });

  it("say they are illustrative and not the official contract, and the saving is the sourced one (D13)", () => {
    expect(WORDS["pt-BR"].doc.notice).toMatch(/ilustrativas.*fictícios.*Não é o contrato oficial/);
    expect(WORDS.en.doc.notice).toMatch(/Illustrative.*made-up.*not the official API contract/);
    expect(`${WORDS["pt-BR"].saving.value} ${WORDS["pt-BR"].saving.label}`).toBe(
      "≈60% de redução no custo por serviço em relação ao Twilio.",
    );
    expect(`${WORDS.en.saving.value} ${WORDS.en.saving.label}`).toBe("≈60% lower cost per service compared with Twilio.");
    expect(WORDS.en.kicker).toBe("Nectar CRM · 2024");
    expect(WORDS["pt-BR"].kicker).toBe("Nectar CRM · 2024");
    // The only figures of the intro are the saving and the pilot, both in the repository's case of the project.
    expect(en.projects.details["voip-platform"].description).toMatch(/4 clients.*60%/);
    // The pilot's four clients are written out, as a number under ten in running text.
    expect(WORDS["pt-BR"].pilot).toContain("quatro clientes");
    expect(WORDS.en.pilot).toContain("four clients");
    for (const words of Object.values(WORDS)) {
      expect(`${words.body} ${words.saving.label} ${words.pilot}`.match(/\d+/g) ?? []).toEqual([]);
    }
  });

  it("are not drawn with a score: the routes come from features the case describes", () => {
    const paths = GROUPS.en.flatMap((group) => group.routes.map((route) => route.path));
    expect(paths.some((path) => /score/.test(path))).toBe(false);
    expect(paths).toContain("/v1/calls/{id}/transcript");
  });
});

describe("the filters", () => {
  it("choose the first group at first, show every group under “All” or only the chosen one, with its first route open", () => {
    const groups = GROUPS.en;
    expect(firstFilter(groups)).toBe("extensions");
    expect(firstFilter([])).toBe(ALL_GROUPS);
    expect(groups.every((group) => groupShown(ALL_GROUPS, group.id))).toBe(true);
    expect(groups.filter((group) => groupShown("ai", group.id)).map((group) => group.id)).toEqual(["ai"]);
    expect(firstRoute(groups, ALL_GROUPS)).toBe("create-extension");
    expect(firstRoute(groups, "ai")).toBe("transcribe-call");
    expect(firstRoute(groups, "billing")).toBe("list-prices");
    expect(firstRoute(groups, "nothing")).toBeNull();
  });
});

describe("what is printed", () => {
  it("marks the emphasis of a title and nothing else", () => {
    expect(emphasisParts("Talk*+*")).toEqual([
      { text: "Talk", em: false },
      { text: "+", em: true },
    ]);
    expect(emphasisParts("a * b")).toEqual([{ text: "a * b", em: false }]);
  });

  it("cuts a path where its parameters are", () => {
    expect(pathParts("/v1/accounts/{id}/sub-accounts")).toEqual([
      { text: "/v1/accounts/", param: false },
      { text: "{id}", param: true },
      { text: "/sub-accounts", param: false },
    ]);
    expect(pathParts("/v1/calls")).toEqual([{ text: "/v1/calls", param: false }]);
  });

  it("colours JSON by token, and the tokens are the JSON exactly", () => {
    for (const route of GROUPS["pt-BR"].flatMap((group) => group.routes)) {
      for (const value of [route.request, route.response.body]) {
        if (value === undefined) continue;
        const text = printJson(value);
        expect(jsonTokens(text).map((token) => token.text).join("")).toBe(text);
        expect(JSON.parse(text)).toEqual(value);
      }
    }
    const kinds = jsonTokens(printJson({ a: "x", n: -4.1, t: true, z: null, l: ["y"] }))
      .filter((token) => token.kind !== "punct")
      .map((token) => `${token.kind}:${token.text}`);
    expect(kinds).toEqual([
      'key:"a"',
      'string:"x"',
      'key:"n"',
      "number:-4.1",
      'key:"t"',
      "literal:true",
      'key:"z"',
      "literal:null",
      'key:"l"',
      'string:"y"',
    ]);
    // A string with a colon or an escaped quote stays one string.
    expect(jsonTokens(printJson({ url: 'a:"b"' })).find((token) => token.kind === "string")?.text).toBe('"a:\\"b\\""');
  });
});

describe("the scroll", () => {
  it("unfolds the documentation as the section rises, flat once its top is at 36% of the screen", () => {
    const vh = 900;
    expect(talkFold(vh, vh)).toBe(1);
    expect(talkFold(vh * 1.2, vh)).toBe(1);
    expect(talkFold(vh * 0.36, vh)).toBe(0);
    expect(talkFold(-200, vh)).toBe(0);
    const half = talkFold(vh * 0.68, vh);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    expect(talkFold(vh, vh, true)).toBe(0);
  });

  it("folds with the prototype's transform, and leaves no transform when flat", () => {
    expect(foldTransform(0, false)).toBe("");
    expect(foldTransform(0.0005, true)).toBe("");
    expect(foldTransform(1, false)).toBe(
      "translateX(-26%) perspective(1600px) rotateX(16deg) rotateY(27deg) scale(0.49)",
    );
    expect(foldTransform(1, true)).toBe("translateY(28px) scale(0.92)");
    expect(foldTransform(0.5, true)).toBe("translateY(14px) scale(0.96)");
  });

  it("brings the signal in with the section and never with reduced motion", () => {
    expect(signalOpacity(900, 900)).toBe(0);
    expect(signalOpacity(900 * 0.52, 900)).toBe(1);
    expect(signalOpacity(100, 900, true)).toBe(0);
  });

  it("leaves the phone from its foot, or under its tools with an app open", () => {
    expect(appOpen("home", null)).toBe(false);
    expect(appOpen("home", "")).toBe(false);
    expect(appOpen("app", "dermagenix")).toBe(true);
    expect(appOpen("expanded", null)).toBe(true);
    expect(appOpen(null, "doctorx")).toBe(true);
    // The stage of group 5: the phone (560 px), 14 px of gap, then its tools (38 px), unseen at home.
    const stage = { top: 100, bottom: 100 + 560 + 14 + 38 };
    expect(signalStartY(stage, 560, false)).toBe(660);
    expect(signalStartY(stage, 560, true)).toBe(stage.bottom + 4);
    expect(signalStartY(stage, null, false)).toBe(stage.bottom);
  });

  const ends = { x0: 1000, y0: -380, x1: 820, y1: 120 };

  it("draws three lines from the phone to the documentation, 8 px apart, as the prototype", () => {
    expect(signalPath(ends, 0)).toBe("M1000 -380 C1000 78 820 -114 820 120");
    expect(signalPath(ends, -1)).toBe("M992 -380 C992 63 812 -129 812 120");
    expect(signalPath(ends, 1)).toBe("M1008 -380 C1008 93 828 -99 828 120");
  });

  it("draws the lines again only when an end moved, and shows them only on the screen", () => {
    expect(sameEnds(ends, { ...ends, y0: ends.y0 + 0.3 })).toBe(true);
    expect(sameEnds(ends, { ...ends, x1: ends.x1 + 2 })).toBe(false);
    expect(signalSeen(ends, 900, 900)).toBe(true);
    expect(signalSeen(ends, 1300, 900)).toBe(false);
    expect(signalSeen(ends, -130, 900)).toBe(false);
  });

  it("sends the packets along the line at the prototype's speed, one every 130 px, from end to end", () => {
    const d = signalPath(ends, 0);
    const trip = packetTrip(d);
    expect(trip.points).toHaveLength(PACKET_STEPS + 1);
    expect(trip.points[0]).toMatchObject({ x: 1000, y: -380 });
    expect(trip.points.at(-1)!.x).toBeCloseTo(820, 0);
    expect(trip.points.at(-1)!.y).toBeCloseTo(120, 0);
    expect(trip.duration).toBeCloseTo(trip.length / (130 / 1.8), 1);
    expect(trip.packets).toBe(Math.min(PACKETS, Math.round(trip.length / 130)));
    // No heading jumps by more than half a turn between steps.
    const turns = trip.points.slice(1).map((point, s) => Math.abs(point.angle - trip.points[s]!.angle));
    expect(Math.max(...turns)).toBeLessThan(180);
    const delays = packetDelays(trip.duration, 0, trip.packets);
    expect(delays).toHaveLength(trip.packets);
    expect(delays.every((delay) => delay <= 0 && delay > -trip.duration)).toBe(true);
    const vars = packetVars(trip);
    expect(vars["--trip"]).toBe(`${trip.duration}s`);
    expect(vars[`--x${PACKET_STEPS}`]).toMatch(/px$/);
  });

  it("runs the packets on the compositor: their keyframes, in talk.module.css, only move and fade", () => {
    // On a failure, paste `packetKeyframes()` over the block at the end of talk.module.css.
    expect(CSS).toContain(packetKeyframes());
    const properties = new Set(
      [...packetKeyframes().matchAll(/^\s+([a-z-]+):/gm)].map((match) => match[1]),
    );
    expect(properties).toEqual(new Set(["transform", "opacity"]));
    expect(CSS).not.toMatch(/stroke-dash(offset|array)|offset-path/);
  });
});

describe("the colours of the documentation", () => {
  const PANEL = "#15171b";
  const PRE = "#06080b94";
  const METHODS = { post: ["#8ddec5", "#152a25"], get: ["#9ac9ff", "#162435"], ws: ["#d7b1ff", "#251c34"] } as const;
  const TEXT = { text: "#f6f6f2", "text-2": "#ccced3", "text-3": "#b2b6bd" };
  const NUMBER = "#ffc799";

  it("are the ones talk.module.css writes", () => {
    for (const [method, [op, tint]] of Object.entries(METHODS)) {
      expect(CSS).toMatch(new RegExp(`\\.${method} \\{\\n  --op: ${op};\\n  --tint: ${tint};`));
    }
    expect(CSS).toContain(`background: ${PRE};`);
    expect(CSS).toContain(`color: ${NUMBER};`);
    const n1 = readFileSync(join(process.cwd(), "src/app/n1.css"), "utf8");
    expect(n1).toContain(`--panel: ${PANEL};`);
    for (const [name, value] of Object.entries(TEXT)) expect(n1).toContain(`--${name}: ${value};`);
  });

  it("read at AA on every surface: the row, the examples and the badge", () => {
    for (const [method, [op, tint]] of Object.entries(METHODS)) {
      const row = blend(tint, PANEL, 1);
      const pre = blend(PRE.slice(0, 7), row, 0x94 / 255);
      const pairs: [string, string, string][] = [
        ["badge", "#101415", op],
        ["path", TEXT.text, row],
        ["title", TEXT["text-3"], row],
        ["text", TEXT["text-2"], row],
        ["detail", TEXT["text-3"], row],
        ["op on the row", op, row],
        ["key", TEXT.text, pre],
        ["string", op, pre],
        ["number", NUMBER, pre],
        ["punctuation", TEXT["text-3"], pre],
      ];
      for (const [name, fg, bg] of pairs) {
        expect(contrast(fg, bg), `${method}: ${name}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
