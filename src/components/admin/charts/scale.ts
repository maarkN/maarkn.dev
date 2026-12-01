/**
 * The geometry of the charts of the backoffice, apart from the drawing. Pure.
 *
 * Every chart here counts things (sends, replies, questions), so the axis is
 * whole numbers from zero: a step of 1, 2 or 5 times a power of ten, and at
 * most `maxSteps` steps up to the first tick at or above the largest value.
 */

export type Axis = { top: number; ticks: number[] };

/** The axis of a count from zero up to `max`. Nothing to count still has an axis of one step. */
export function countAxis(max: number, maxSteps = 4): Axis {
  const ceiling = Math.max(1, Math.ceil(max));
  let step = 1;
  for (let power = 1; ; power *= 10) {
    const found = [1, 2, 5].map((n) => n * power).find((n) => Math.ceil(ceiling / n) <= maxSteps);
    if (found) {
      step = found;
      break;
    }
  }
  const top = Math.ceil(ceiling / step) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

/** Where a value sits between 0 (the baseline) and 1 (the top of the axis). */
export function heightOf(value: number, top: number): number {
  return top > 0 ? Math.min(1, Math.max(0, value / top)) : 0;
}

/** Where the point `index` of `count` sits across a line chart, 0 to 100: the ends touch the edges. */
export function lineX(index: number, count: number): number {
  return count <= 1 ? 50 : (index / (count - 1)) * 100;
}

/** The point of a line chart closest to `fraction` (0 to 1) of its width. */
export function nearestPoint(fraction: number, count: number): number {
  if (count <= 1) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(fraction * (count - 1))));
}

/** The column of a column chart under `fraction` (0 to 1) of its width. */
export function columnAt(fraction: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor(fraction * count)));
}

/**
 * Which category labels an axis writes, so they never run into each other:
 * every `n`-th, counted back from the last one, which is always written.
 */
export function labelledIndexes(count: number, maxLabels: number): Set<number> {
  const every = Math.max(1, Math.ceil(count / Math.max(1, maxLabels)));
  const shown = new Set<number>();
  for (let i = count - 1; i >= 0; i -= every) shown.add(i);
  return shown;
}

/** A chart with nothing to draw: no category, or every value zero. It says so instead of an empty axis. */
export function isEmptyChart(series: readonly (readonly number[])[]): boolean {
  return series.every((values) => values.every((value) => value === 0));
}
