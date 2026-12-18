/**
 * The fast lap of the Resumo in the top (chrome/overview.tsx): the orange dot
 * that runs the track. The prototype moved an SVG circle along the path with
 * `offset-distance`, which the browser can only animate on the main thread:
 * style, layout and paint on every frame, forever, on every page. Here the dot
 * is an HTML layer moved by `transform` keyframes sampled from the same path,
 * at equal distances, so the compositor runs it and the page stays idle.
 *
 * `lapKeyframes()` writes the `@keyframes lap` block of chrome.module.css;
 * `lap.test.ts` fails when the two drift apart.
 */

/** The track, in a box of `LAP_BOX` units. */
export const LAP =
  "M9 28 29 8Q33 4 40 5L69 10C77 11 76 19 70 20L53 22Q48 22 49 27C50 36 46 40 40 36L29 28Q25 25 21 29L15 35C9 40 2 35 9 28Z";

export const LAP_BOX = { width: 80, height: 42 } as const;

/** Keyframes in one lap: a step of about 1.7%, under a pixel of the drawn track. */
export const LAP_STEPS = 60;

type Point = readonly [number, number];

/** The path as a polyline, each curve cut into `cuts` straight pieces. Absolute M, L, Q, C and Z only. */
export function flatten(path: string, cuts = 64): Point[] {
  const tokens = path.match(/[a-z]|-?\d*\.?\d+/gi) ?? [];
  const points: Point[] = [];
  let start: Point = [0, 0];
  let at: Point = [0, 0];
  let command = "";
  let i = 0;
  const take = (): Point => [Number(tokens[i++]), Number(tokens[i++])];
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i]!)) command = tokens[i++]!.replace("z", "Z");
    else if (command === "M") command = "L"; // more pairs after M are lines
    if (command === "M") {
      at = start = take();
      points.push(at);
    } else if (command === "L") {
      at = take();
      points.push(at);
    } else if (command === "Q") {
      const [c, end] = [take(), take()];
      const from = at;
      for (let k = 1; k <= cuts; k++) {
        const t = k / cuts;
        const u = 1 - t;
        points.push([u * u * from[0] + 2 * u * t * c[0] + t * t * end[0], u * u * from[1] + 2 * u * t * c[1] + t * t * end[1]]);
      }
      at = end;
    } else if (command === "C") {
      const [c1, c2, end] = [take(), take(), take()];
      const from = at;
      for (let k = 1; k <= cuts; k++) {
        const t = k / cuts;
        const u = 1 - t;
        const a = u * u * u;
        const b = 3 * u * u * t;
        const c = 3 * u * t * t;
        const d = t * t * t;
        points.push([
          a * from[0] + b * c1[0] + c * c2[0] + d * end[0],
          a * from[1] + b * c1[1] + c * c2[1] + d * end[1],
        ]);
      }
      at = end;
    } else if (command === "Z") {
      at = start;
      points.push(at);
    } else {
      throw new Error(`lap: unsupported path command "${command}"`);
    }
  }
  return points;
}

/** `steps + 1` points at equal distances along the polyline, from its start back to it. */
export function sample(points: readonly Point[], steps: number): Point[] {
  const lengths = [0];
  for (let k = 1; k < points.length; k++) {
    const [x0, y0] = points[k - 1]!;
    const [x1, y1] = points[k]!;
    lengths.push(lengths[k - 1]! + Math.hypot(x1 - x0, y1 - y0));
  }
  const total = lengths.at(-1)!;
  const out: Point[] = [];
  let k = 1;
  for (let s = 0; s <= steps; s++) {
    const want = (total * s) / steps;
    while (k < points.length - 1 && lengths[k]! < want) k++;
    const span = lengths[k]! - lengths[k - 1]!;
    const t = span === 0 ? 0 : (want - lengths[k - 1]!) / span;
    const [x0, y0] = points[k - 1]!;
    const [x1, y1] = points[k]!;
    out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
  }
  return out;
}

const round = (value: number) => Number(value.toFixed(2));

/**
 * The `@keyframes lap` block: the dot's layer is as big as the drawing, so a
 * translation in % of itself is a point of the track in % of the box.
 */
export function lapKeyframes(steps = LAP_STEPS): string {
  const points = sample(flatten(LAP), steps);
  const frames = points.map(([x, y], s) => {
    const at = round((100 * s) / steps);
    return `  ${at}% {\n    transform: translate(${round((100 * x) / LAP_BOX.width)}%, ${round((100 * y) / LAP_BOX.height)}%);\n  }`;
  });
  return `@keyframes lap {\n${frames.join("\n")}\n}`;
}

/** Where the dot rests when it does not run (reduced motion): the start of the track. */
export function lapStart(): string {
  const [x, y] = flatten(LAP)[0]!;
  return `translate(${round((100 * x) / LAP_BOX.width)}%, ${round((100 * y) / LAP_BOX.height)}%)`;
}
