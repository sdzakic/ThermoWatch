import { useMemo, useState, type PointerEvent } from "react";
import { format } from "date-fns";
import { MAX_GAP_MS, type HistoryPoint } from "@/lib/history";
import { formatValue } from "@/lib/format";
import type { HistoryNumericField } from "../../../shared/types/history";

interface SparklineProps {
  points: HistoryPoint[];
  fields: { key: HistoryNumericField; color: string; label: string }[];
  unit?: string;
  /** Shown under the chart, e.g. the selected range */
  caption?: string;
}

const W = 300;
const H = 100;
const DAY = 24 * 60 * 60 * 1000;

/** Index of the point whose time is closest to `t` (points are sorted by time). */
function nearestIndex(points: HistoryPoint[], t: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < t) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo].t - t) <= Math.abs(points[hi].t - t) ? lo : hi;
}

/**
 * Small multi-series trend chart with a value axis, a time axis and a hover readout.
 * Lines break on nulls and on gaps in the data.
 */
export function Sparkline({ points, fields, unit = "", caption }: SparklineProps) {
  const [hover, setHover] = useState<number | null>(null);

  const model = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const p of points) {
      for (const f of fields) {
        const v = p[f.key];
        if (v === null) continue;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    if (!Number.isFinite(min) || points.length < 2) return null;
    // Round the axis outwards to whole numbers, with a little headroom
    const pad = Math.max(1, (max - min) * 0.08);
    min = Math.floor(min - pad);
    max = Math.ceil(max + pad);

    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    const span = Math.max(1, t1 - t0);
    const xr = (t: number) => (t - t0) / span;
    const yr = (v: number) => 1 - (v - min) / (max - min);

    const paths = fields.map((f) => {
      let d = "";
      let prevT: number | null = null;
      for (const p of points) {
        const v = p[f.key];
        if (v === null) {
          prevT = null;
          continue;
        }
        const move = prevT === null || p.t - prevT > MAX_GAP_MS;
        d += `${move ? "M" : "L"}${(xr(p.t) * W).toFixed(1)},${(yr(v) * H).toFixed(1)} `;
        prevT = p.t;
      }
      return { ...f, d };
    });
    return { min, max, t0, t1, span, xr, yr, paths };
  }, [points, fields]);

  if (!model) return null;

  const timeFormat = model.span > 1.5 * DAY ? "dd.MM." : "HH:mm";
  const yTicks = [model.max, (model.max + model.min) / 2, model.min];
  const xTicks = [model.t0, model.t0 + model.span / 2, model.t1];

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHover(nearestIndex(points, model.t0 + ratio * model.span));
  };

  const hovered = hover !== null && hover < points.length ? points[hover] : null;
  const hoverX = hovered ? model.xr(hovered.t) : 0;

  return (
    <figure className="mt-4">
      <div className="flex gap-1.5">
        {/* Value axis */}
        <div className="flex h-28 flex-col justify-between text-right text-[10px] leading-none tabular-nums text-muted-foreground">
          {yTicks.map((v, i) => (
            <span key={i}>
              {formatValue(v, 0)}
              {unit}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          {/* Plot */}
          <div
            className="relative h-28 cursor-crosshair touch-none"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full overflow-visible"
              role="img"
              aria-label={fields.map((f) => f.label).join(", ")}
            >
              {[0, 0.5, 1].map((k) => (
                <line
                  key={k}
                  x1={0}
                  x2={W}
                  y1={k * H}
                  y2={k * H}
                  stroke="hsl(var(--border))"
                  strokeWidth={1}
                  strokeDasharray={k === 1 ? undefined : "3 4"}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {model.paths.map((p) => (
                <path
                  key={p.key}
                  d={p.d}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>

            {hovered && (
              <>
                <div
                  className="pointer-events-none absolute inset-y-0 w-px bg-foreground/40"
                  style={{ left: `${hoverX * 100}%` }}
                />
                {fields.map((f) => {
                  const v = hovered[f.key];
                  if (v === null) return null;
                  return (
                    <div
                      key={f.key}
                      className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card"
                      style={{ left: `${hoverX * 100}%`, top: `${model.yr(v) * 100}%`, backgroundColor: f.color }}
                    />
                  );
                })}
                <div
                  role="status"
                  className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-lg border border-border bg-card px-2 py-1.5 text-[11px] shadow-md"
                  style={
                    hoverX > 0.5
                      ? { right: `calc(${(1 - hoverX) * 100}% + 8px)` }
                      : { left: `calc(${hoverX * 100}% + 8px)` }
                  }
                >
                  <div className="mb-0.5 font-medium tabular-nums text-foreground">{format(hovered.t, "dd.MM. HH:mm")}</div>
                  {fields.map((f) => (
                    <div key={f.key} className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: f.color }} />
                      {f.label}
                      <span className="ml-auto pl-2 font-semibold tabular-nums text-foreground">
                        {formatValue(hovered[f.key], 1)}
                        {hovered[f.key] === null ? "" : unit}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Time axis */}
          <div className="mt-1 flex justify-between text-[10px] leading-none tabular-nums text-muted-foreground">
            {xTicks.map((t, i) => (
              <span key={i}>{format(t, timeFormat)}</span>
            ))}
          </div>
        </div>
      </div>

      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex flex-wrap gap-x-3">
          {fields.map((f) => (
            <span key={f.key} className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 rounded" style={{ backgroundColor: f.color }} />
              {f.label}
            </span>
          ))}
        </span>
        {caption && <span>{caption}</span>}
      </figcaption>
    </figure>
  );
}
