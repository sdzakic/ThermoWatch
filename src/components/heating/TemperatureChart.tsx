import { useEffect, useMemo, useRef, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { HISTORY_RANGES, buildChartRows, type HistoryPoint, type HistoryRange } from "@/lib/history";
import { formatDateTime, formatValue, NO_VALUE } from "@/lib/format";

interface TemperatureChartProps {
  points: HistoryPoint[];
  rangeStart: number;
  rangeEnd: number;
  timeRange: HistoryRange;
  onTimeRangeChange: (range: HistoryRange) => void;
  loading?: boolean;
  error?: string | null;
}

const TICK_COUNT = 6;

/** Auto Y domain padded by `pad` degrees, robust to an axis with no data. */
const paddedDomain = (pad: number): [(min: number) => number, (max: number) => number] => [
  (min) => (Number.isFinite(min) ? Math.floor(min - pad) : 0),
  (max) => (Number.isFinite(max) ? Math.ceil(max + pad) : 100),
];

const axisProps = {
  tick: { fontSize: 11, fill: "hsl(var(--muted-foreground))" },
  axisLine: { stroke: "hsl(var(--border))" },
  tickLine: { stroke: "hsl(var(--border))" },
};

export function TemperatureChart({
  points,
  rangeStart,
  rangeEnd,
  timeRange,
  onTimeRangeChange,
  loading = false,
  error = null,
}: TemperatureChartProps) {
  const [isRangeOpen, setIsRangeOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();

  // Close the range menu on outside click
  useEffect(() => {
    if (!isRangeOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setIsRangeOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [isRangeOpen]);

  const rows = useMemo(() => buildChartRows(points), [points]);
  const hasRoom = useMemo(() => rows.some((r) => r.tsob !== null), [rows]);
  const hasData = useMemo(
    () => rows.some((r) => r.tk !== null || r.tlo !== null || r.tdpl !== null || r.tak1 !== null || r.tak2 !== null || r.tsob !== null),
    [rows]
  );

  const ticks = useMemo(() => {
    const step = (rangeEnd - rangeStart) / (TICK_COUNT - 1);
    return Array.from({ length: TICK_COUNT }, (_, i) => Math.round(rangeStart + i * step));
  }, [rangeStart, rangeEnd]);

  const tickFormat = timeRange === "7d" ? "dd.MM." : "HH:mm";

  const caption = points.length
    ? `${formatDateTime(points[0].t)} – ${formatDateTime(points[points.length - 1].t)}`
    : null;

  let emptyMessage: string | null = null;
  if (error) emptyMessage = t(`index.${error}`);
  else if (loading && !hasData) emptyMessage = t("chart.loading");
  else if (!hasData) emptyMessage = t("chart.collecting");

  return (
    <div className="glass-card p-4 sm:p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-muted-foreground">{t("chart.temperatureHistory")}</h3>

        {/* Time range selector */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setIsRangeOpen(!isRangeOpen)}
            aria-haspopup="listbox"
            aria-expanded={isRangeOpen}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/50 hover:bg-secondary text-sm text-foreground transition-colors"
          >
            {t(`chart.range.${timeRange}`)}
            <ChevronDown className={`w-4 h-4 transition-transform ${isRangeOpen ? "rotate-180" : ""}`} />
          </button>

          {isRangeOpen && (
            <div
              role="listbox"
              className="absolute right-0 top-full mt-1 py-1 bg-card border border-border rounded-lg shadow-lg z-10 min-w-28"
            >
              {HISTORY_RANGES.map((range) => (
                <button
                  key={range}
                  role="option"
                  aria-selected={range === timeRange}
                  onClick={() => {
                    onTimeRangeChange(range);
                    setIsRangeOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left text-sm hover:bg-secondary transition-colors ${range === timeRange ? "text-primary font-medium" : "text-foreground"
                    }`}
                >
                  {t(`chart.range.${range}`)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chart */}
      <div className="h-64 sm:h-80">
        {emptyMessage ? (
          <div className="h-full flex items-center justify-center text-center px-6">
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 5, right: hasRoom ? 0 : 5, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={[rangeStart, rangeEnd]}
                ticks={ticks}
                tickFormatter={(value: number) => format(value, tickFormat)}
                {...axisProps}
              />
              <YAxis
                yAxisId="left"
                domain={paddedDomain(5)}
                allowDecimals={false}
                tickFormatter={(value) => `${value}°`}
                {...axisProps}
              />
              {hasRoom && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={paddedDomain(1)}
                  allowDecimals={false}
                  tickFormatter={(value) => `${value}°`}
                  width={35}
                  {...axisProps}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                  boxShadow: "var(--shadow-md)",
                }}
                labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 500 }}
                itemStyle={{ fontSize: 12 }}
                labelFormatter={(label) => (typeof label === "number" ? formatDateTime(label) : String(label ?? ""))}
                formatter={(value) => (typeof value === "number" ? `${formatValue(value, 2)}°C` : NO_VALUE)}
              />
              <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} iconType="line" />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="tk"
                name={t("chart.boiler")}
                stroke="hsl(var(--heating))"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="tlo"
                name={t("chart.firebox")}
                stroke="hsl(var(--destructive))"
                strokeWidth={1.5}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="tdpl"
                name={t("chart.flueGas")}
                stroke="hsl(var(--muted-foreground))"
                strokeWidth={1.5}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="tak1"
                name={t("chart.bufferTop")}
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="tak2"
                name={t("chart.bufferBottom")}
                stroke="hsl(var(--cooling))"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
              {hasRoom && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="tsob"
                  name={t("chart.roomRightAxis")}
                  stroke="hsl(var(--success))"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                  strokeDasharray="5 5"
                  connectNulls={false}
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Time range of the actual data */}
      <div className="mt-3 text-center text-xs text-muted-foreground">{caption ?? NO_VALUE}</div>
    </div>
  );
}
