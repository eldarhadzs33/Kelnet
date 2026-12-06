"use client";

import { useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { Table2, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Chart building blocks following the SmartOrder dataviz rules:
 * thin columns (≤24px, 4px rounded data-end), hairline solid grid, one hue per single series,
 * tooltips that enhance but never gate (every chart has a table view).
 */

export function ChartCard({
  title,
  description,
  children,
  table,
  className,
  dimmed,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  /** Table twin of the chart (accessible equivalent). */
  table?: ReactNode;
  className?: string;
  /** Refetch in progress: keep the frame, reduce opacity. */
  dimmed?: boolean;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cn("flex flex-col rounded-xl border bg-card p-4 sm:p-5", className)}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-semibold">{title}</h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {table ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAsTable((v) => !v)}
            aria-pressed={asTable}
            className="text-muted-foreground"
          >
            {asTable ? <BarChart3 /> : <Table2 />}
            {asTable ? "Grafikon" : "Tabela"}
          </Button>
        ) : null}
      </header>
      <div className={cn("min-h-0 flex-1 transition-opacity", dimmed && "opacity-60")}>
        {asTable && table ? table : children}
      </div>
    </section>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  formatValue,
  formatLabel,
  seriesName,
}: Partial<TooltipContentProps<number, string>> & {
  formatValue: (v: number) => string;
  formatLabel?: (l: string) => string;
  seriesName: string;
}) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0]?.value ?? 0);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="num font-semibold">{formatValue(v)}</p>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="inline-block h-0.5 w-3 rounded-full bg-[var(--viz-1)]" aria-hidden />
        {seriesName}, {formatLabel ? formatLabel(String(label)) : String(label)}
      </p>
    </div>
  );
}

/** Single-series column chart (e.g. revenue per day). */
type Row = Record<string, string | number>;

export function ColumnChart({
  data,
  xKey,
  yKey,
  seriesName,
  formatValue,
  formatTick,
  formatAxis,
  formatLabel,
  height = 240,
  highlightLast,
}: {
  data: Row[];
  xKey: string;
  yKey: string;
  seriesName: string;
  formatValue: (v: number) => string;
  formatTick?: (v: string) => string;
  formatAxis?: (v: number) => string;
  formatLabel?: (v: string) => string;
  height?: number;
  /** Emphasis: the current period in the series hue, earlier ones muted. */
  highlightLast?: boolean;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
          <XAxis
            dataKey={xKey}
            tickLine={false}
            axisLine={{ stroke: "var(--viz-axis)" }}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickFormatter={formatTick}
            minTickGap={16}
            interval="preserveStartEnd"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickFormatter={formatAxis}
            width={56}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={(props) => (
              <ChartTooltip
                {...(props as TooltipContentProps<number, string>)}
                formatValue={formatValue}
                formatLabel={formatLabel ?? formatTick}
                seriesName={seriesName}
              />
            )}
          />
          <Bar
            dataKey={yKey}
            name={seriesName}
            fill="var(--viz-1)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
            shape={
              highlightLast
                ? (props: { index?: number; x?: number; y?: number; width?: number; height?: number }) => {
                    const last = props.index === data.length - 1;
                    const { x = 0, y = 0, width = 0, height: h = 0 } = props;
                    const r = Math.min(4, width / 2, h);
                    return (
                      <path
                        d={`M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + width - r},${y} Q${x + width},${y} ${x + width},${y + r} L${x + width},${y + h} Z`}
                        fill="var(--viz-1)"
                        opacity={last ? 1 : 0.45}
                      />
                    );
                  }
                : undefined
            }
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranked horizontal bars (HTML): name, bar on a shared baseline, value at the tip. */
export function RankedBars({
  rows,
  formatValue,
  secondary,
}: {
  rows: { key: string; label: string; value: number }[];
  formatValue: (v: number) => string;
  secondary?: (row: { key: string; label: string; value: number }) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="space-y-2.5">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]"
        >
          <span className="truncate text-sm" title={r.label}>
            {r.label}
          </span>
          <span className="block pr-20" title={secondary ? `${r.label}: ${secondary(r)}` : undefined}>
            <span className="relative block h-5">
              <span
                className="absolute inset-y-[3px] left-0 rounded-r-[4px] bg-[var(--viz-1)]"
                style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }}
                aria-hidden
              />
              <span
                className="num absolute top-0 text-sm leading-5 font-medium whitespace-nowrap"
                style={{ left: `calc(${(r.value / max) * 100}% + 8px)` }}
              >
                {formatValue(r.value)}
              </span>
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Tall segmented bar: one whole split into ≤ 6 parts, share printed inside each block. */
export function SegmentedBar({
  parts,
}: {
  parts: { key: string; label: string; value: number; display: string; color: string; ink: string }[];
}) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (total === 0) return <p className="text-sm text-muted-foreground">Još nema naplaćenih računa u ovom periodu.</p>;
  return (
    <div className="space-y-3">
      <div className="flex h-7 gap-0.5" role="img" aria-label={parts.map((p) => `${p.label} ${p.display}`).join(", ")}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => {
            const share = Math.round((p.value / total) * 100);
            return (
              <div
                key={p.key}
                className="flex items-center rounded-[4px] px-2 text-xs font-semibold"
                style={{ width: `${(p.value / total) * 100}%`, backgroundColor: p.color, color: p.ink }}
                title={`${p.label}: ${p.display} (${share}%)`}
              >
                {share >= 12 ? `${share}%` : null}
              </div>
            );
          })}
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: p.color }} aria-hidden />
            <span>{p.label}</span>
            <span className="num font-medium">{p.display}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Simple accessible table twin for a chart. */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="max-h-72 overflow-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-left">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={cn("px-3 py-2 font-medium", i > 0 && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t">
              {r.map((c, j) => (
                <td key={j} className={cn("px-3 py-1.5", j > 0 && "num text-right")}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
