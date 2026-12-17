"use client";

import { cn } from "cn";
import { useId } from "react";

const SERIES_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-3)",
];

export function seriesColor(index: number) {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}

function niceCeil(value: number) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step =
    [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((candidate) => candidate * magnitude >= value) ??
    10;
  return step * magnitude;
}

type Point = [number, number];

/** Catmull-Rom spline through the points, as cubic Bézier segments clamped to [top, bottom]. */
function smoothPath(points: Point[], top: number, bottom: number) {
  if (points.length === 0) return "";
  const clamp = (y: number) => Math.min(bottom, Math.max(top, y));
  const fmt = (value: number) => value.toFixed(2);
  let path = `M${fmt(points[0][0])},${fmt(points[0][1])}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, clamp(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, clamp(p2[1] - (p3[1] - p1[1]) / 6)];
    path += ` C${fmt(c1[0])},${fmt(c1[1])} ${fmt(c2[0])},${fmt(c2[1])} ${fmt(p2[0])},${fmt(p2[1])}`;
  }
  return path;
}

export function Sparkline({
  values,
  className,
}: {
  values: number[];
  className?: string;
}) {
  const gradientId = `spark${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (values.length < 2 || values.every((value) => value === 0)) return null;
  const max = Math.max(...values);
  const step = 100 / (values.length - 1);
  const points = values.map((value, index): Point => [index * step, 40 - (value / max) * 32 - 4]);
  const line = smoothPath(points, 0, 40);
  return (
    <svg
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      aria-hidden
      className={cn("h-14 w-full overflow-visible", className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.35} />
          <stop offset="100%" stopColor="currentColor" stopOpacity={0.02} />
        </linearGradient>
      </defs>
      <path d={`${line} L100,40 L0,40 Z`} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: item.color }} aria-hidden />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export type ColumnDatum = {
  key: string;
  label: string;
  value: number;
  tooltip: string;
  highlight?: boolean;
};

export function ColumnChart({
  data,
  formatAxis = (value) => String(value),
  showValues = false,
  labelEvery = 1,
  heightClass = "h-48",
  line,
}: {
  data: ColumnDatum[];
  formatAxis?: (value: number) => string;
  showValues?: boolean;
  labelEvery?: number;
  heightClass?: string;
  line?: { values: number[]; color: string };
}) {
  const yMax = niceCeil(Math.max(0, ...data.map((row) => row.value)));
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const lineMax = line ? niceCeil(Math.max(0, ...line.values)) * 1.1 : 1;
  const linePoints: Point[] =
    line && line.values.length > 1
      ? line.values.map((value, index) => [
          ((index + 0.5) / line.values.length) * 100,
          100 - (value / lineMax) * 100,
        ])
      : [];

  return (
    <div className="flex gap-2">
      <div
        className={cn(
          "text-muted-foreground flex shrink-0 flex-col justify-between pb-5 text-right text-[10px] tabular-nums",
          heightClass,
        )}
        aria-hidden
      >
        {ticks.map((tick) => (
          <span key={tick} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
            {formatAxis(yMax * tick)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <div className={cn("pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between pb-5", heightClass)} aria-hidden>
          {ticks.map((tick) => (
            <div key={tick} className={cn("border-t", tick === 0 ? "border-secondary/45" : "border-secondary/15")} />
          ))}
        </div>
        {linePoints.length ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 z-[1]" aria-hidden>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
              <path
                d={smoothPath(linePoints, 0, 100)}
                fill="none"
                stroke={line?.color}
                strokeWidth={2.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {linePoints.map(([x, y], index) => (
              <span
                key={index}
                className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-(--card)"
                style={{ left: `${x}%`, top: `${y}%`, background: line?.color }}
              />
            ))}
          </div>
        ) : null}
        <div className={cn("relative flex items-stretch gap-[3px]", heightClass)}>
          {data.map((row, index) => (
            <div key={row.key} className="group relative flex min-w-0 flex-1 flex-col items-center">
              <div className="flex w-full flex-1 items-end justify-center pb-5">
                <div
                  className={cn(
                    "relative w-full max-w-[18px] rounded-t-[3px] transition-colors",
                    row.highlight
                      ? "bg-primary"
                      : "bg-primary/40 group-hover:bg-primary/75",
                  )}
                  style={{ height: `${(row.value / yMax) * 100}%`, minHeight: row.value > 0 ? 3 : 0 }}
                >
                  {showValues && row.value > 0 ? (
                    <span className="text-foreground absolute inset-x-0 -top-4 text-center text-[10px] font-medium tabular-nums">
                      {row.value}
                    </span>
                  ) : null}
                </div>
              </div>
              <span
                className={cn(
                  "text-muted-foreground absolute bottom-0 left-1/2 -translate-x-1/2 text-[10px] whitespace-nowrap tabular-nums",
                  index % labelEvery !== 0 && "invisible",
                )}
              >
                {row.label}
              </span>
              <div className="bg-foreground text-background pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md px-2 py-1 text-[11px] whitespace-nowrap shadow-md group-hover:block">
                {row.tooltip}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export type DonutSlice = {
  key: string;
  label: string;
  value: number;
  percent: number;
  muted?: boolean;
};

const MUTED_SLICE = "color-mix(in srgb, var(--muted-foreground) 45%, transparent)";

function sliceColor(slice: DonutSlice, index: number) {
  return slice.muted ? MUTED_SLICE : seriesColor(index);
}

export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  formatValue,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  formatValue: (value: number) => string;
}) {
  const offsets = slices.map((_, index) =>
    slices.slice(0, index).reduce((sum, slice) => sum + Math.max(0, slice.percent), 0),
  );
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 42 42" className="size-full -rotate-90" aria-hidden>
          {slices.map((slice, index) => {
            const gap = slices.length > 1 ? 0.8 : 0;
            const dash = Math.max(0, slice.percent - gap);
            return (
              <circle
                key={slice.key}
                cx="21"
                cy="21"
                r="15.915"
                fill="none"
                stroke={sliceColor(slice, index)}
                strokeWidth="6"
                strokeDasharray={`${dash} ${100 - dash}`}
                strokeDashoffset={-offsets[index]}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-muted-foreground text-[10px]">{centerLabel}</span>
          <span className="text-sm font-semibold tabular-nums">{centerValue}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2">
        {slices.map((slice, index) => (
          <li key={slice.key} className="flex items-center gap-2 text-sm">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: sliceColor(slice, index) }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate">{slice.label}</span>
            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
              {slice.percent}% · {formatValue(slice.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type RankedRow = {
  key: string;
  label: string;
  value: number;
  detail: string;
};

export function RankedBars({ rows }: { rows: RankedRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ol className="space-y-3">
      {rows.map((row, index) => (
        <li key={row.key} className="space-y-1.5">
          <div className="flex items-baseline gap-2 text-sm">
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums",
                index < 3 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {index + 1}
            </span>
            <span className="min-w-0 flex-1 truncate">{row.label}</span>
            <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{row.detail}</span>
          </div>
          <div className="bg-muted ml-7 h-1.5 overflow-hidden rounded-full">
            <div
              className="bg-primary h-full rounded-full"
              style={{ width: `${(row.value / max) * 100}%`, opacity: 1 - Math.min(index, 6) * 0.1 }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
