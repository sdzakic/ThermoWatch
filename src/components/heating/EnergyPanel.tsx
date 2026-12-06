import { useEffect, useState } from "react";
import { Minus, Plus, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BUFFER_EMPTY_C, BUFFER_FULL_C } from "@/lib/boilerStatus";
import {
  BOILER_EFFICIENCY,
  BUFFER_VOLUME_L,
  DEFAULT_MOISTURE,
  DEFAULT_WOOD,
  MOISTURE_LEVELS,
  WOOD_TYPES,
  bufferEnergyKwh,
  bufferMeanTemp,
  bufferPowerKw,
  woodById,
  woodKgFor,
  woodKwhPerKg,
  woodKwhPerStackedM3,
} from "@/lib/energy";
import { formatValue } from "@/lib/format";
import type { HistoryPoint } from "@/lib/history";

interface EnergyPanelProps {
  top: number | null;
  bottom: number | null;
  points: HistoryPoint[];
}

interface Prefs {
  wood: string;
  moisture: number;
  target: number;
}

const STORAGE_KEY = "thermowatch.energy";
const TARGET_MIN = 40;
const TARGET_MAX = 90;
const DEFAULTS: Prefs = { wood: DEFAULT_WOOD, moisture: DEFAULT_MOISTURE, target: BUFFER_FULL_C };
/** Below this the buffer is considered steady rather than charging or discharging. */
const STEADY_KW = 0.4;

function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Prefs>;
    return {
      wood: typeof saved.wood === "string" ? saved.wood : DEFAULTS.wood,
      moisture: typeof saved.moisture === "number" ? saved.moisture : DEFAULTS.moisture,
      target:
        typeof saved.target === "number" ? Math.max(TARGET_MIN, Math.min(TARGET_MAX, saved.target)) : DEFAULTS.target,
    };
  } catch {
    return DEFAULTS;
  }
}

function duration(hours: number, t: (key: string, opts?: Record<string, unknown>) => string): string {
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return t("energy.minutes", { m: Math.max(5, Math.round(minutes / 5) * 5) });
  if (minutes < 600) return t("energy.hoursMinutes", { h: Math.floor(minutes / 60), m: Math.round((minutes % 60) / 10) * 10 });
  return t("energy.hours", { h: Math.round(minutes / 60) });
}

const selectClass =
  "rounded-md border border-border/70 bg-card px-1.5 py-0.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";

