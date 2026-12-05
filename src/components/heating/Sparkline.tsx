import { useMemo } from "react";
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

const W = 260;
const H = 64;
const PAD = 4;

/** Small multi-series trend line. Lines break on nulls and on gaps in the data. */
export function Sparkline({ points, fields, unit = "", caption }: SparklineProps) {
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
    if (max - min < 1) {
      min -= 0.5;
      max += 0.5;
    }
    const t0 = points[0].t;
    const span = Math.max(1, points[points.length - 1].t - t0);
    const x = (t: number) => PAD + ((t - t0) / span) * (W - 2 * PAD);
    const y = (v: number) => H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD);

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
        d += `${move ? "M" : "L"}${x(p.t).toFixed(1)},${y(v).toFixed(1)} `;
        prevT = p.t;
      }
      return { ...f, d };
    });
    return { min, max, paths };
  }, [points, fields]);

  if (!model) return null;

  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={fields.map((f) => f.label).join(", ")}>
        {model.paths.map((p) => (
          <path key={p.key} d={p.d} fill="none" stroke={p.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="flex flex-wrap gap-x-3">
          {fields.map((f) => (
            <span key={f.key} className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 rounded" style={{ backgroundColor: f.color }} />
              {f.label}
            </span>
          ))}
        </span>
        <span className="tabular-nums">
          {formatValue(model.min, 0)}–{formatValue(model.max, 0)}
          {unit}
          {caption ? ` · ${caption}` : ""}
        </span>
      </figcaption>
    </figure>
  );
}
