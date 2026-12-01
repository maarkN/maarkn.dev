"use client";

/**
 * The charts of the backoffice (spec admin-overview, "Gráficos legíveis"):
 * lines, columns and bars, drawn in SVG over the tokens of the theme.
 *
 * Every chart has, besides its title (the `<h2>` of its section, by id):
 *
 * - **a reading by pointer and by keyboard.** The plot is a slider over its
 *   points: pointing at it, or `←`/`→` (`↑`/`↓` on bars), `Home` and `End`
 *   with it focused, puts the cursor on a point, and the slider says the
 *   reading (`aria-valuetext`) that the box beside the cursor shows. The keys
 *   are written under the plot (A13), and that sentence describes it.
 * - **the same values as a table**, behind a toggle at its top right.
 * - **identity beyond colour**: the second series of a line chart is dashed,
 *   and the legend draws each key as its line; bars and columns are one series.
 * - **no empty axis**: with nothing to draw, the sentence that says so.
 *
 * The colours are `--c1` and `--c2`, measured against the surfaces they are
 * drawn on by scripts/check-contrast.ts (src/lib/admin/contrast-audit.ts). Text
 * is never in the colour of a series. Every word arrives by prop, already in
 * the language of the screen, and every value already written.
 */

import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { columnAt, countAxis, heightOf, isEmptyChart, labelledIndexes, lineX, nearestPoint } from "./scale";

export type ChartWords = {
  /** The toggle of the table: "Mostrar a tabela". */
  table: string;
  /** How to read the values, with the keys: "Aponte ou use ← → para ler cada semana." */
  keys: string;
};

export type ChartTable = { headers: string[]; rows: string[][] };

type Series = { name: string; values: number[] };

/** The series' colours, in their fixed order. */
const SERIES = ["var(--c1)", "var(--c2)"] as const;

/* ── the cursor ──────────────────────────────────────────────────────────── */

type Keys = "horizontal" | "vertical";

function useCursor(count: number, keys: Keys) {
  const [index, setIndex] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [back, forward] = keys === "horizontal" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const current = index ?? count - 1;
    const next = {
      [back]: current - 1,
      [forward]: current + 1,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (event.key === "Escape") return setIndex(null);
    if (next === undefined) return;
    event.preventDefault();
    setIndex(Math.min(count - 1, Math.max(0, next)));
  }

  return {
    index,
    setIndex,
    focused,
    handlers: {
      onKeyDown,
      // The most recent point: what a reader looks at first.
      onFocus: () => {
        setFocused(true);
        setIndex((current) => current ?? (keys === "horizontal" ? count - 1 : 0));
      },
      onBlur: () => {
        setFocused(false);
        setIndex(null);
      },
      onPointerLeave: () => {
        if (!focused) setIndex(null);
      },
    },
  };
}

/** The fraction of the element's width under the pointer. */
function fractionX(event: PointerEvent<HTMLElement>): number {
  const box = event.currentTarget.getBoundingClientRect();
  return box.width > 0 ? (event.clientX - box.left) / box.width : 0;
}

/* ── the frame ───────────────────────────────────────────────────────────── */

/**
 * What every chart has around the plot: the toggle of the table, the legend,
 * the sentence when there is nothing, the keys under the plot.
 */