/** Stored heat, what is still missing to a chosen temperature, and the firewood that takes. */
export function EnergyPanel({ top, bottom, points }: EnergyPanelProps) {
  const { t, i18n } = useTranslation();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Storage unavailable (private mode): the choice just is not remembered
    }
  }, [prefs]);

  const mean = bufferMeanTemp(top, bottom);
  if (mean === null) return null;

  const lang = i18n.language.startsWith("hr") ? "hr" : "en";
  const wood = woodById(prefs.wood);
  const stored = bufferEnergyKwh(BUFFER_EMPTY_C, mean);
  const capacity = bufferEnergyKwh(BUFFER_EMPTY_C, prefs.target);
  const missing = bufferEnergyKwh(mean, prefs.target);
  const kg = woodKgFor(missing, wood, prefs.moisture);
  const fill = capacity > 0 ? Math.min(100, (stored / capacity) * 100) : 100;

  const power = bufferPowerKw(points);
  const charging = power !== null && power > STEADY_KW;
  const discharging = power !== null && power < -STEADY_KW;
  let outlook: string | null = null;
  if (charging && missing > 0) {
    const h = missing / power;
    if (h <= 48) outlook = t("energy.reachedIn", { time: duration(h, t), target: prefs.target });
  } else if (discharging && stored > 0) {
    const h = stored / -power;
    if (h <= 72) outlook = t("energy.lastsFor", { time: duration(h, t), empty: BUFFER_EMPTY_C });
  }

  const setTarget = (delta: number) =>
    setPrefs((p) => ({ ...p, target: Math.max(TARGET_MIN, Math.min(TARGET_MAX, p.target + delta)) }));

  return (
    <section aria-label={t("energy.title")} className="mt-3 rounded-xl border border-border/60 bg-card/60 p-3">
      <header className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Zap className="h-3.5 w-3.5 text-heating" />
          {t("energy.title")}
        </h4>
        {power !== null && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
              charging ? "bg-heating/10 text-heating" : discharging ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"
            }`}
            title={t("energy.powerHint")}
          >
            {charging ? <TrendingUp className="h-3 w-3" /> : discharging ? <TrendingDown className="h-3 w-3" /> : null}
            {charging || discharging
              ? `${power > 0 ? "+" : "−"}${formatValue(Math.abs(power))} kW`
              : t("energy.steady")}
          </span>
        )}
      </header>

      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tabular-nums text-foreground">≈ {formatValue(stored, 0)}</span>
        <span className="text-sm font-medium text-foreground">kWh</span>
        <span className="text-xs text-muted-foreground">{t("energy.stored")}</span>
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fill)}
        aria-label={t("energy.ofCapacity", { capacity: formatValue(capacity, 0), target: prefs.target })}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div className="h-full rounded-full bg-heating transition-[width] duration-500" style={{ width: `${fill}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        {t("energy.ofCapacity", { capacity: formatValue(capacity, 0), target: prefs.target })}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/50 pt-2.5">
        <span className="text-xs text-muted-foreground">{t("energy.target")}</span>
        <span className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTarget(-5)}
            disabled={prefs.target <= TARGET_MIN}
            aria-label={t("energy.lower")}
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center text-sm font-semibold tabular-nums text-foreground">{prefs.target} °C</span>
          <button
            type="button"
            onClick={() => setTarget(5)}
            disabled={prefs.target >= TARGET_MAX}
            aria-label={t("energy.raise")}
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </span>
      </div>

      {missing > 0 ? (
        <dl className="mt-1.5 space-y-1 text-xs text-muted-foreground">
          <div className="flex items-baseline justify-between gap-2">
            <dt>{t("energy.missing")}</dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">≈ {formatValue(missing, 0)} kWh</dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt>{t("energy.ofWood")}</dt>
            <dd className="text-sm font-semibold tabular-nums text-heating">≈ {formatValue(kg, kg < 10 ? 1 : 0)} kg</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1.5 text-sm font-medium text-success">{t("energy.reached")}</p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <select
          aria-label={t("energy.wood")}
          value={wood.id}
          onChange={(e) => setPrefs((p) => ({ ...p, wood: e.target.value }))}
          className={selectClass}
        >
          {WOOD_TYPES.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name[lang]}
            </option>
          ))}
        </select>
        <select
          aria-label={t("energy.moisture")}
          value={prefs.moisture}
          onChange={(e) => setPrefs((p) => ({ ...p, moisture: Number(e.target.value) }))}
          className={selectClass}
        >
          {MOISTURE_LEVELS.map((m) => (
            <option key={m} value={m}>
              {t("energy.moistureOption", { pct: m })}
            </option>
          ))}
        </select>
        <span className="tabular-nums">
          {formatValue(woodKwhPerKg(wood, prefs.moisture))} kWh/kg ·{" "}
          {formatValue(Math.round(woodKwhPerStackedM3(wood, prefs.moisture) / 10) * 10, 0)} kWh/{t("energy.stackedM3")}
        </span>
      </div>

      {outlook && <p className="mt-2 text-xs font-medium text-foreground">{outlook}</p>}

      <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
        {t("energy.hint", {
          volume: BUFFER_VOLUME_L,
          empty: BUFFER_EMPTY_C,
          efficiency: Math.round(BOILER_EFFICIENCY * 100),
        })}
      </p>
    </section>
  );
}
