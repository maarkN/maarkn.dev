/**
 * The meter of a share (the reply rate): a half ring of ticks, as many lit in
 * `--c1` as the share fills, over a track of `--muted`. Decoration of the
 * number written beside it, which is what a reader hears; without a base, no
 * tick is lit and the number is "—". Server-safe.
 */

const TICKS = 20;
const CENTER = { x: 60, y: 58 };
const INNER = 44;
const OUTER = 56;

/** How many ticks a share lights: none without a base, all of them at 100%. */
export function litTicks(rate: number | null, ticks = TICKS): number {
  if (rate === null || !Number.isFinite(rate)) return 0;
  return Math.round(Math.min(1, Math.max(0, rate)) * ticks);
}

export function Gauge({ rate, className }: { rate: number | null; className?: string }) {
  const lit = litTicks(rate);
  return (
    <svg aria-hidden="true" viewBox="0 0 120 62" className={className} data-gauge-lit={lit}>
      {Array.from({ length: TICKS }, (_, i) => {
        // From the left end of the half ring to the right one.
        const angle = Math.PI * (1 - (i + 0.5) / TICKS);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        return (
          <line
            key={i}
            x1={CENTER.x + INNER * cos}
            y1={CENTER.y - INNER * sin}
            x2={CENTER.x + OUTER * cos}
            y2={CENTER.y - OUTER * sin}
            stroke={i < lit ? "var(--c1)" : "var(--muted)"}
            strokeWidth="5"
          />
        );
      })}
    </svg>
  );
}