function ChartFrame({
  titleId,
  words,
  table,
  empty,
  legend,
  children,
}: {
  titleId: string;
  words: ChartWords;
  table: ChartTable;
  /** Set when there is nothing to draw: the sentence that says so. */
  empty: string | null;
  legend?: ReactNode;
  children: (hintId: string) => ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const hintId = useId();

  if (empty) {
    return (
      <p data-chart-state="empty" className="max-w-[60ch] text-foreground">
        {empty}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-h-5">{!asTable && legend}</div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-pressed={asTable}
          aria-label={words.table}
          title={words.table}
          onClick={() => setAsTable((shown) => !shown)}
        >
          <Table2 aria-hidden="true" />
        </Button>
      </div>
      {asTable ? (
        <Table aria-labelledby={titleId} data-chart-table="">
          <TableHeader>
            <TableRow>
              {table.headers.map((header, i) => (
                <TableHead key={header} scope="col" className={cn(i > 0 && "text-right")}>
                  {header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row) => (
              <TableRow key={row[0]}>
                {row.map((cell, i) =>
                  i === 0 ? (
                    <TableHead key={`${row[0]}-head`} scope="row" className="font-normal">
                      {cell}
                    </TableHead>
                  ) : (
                    <TableCell key={`${row[0]}-${table.headers[i]}`} className="text-right font-label tabular-nums">
                      {cell}
                    </TableCell>
                  ),
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <>
          {children(hintId)}
          <p id={hintId} className="text-sm text-muted-foreground">
            {words.keys}
          </p>
        </>
      )}
    </div>
  );
}

/** The box beside the cursor: the reading of the point, for the eye (the slider says it to a reader). */
function Readout({ x, lines }: { x: number; lines: { key: string; value: string; name: string; mark?: ReactNode }[] }) {
  return (
    <div
      aria-hidden="true"
      data-chart-readout=""
      className={cn(
        "pointer-events-none absolute top-0 z-10 min-w-36 border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-sm",
        x > 50 ? "-translate-x-[calc(100%+12px)]" : "translate-x-3",
      )}
      style={{ left: `${x}%` }}
    >
      {lines.map((line) => (
        <p key={line.key} className="flex items-center gap-2 whitespace-nowrap">
          {line.mark}
          <strong className="font-label tabular-nums">{line.value}</strong>
          <span className="text-muted-foreground">{line.name}</span>
        </p>
      ))}
    </div>
  );
}

/** The key of a line: a short stroke of its colour, dashed for the second series. */
function LineKey({ series }: { series: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 4" className="h-1 w-4 shrink-0 overflow-visible">
      <line
        x1="0"
        x2="16"
        y1="2"
        y2="2"
        stroke={SERIES[series]}
        strokeWidth="2"
        strokeDasharray={series === 1 ? "4 3" : undefined}
      />
    </svg>
  );
}

/** The ticks of the value axis, written beside the plot. */
function ValueAxis({ ticks, top }: { ticks: number[]; top: number }) {
  return (
    <div aria-hidden="true" className="relative w-8 shrink-0 font-label text-xs text-muted-foreground">
      {ticks.map((tick) => (
        <span
          key={tick}
          className="absolute right-1 -translate-y-1/2 tabular-nums"
          style={{ top: `${(1 - heightOf(tick, top)) * 100}%` }}
        >
          {tick}
        </span>
      ))}
    </div>
  );
}

/**
 * The labels of the categories under the plot, each centred on its point: the
 * first spills into the gutter of the value axis, the last into the room the
 * chart keeps on its right (`pr-6`). `most` is how many fit side by side in the
 * narrowest place the chart is drawn (a phone).
 */
function CategoryAxis({ labels, x, most }: { labels: string[]; x: (index: number) => number; most: number }) {
  const shown = labelledIndexes(labels.length, most);
  return (
    <div aria-hidden="true" className="relative ml-8 h-5 font-label text-xs text-muted-foreground">
      {labels.map((label, i) =>
        shown.has(i) ? (
          <span key={label} className="absolute top-1 -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(i)}%` }}>
            {label}
          </span>
        ) : null,
      )}
    </div>
  );
}

/** Horizontal lines at the ticks: recessive, one pixel whatever the width. */
function Grid({ ticks, top }: { ticks: number[]; top: number }) {
  return ticks.map((tick) => {
    const y = (1 - heightOf(tick, top)) * 100;
    return (
      <line
        key={tick}
        x1="0"
        x2="100"
        y1={y}
        y2={y}
        stroke="var(--border)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    );
  });
}

const PLOT = "relative h-56 min-w-0 flex-1 touch-pan-y outline-offset-4";

/* ── lines ───────────────────────────────────────────────────────────────── */

/**
 * One or two series over the same categories (weeks), with a crosshair that
 * snaps to the nearest one. The first series has a wash under its line.
 */
export function LineChart({
  titleId,
  categories,
  series,
  readouts,
  table,
  empty,
  words,
}: {
  titleId: string;
  /** The label of each point on the axis, already written. */
  categories: string[];
  series: Series[];
  /** The reading of each point, a sentence with every series: "Semana de 15/09: 8 envios, 2 respostas". */
  readouts: string[];
  table: ChartTable;
  empty: string;
  words: ChartWords;
}) {
  const count = categories.length;
  const cursor = useCursor(count, "horizontal");
  const axis = countAxis(Math.max(0, ...series.flatMap((one) => one.values)));
  const nothing = count === 0 || isEmptyChart(series.map((one) => one.values));
  const point = (values: number[], i: number) => `${lineX(i, count)},${(1 - heightOf(values[i] ?? 0, axis.top)) * 100}`;
  const at = cursor.index;

  return (
    <ChartFrame
      titleId={titleId}
      words={words}
      table={table}
      empty={nothing ? empty : null}
      legend={
        series.length > 1 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {series.map((one, s) => (
              <li key={one.name} className="flex items-center gap-2">
                <LineKey series={s} />
                {one.name}
              </li>
            ))}
          </ul>
        )
      }
    >
      {(hintId) => (
        <div className="pr-6">
          <div className="flex">
            <ValueAxis ticks={axis.ticks} top={axis.top} />
            <div
              role="slider"
              tabIndex={0}
              aria-labelledby={titleId}
              aria-describedby={hintId}
              aria-orientation="horizontal"
              aria-valuemin={1}
              aria-valuemax={count}
              aria-valuenow={(at ?? count - 1) + 1}
              aria-valuetext={readouts[at ?? count - 1]}
              data-chart="line"
              className={PLOT}
              onPointerMove={(event) => cursor.setIndex(nearestPoint(fractionX(event), count))}
              {...cursor.handlers}
            >
              <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                <Grid ticks={axis.ticks} top={axis.top} />
                {series[0] && (
                  <polygon
                    points={`0,100 ${series[0].values.map((_, i) => point(series[0].values, i)).join(" ")} 100,100`}
                    fill={SERIES[0]}
                    fillOpacity="0.1"
                  />
                )}
                {series.map((one, s) => (
                  <polyline
                    key={one.name}
                    points={one.values.map((_, i) => point(one.values, i)).join(" ")}
                    fill="none"
                    stroke={SERIES[s]}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={s === 1 ? "6 4" : undefined}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
              {at !== null && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-px -translate-x-1/2 bg-ink-3"
                    style={{ left: `${lineX(at, count)}%` }}
                  />
                  {series.map((one, s) => (
                    <span
                      key={one.name}
                      aria-hidden="true"
                      className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background"
                      style={{
                        left: `${lineX(at, count)}%`,
                        top: `${(1 - heightOf(one.values[at] ?? 0, axis.top)) * 100}%`,
                        background: SERIES[s],
                      }}
                    />
                  ))}
                  <Readout
                    x={lineX(at, count)}
                    lines={[
                      { key: "category", value: categories[at], name: "" },
                      ...series.map((one, s) => ({
                        key: one.name,
                        value: String(one.values[at] ?? 0),
                        name: one.name,
                        mark: <LineKey series={s} />,
                      })),
                    ]}
                  />
                </>
              )}
            </div>
          </div>
          <CategoryAxis labels={categories} x={(i) => lineX(i, count)} most={6} />
        </div>
      )}
    </ChartFrame>
  );
}

/* ── columns ─────────────────────────────────────────────────────────────── */

/** One series per category (days), as columns from one baseline. The one under the cursor is marked. */
export function ColumnChart({
  titleId,
  categories,
  values,
  readouts,
  table,
  empty,
  words,
}: {
  titleId: string;
  categories: string[];
  values: number[];
  readouts: string[];
  table: ChartTable;
  empty: string;
  words: ChartWords;
}) {
  const count = categories.length;
  const cursor = useCursor(count, "horizontal");
  const axis = countAxis(Math.max(0, ...values));
  const nothing = count === 0 || isEmptyChart([values]);
  const band = count > 0 ? 100 / count : 100;
  const center = (i: number) => (i + 0.5) * band;
  const at = cursor.index;

  return (
    <ChartFrame titleId={titleId} words={words} table={table} empty={nothing ? empty : null}>
      {(hintId) => (
        <div className="pr-6">
          <div className="flex">
            <ValueAxis ticks={axis.ticks} top={axis.top} />
            <div
              role="slider"
              tabIndex={0}
              aria-labelledby={titleId}
              aria-describedby={hintId}
              aria-orientation="horizontal"
              aria-valuemin={1}
              aria-valuemax={count}
              aria-valuenow={(at ?? count - 1) + 1}
              aria-valuetext={readouts[at ?? count - 1]}
              data-chart="columns"
              className={PLOT}
              onPointerMove={(event) => cursor.setIndex(columnAt(fractionX(event), count))}
              {...cursor.handlers}
            >
              <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
                <Grid ticks={axis.ticks} top={axis.top} />
                {at !== null && <rect x={at * band} y="0" width={band} height="100" fill="var(--accent)" />}
                {values.map((value, i) => {
                  const height = heightOf(value, axis.top) * 100;
                  // A gap of the surface between neighbours, whatever the number of days.
                  const gap = Math.min(band * 0.3, 1.2);
                  return (
                    <rect
                      key={categories[i]}
                      x={i * band + gap / 2}
                      y={100 - height}
                      width={Math.max(0, band - gap)}
                      height={height}
                      fill={SERIES[0]}
                    />
                  );
                })}
              </svg>
              {at !== null && (
                <Readout x={center(at)} lines={[{ key: "value", value: String(values[at] ?? 0), name: categories[at] }]} />
              )}
            </div>
          </div>
          <CategoryAxis labels={categories} x={center} most={4} />
        </div>
      )}
    </ChartFrame>
  );
}

/* ── bars ────────────────────────────────────────────────────────────────── */

export type BarRow = {
  key: string;
  /** The name of the bar, drawn by the caller (the stage with the mark of its phase). */
  label: ReactNode;
  value: number;
  /** What is written at the end of the bar: the value and, here, the conversion. */
  note: string;
};

/**
 * One bar per row, from the same baseline, the value written at its end. The
 * row under the cursor is marked; `↑`/`↓` go through the rows.
 */
export function BarChart({
  titleId,
  rows,
  readouts,
  table,
  empty,
  words,
}: {
  titleId: string;
  rows: BarRow[];
  readouts: string[];
  table: ChartTable;
  empty: string;
  words: ChartWords;
}) {
  const count = rows.length;
  const cursor = useCursor(count, "vertical");
  const top = Math.max(0, ...rows.map((row) => row.value));
  const nothing = count === 0 || top === 0;
  const at = cursor.index;

  return (
    <ChartFrame titleId={titleId} words={words} table={table} empty={nothing ? empty : null}>
      {(hintId) => (
        <div
          role="slider"
          tabIndex={0}
          aria-labelledby={titleId}
          aria-describedby={hintId}
          aria-orientation="vertical"
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={(at ?? 0) + 1}
          aria-valuetext={readouts[at ?? 0]}
          data-chart="bars"
          className="outline-offset-4"
          {...cursor.handlers}
        >
          <ul aria-hidden="true" className="space-y-1">
            {rows.map((row, i) => (
              <li
                key={row.key}
                data-active={at === i ? "" : undefined}
                className="grid grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] items-center gap-x-3 px-1 py-0.5 data-active:bg-accent"
                onPointerEnter={() => cursor.setIndex(i)}
              >
                <span className="min-w-0 truncate text-sm">{row.label}</span>
                <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-3.5 w-full">
                  <rect x="0" y="0" width={heightOf(row.value, top) * 100} height="10" fill={SERIES[0]} />
                </svg>
                <span className="text-right font-label text-sm whitespace-nowrap tabular-nums">{row.note}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartFrame>
  );
}
