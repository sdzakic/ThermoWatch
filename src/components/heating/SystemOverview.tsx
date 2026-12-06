import { useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertTriangle, DoorOpen, Flame, Power, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import {
  BUFFER_EMPTY_C,
  BUFFER_FULL_C,
  bufferChargePercent,
  tempColor,
  type BoilerStatusView,
} from "@/lib/boilerStatus";
import { formatValue, formatWithUnit, NO_VALUE } from "@/lib/format";
import { describeState, describeWarning } from "@/lib/codes";
import type { HistoryPoint } from "@/lib/history";
import type { HistoryNumericField } from "../../../shared/types/history";
import { EnergyPanel } from "./EnergyPanel";
import { Sparkline } from "./Sparkline";

type Part = "boiler" | "buffer" | "heating" | "pumps";

interface SystemOverviewProps {
  status: BoilerStatusView;
  /** History points of the currently selected range, for the sparklines */
  points: HistoryPoint[];
  /** Human label of the selected range, e.g. "24 hours" */
  rangeLabel: string;
}

const CARD = "hsl(var(--card))";
const BORDER = "hsl(var(--border))";
const HEAT = "hsl(var(--heating))";
const IDLE = "hsl(var(--idle))";

const FLAME_PATH = "M0,0 C-18,-8 -16,-30 -4,-42 C-4,-52 2,-58 4,-64 C8,-50 20,-40 18,-20 C17,-8 10,-2 0,0 Z";

// ── SVG building blocks ─────────────────────────────────────────────────

function Hotspot({
  part,
  selected,
  onSelect,
  label,
  ring,
  children,
}: {
  part: Part;
  selected: Part;
  onSelect: (part: Part) => void;
  label: string;
  ring: { x: number; y: number; w: number; h: number; r: number };
  children: ReactNode;
}) {
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(part);
    }
  };
  return (
    <g
      role="button"
      tabIndex={0}
      aria-pressed={selected === part}
      aria-label={label}
      className="so-hot"
      onClick={() => onSelect(part)}
      onKeyDown={onKeyDown}
    >
      <rect className="so-ring" x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx={ring.r} />
      {children}
    </g>
  );
}

function Pipe({ d, color, active }: { d: string; color: string; active: boolean }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={BORDER} strokeWidth={14} />
      <path d={d} stroke={color} strokeWidth={10} opacity={active ? 1 : 0.35} />
      {active && <path d={d} stroke="white" strokeWidth={3} opacity={0.75} className="so-flow" />}
    </g>
  );
}

function PumpSymbol({ x, y, on, label }: { x: number; y: number; on: boolean | null; label: string }) {
  const color = on ? "hsl(var(--primary))" : IDLE;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={19} fill={CARD} stroke={color} strokeWidth={3} />
      <g className={on ? "so-spin" : undefined} style={{ animationDuration: "1.2s" }}>
        {[0, 120, 240].map((a) => (
          <path key={a} d="M0,0 C4,-5 9,-7 12,-4 C9,-2 5,1 0,0 Z" fill={color} transform={`rotate(${a})`} />
        ))}
      </g>
      <circle r={3} fill={color} />
      <text y={38} textAnchor="middle" fontSize={13} fontWeight={600} className="fill-muted-foreground">
        {label}
      </text>
    </g>
  );
}

function TempPill({ x, y, value, color }: { x: number; y: number; value: number | null; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-34} y={-15} width={68} height={30} rx={15} fill={CARD} stroke={color} strokeWidth={2} />
      <text textAnchor="middle" y={5.5} fontSize={16} fontWeight={700} className="fill-foreground">
        {formatWithUnit(value, "°")}
      </text>
    </g>
  );
}

// ── Detail panel ────────────────────────────────────────────────────────

function Row({ label, value, accent }: { label: string; value: ReactNode; accent?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 border-b border-border/50 last:border-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums text-foreground" style={accent ? { color: accent } : undefined}>
        {value}
      </dd>
    </div>
  );
}

function OnOff({ on }: { on: 0 | 1 | boolean | null }) {
  const { t } = useTranslation();
  if (on === null) return <span className="text-muted-foreground">{NO_VALUE}</span>;
  return on ? (
    <span className="text-success">{t("common.on")}</span>
  ) : (
    <span className="text-muted-foreground">{t("common.off")}</span>
  );
}

// ── Main component ──────────────────────────────────────────────────────

export function SystemOverview({ status: s, points, rangeLabel }: SystemOverviewProps) {
  const { t, i18n } = useTranslation();
  const [selected, setSelected] = useState<Part>("boiler");

  const phaseLabel = t(`overview.phase.${s.phase}`);
  const stateMeaning = describeState(s.boilerState, i18n.language);
  const PhaseIcon = s.phase === "doorOpen" ? DoorOpen : s.phase === "embers" ? Sparkles : s.isBoilerRunning ? Flame : Power;
  const phaseTone =
    s.phase === "doorOpen" || s.phase === "embers"
      ? "bg-heating/10 text-heating"
      : s.isBoilerRunning
        ? "bg-heating/15 text-heating"
        : "bg-idle/15 text-muted-foreground";

  const boilerLoopOn = s.pumps.p1 === 1;
  const heatingLoopOn = s.pumps.p3 === 1 || s.pumps.pc1 === 1;
  const charge = bufferChargePercent(s.bufferTopTemp, s.bufferBottomTemp);
  const activeWarnings = s.warnings.filter((w) => w.active);

  // Flame size follows the firebox temperature (80 °C → small, 380 °C → full)
  const intensity = s.fireboxTemp === null ? 0.7 : Math.max(0.5, Math.min(1, (s.fireboxTemp - 60) / 240));
  const fanDuration = s.fanRpm && s.fanRpm > 0 ? `${Math.max(0.4, 2400 / s.fanRpm).toFixed(2)}s` : null;

  const supplyColor = tempColor(s.boilerTemp);
  const bufferTopColor = tempColor(s.bufferTopTemp);
  const bufferBottomColor = tempColor(s.bufferBottomTemp);

  const spark = (fields: { key: HistoryNumericField; color: string; label: string }[], unit = "°") => (
    <Sparkline points={points} fields={fields} unit={unit} caption={rangeLabel} />
  );

  const details: Record<Part, { title: string; body: ReactNode }> = {
    boiler: {
      title: t("overview.boiler"),
      body: (
        <>
          <dl>
            <Row
              label={t("overview.state")}
              value={
                <>
                  {phaseLabel}
                  {s.boilerState && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{s.boilerState}</span>}
                </>
              }
              accent={s.isBoilerRunning ? HEAT : undefined}
            />
            {stateMeaning && <p className="pb-1.5 text-[11px] leading-snug text-muted-foreground">{stateMeaning}</p>}
            <Row label={t("overview.boilerWater")} value={formatWithUnit(s.boilerTemp, " °C")} accent={supplyColor} />
            <Row label={t("overview.firebox")} value={formatWithUnit(s.fireboxTemp, " °C", 0)} />
            <Row label={t("overview.flueGas")} value={formatWithUnit(s.flueGasTemp, " °C", 0)} />
            <Row label={t("overview.oxygen")} value={formatWithUnit(s.oxygenLevel, " %")} />
            <Row label={t("overview.fan")} value={formatWithUnit(s.fanRpm, " rpm", 0)} />
            <Row label={t("overview.primaryAir")} value={formatWithUnit(s.primaryAir, " %")} />
            <Row label={t("overview.secondaryAir")} value={formatWithUnit(s.secondaryAir, " %")} />
            {s.power && <Row label={t("overview.power")} value={s.power} />}
          </dl>
          {spark([
            { key: "tk", color: HEAT, label: t("overview.boilerWater") },
            { key: "tdpl", color: "hsl(var(--muted-foreground))", label: t("overview.flueGas") },
          ])}
        </>
      ),
    },
    buffer: {
      title: t("overview.buffer"),
      body: (
        <>
          <dl>
            <Row label={t("overview.bufferTop")} value={formatWithUnit(s.bufferTopTemp, " °C")} accent={bufferTopColor} />
            <Row label={t("overview.bufferBottom")} value={formatWithUnit(s.bufferBottomTemp, " °C")} accent={bufferBottomColor} />
            <Row
              label={t("overview.spread")}
              value={
                s.bufferTopTemp !== null && s.bufferBottomTemp !== null
                  ? `${formatValue(s.bufferTopTemp - s.bufferBottomTemp)} °C`
                  : NO_VALUE
              }
            />
            <Row label={t("overview.charge")} value={charge === null ? NO_VALUE : `≈ ${charge} %`} />
          </dl>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            {t("overview.chargeHint", { empty: BUFFER_EMPTY_C, full: BUFFER_FULL_C })}
          </p>
          <EnergyPanel top={s.bufferTopTemp} bottom={s.bufferBottomTemp} points={points} />
          {spark([
            { key: "tak1", color: bufferTopColor, label: t("overview.bufferTop") },
            { key: "tak2", color: bufferBottomColor, label: t("overview.bufferBottom") },
          ])}
        </>
      ),
    },
    heating: {
      title: t("overview.heating"),
      body: (
        <>
          <dl>
            <Row label={t("overview.room")} value={formatWithUnit(s.roomTemp, " °C")} />
            <Row
              label={t("overview.target")}
              value={
                s.roomTarget === null ? (
                  NO_VALUE
                ) : (
                  <>
                    {formatValue(s.roomTarget)} °C
                    {s.roomTempCorrection !== null && s.roomTempCorrection !== 0 && (
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                        ({formatValue(s.roomTempSetting)} {s.roomTempCorrection > 0 ? "+" : "−"}{" "}
                        {formatValue(Math.abs(s.roomTempCorrection))})
                      </span>
                    )}
                  </>
                )
              }
            />
            <Row label={t("overview.circuit")} value={<OnOff on={s.circuitOn} />} />
            <Row
              label={t("overview.mode")}
              value={s.nightMode === null ? NO_VALUE : s.nightMode ? t("overview.night") : t("overview.day")}
            />
            <Row label={t("overview.flowSetpoint")} value={formatWithUnit(s.flowSetpoint, " °C")} />
            <Row label={t("overview.flowTemp")} value={formatWithUnit(s.flowTemp, " °C")} />
            <Row label={t("overview.outdoor")} value={formatWithUnit(s.outdoorTemp, " °C")} />
          </dl>
          {spark([{ key: "tsob", color: "hsl(var(--success))", label: t("overview.room") }])}
        </>
      ),
    },
    pumps: {
      title: t("overview.pumps"),
      body: (
        <dl>
          {(
            [
              ["p1", t("pump.names.p1"), s.pumpDemand.p1],
              ["p2", t("pump.names.p2"), s.pumpDemand.p2],
              ["p3", t("pump.names.p3"), s.pumpDemand.p3],
              ["pc1", t("pump.names.pc1"), null],
            ] as const
          ).map(([key, name, demand]) => (
            <Row
              key={key}
              label={name}
              value={
                <>
                  <OnOff on={s.pumps[key]} />
                  {demand === 1 && (
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">· {t("overview.demand")}</span>
                  )}
                </>
              }
            />
          ))}
        </dl>
      ),
    },
  };

  const tabs: Part[] = ["boiler", "buffer", "heating", "pumps"];

  return (
    <section className="glass-card overflow-hidden">
      {/* Header: title, state, warnings */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 pt-4 sm:pt-5">
        <h3 className="text-sm font-medium text-muted-foreground">{t("diagram.systemOverview")}</h3>
        <span
          title={stateMeaning ?? undefined}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${phaseTone}`}
        >
          <PhaseIcon className={`h-4 w-4 ${s.isBoilerRunning ? "so-pulse" : ""}`} />
          {phaseLabel}
          {s.boilerState && <span className="font-mono text-xs font-normal opacity-80">{s.boilerState}</span>}
        </span>
        {stateMeaning && <span className="hidden text-xs text-muted-foreground md:inline">{stateMeaning}</span>}
        {activeWarnings.map((w) => {
          const meaning = describeWarning(w.code, i18n.language);
          const label = meaning ? `${meaning.split(" — ")[0]} (${w.code})` : w.code;
          return (
            <span
              key={w.code}
              title={[meaning, t("overview.warningHint", { raw: w.raw })].filter(Boolean).join(" · ")}
              className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {w.at === null ? label : t("overview.warningSince", { code: label, time: format(w.at, "dd.MM. HH:mm") })}
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {/* Diagram */}
        <div className="flex items-center overflow-x-auto px-2 sm:px-4 py-2">
          <svg
            viewBox="0 0 960 430"
            className="w-full min-w-[640px] select-none"
            role="group"
            aria-label={t("diagram.systemOverview")}
          >
            <defs>
              <linearGradient id="so-tank" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={tempColor(s.bufferTopTemp)} />
                <stop offset="100%" stopColor={tempColor(s.bufferBottomTemp)} />
              </linearGradient>
              <linearGradient id="so-shine" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="white" stopOpacity="0.35" />
                <stop offset="35%" stopColor="white" stopOpacity="0" />
                <stop offset="100%" stopColor="black" stopOpacity="0.12" />
              </linearGradient>
              <radialGradient id="so-fire" cx="50%" cy="100%" r="90%">
                <stop offset="0%" stopColor="hsl(35 100% 55%)" stopOpacity="0.9" />
                <stop offset="100%" stopColor="hsl(15 90% 30%)" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="so-body" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--secondary))" />
                <stop offset="100%" stopColor="hsl(var(--muted))" />
              </linearGradient>
            </defs>

            {/* Pipes (drawn first, under the components) */}
            <Pipe d="M240,160 H430" color={supplyColor} active={boilerLoopOn} />
            <Pipe d="M430,360 H240" color={bufferBottomColor} active={boilerLoopOn} />
            <Pipe d="M550,160 H700 V318 H765" color={bufferTopColor} active={heatingLoopOn} />
            <Pipe d="M765,360 H550" color={tempColor(s.roomTemp === null ? null : Math.max(s.roomTemp, 30))} active={heatingLoopOn} />

            {/* ── Boiler ── */}
            <Hotspot
              part="boiler"
              selected={selected}
              onSelect={setSelected}
              label={t("overview.boiler")}
              ring={{ x: 38, y: 22, w: 214, h: 380, r: 26 }}
            >
              {/* Flue */}
              <rect x={184} y={50} width={28} height={64} rx={4} fill="url(#so-body)" stroke={BORDER} strokeWidth={2} />
              <rect x={178} y={44} width={40} height={10} rx={4} fill="hsl(var(--muted-foreground))" opacity={0.5} />
              {s.isBoilerRunning &&
                [0, 1, 2].map((i) => (
                  <circle
                    key={i}
                    cx={198}
                    cy={38}
                    r={5}
                    className="so-smoke fill-muted-foreground"
                    style={{ animationDelay: `${i * 1.1}s` }}
                  />
                ))}
              <text x={172} y={72} textAnchor="end" fontSize={12} className="fill-muted-foreground">
                {t("overview.flueGas")}
              </text>
              <text x={172} y={92} textAnchor="end" fontSize={18} fontWeight={700} className="fill-foreground">
                {formatWithUnit(s.flueGasTemp, "°", 0)}
              </text>

              {/* Body */}
              <rect x={50} y={110} width={190} height={285} rx={18} fill="url(#so-body)" stroke={BORDER} strokeWidth={2.5} />
              <rect x={50} y={110} width={190} height={285} rx={18} fill="url(#so-shine)" />

              {/* Loading chamber */}
              <rect x={70} y={128} width={150} height={100} rx={10} fill="hsl(20 25% 12%)" stroke="hsl(20 15% 30%)" strokeWidth={2} />
              <text x={82} y={150} fontSize={12} fill="hsl(30 30% 75%)">
                {t("overview.boilerWater")}
              </text>
              <text x={82} y={196} fontSize={40} fontWeight={700} fill={tempColor(s.boilerTemp)}>
                {formatWithUnit(s.boilerTemp, "°")}
              </text>

              {/* Combustion chamber */}
              <rect x={70} y={246} width={150} height={100} rx={10} fill="hsl(20 30% 9%)" stroke="hsl(20 15% 30%)" strokeWidth={2} />
              {s.isBoilerRunning ? (
                <>
                  <rect x={70} y={246} width={150} height={100} rx={10} fill="url(#so-fire)" className="so-pulse" />
                  {[
                    { x: 112, k: 0.7, d: "0s" },
                    { x: 145, k: 1, d: "0.35s" },
                    { x: 178, k: 0.75, d: "0.7s" },
                  ].map((f) => (
                    <g key={f.x} transform={`translate(${f.x} 342) scale(${(f.k * intensity).toFixed(2)})`}>
                      <path d={FLAME_PATH} fill="hsl(22 95% 52%)" className="so-flame" style={{ animationDelay: f.d }} />
                      <path d={FLAME_PATH} fill="hsl(45 100% 62%)" transform="scale(0.55)" className="so-flame" style={{ animationDelay: f.d, animationDuration: "0.9s" }} />
                    </g>
                  ))}
                </>
              ) : (
                s.fireboxTemp !== null &&
                s.fireboxTemp > 100 && <ellipse cx={145} cy={336} rx={48} ry={8} fill="hsl(15 90% 45%)" opacity={0.6} className="so-pulse" />
              )}
              <text x={82} y={268} fontSize={12} fill="hsl(30 30% 75%)">
                {t("overview.firebox")}
              </text>
              <text x={208} y={270} textAnchor="end" fontSize={18} fontWeight={700} fill="white">
                {formatWithUnit(s.fireboxTemp, "°", 0)}
              </text>

              {/* Fan + oxygen */}
              <g transform="translate(86 371)">
                <circle r={12} fill={CARD} stroke={BORDER} strokeWidth={1.5} />
                <g className={fanDuration ? "so-spin" : undefined} style={fanDuration ? { animationDuration: fanDuration } : undefined}>
                  {[0, 90, 180, 270].map((a) => (
                    <path key={a} d="M0,0 C3,-4 7,-6 9,-3 C6,-1 3,1 0,0 Z" transform={`rotate(${a})`} className="fill-muted-foreground" />
                  ))}
                </g>
              </g>
              <text x={104} y={376} fontSize={13} className="fill-muted-foreground">
                {formatWithUnit(s.fanRpm, " rpm", 0)}
              </text>
              <text x={226} y={376} textAnchor="end" fontSize={13} className="fill-muted-foreground">
                O₂ {formatWithUnit(s.oxygenLevel, "%")}
              </text>
              <text x={50} y={102} fontSize={13} fontWeight={600} letterSpacing={1} className="fill-muted-foreground">
                {t("overview.boiler").toUpperCase()}
              </text>
            </Hotspot>

            {/* ── Buffer tank ── */}
            <Hotspot
              part="buffer"
              selected={selected}
              onSelect={setSelected}
              label={t("overview.buffer")}
              ring={{ x: 418, y: 46, w: 144, h: 366, r: 70 }}
            >
              <rect x={430} y={80} width={120} height={320} rx={58} fill="url(#so-tank)" stroke={BORDER} strokeWidth={2.5} />
              <rect x={430} y={80} width={120} height={320} rx={58} fill="url(#so-shine)" />
              {[160, 240, 320].map((y) => (
                <line key={y} x1={442} x2={538} y1={y} y2={y} stroke="white" strokeOpacity={0.25} strokeDasharray="3 6" />
              ))}
              <text x={490} y={138} textAnchor="middle" fontSize={26} fontWeight={700} fill="white">
                {formatWithUnit(s.bufferTopTemp, "°")}
              </text>
              <text x={490} y={236} textAnchor="middle" fontSize={34} fontWeight={800} fill="white">
                {charge === null ? NO_VALUE : `${charge}%`}
              </text>
              <text x={490} y={256} textAnchor="middle" fontSize={12} fill="white" opacity={0.85}>
                {t("overview.chargeShort")}
              </text>
              <text x={490} y={366} textAnchor="middle" fontSize={26} fontWeight={700} fill="white">
                {formatWithUnit(s.bufferBottomTemp, "°")}
              </text>
              <text x={490} y={68} textAnchor="middle" fontSize={13} fontWeight={600} letterSpacing={1} className="fill-muted-foreground">
                {t("overview.buffer").toUpperCase()}
              </text>
            </Hotspot>

            {/* ── House / heating circuit ── */}
            <Hotspot
              part="heating"
              selected={selected}
              onSelect={setSelected}
              label={t("overview.heating")}
              ring={{ x: 706, y: 46, w: 238, h: 366, r: 26 }}
            >
              <path d="M716,160 L825,72 L934,160 Z" fill="url(#so-body)" stroke={BORDER} strokeWidth={2.5} strokeLinejoin="round" />
              <rect x={734} y={160} width={182} height={235} rx={6} fill={CARD} stroke={BORDER} strokeWidth={2.5} />
              <text x={825} y={136} textAnchor="middle" fontSize={13} fontWeight={600} letterSpacing={1} className="fill-muted-foreground">
                {t("overview.room").toUpperCase()}
              </text>
              <text x={825} y={226} textAnchor="middle" fontSize={44} fontWeight={800} className="fill-foreground">
                {formatWithUnit(s.roomTemp, "°")}
              </text>
              <text x={825} y={252} textAnchor="middle" fontSize={14} className="fill-muted-foreground">
                {t("overview.target")} {formatWithUnit(s.roomTarget, "°")}
              </text>
              {s.roomTemp !== null && s.roomTarget !== null && s.roomTemp < s.roomTarget && (
                <text x={825} y={274} textAnchor="middle" fontSize={13} fontWeight={600} fill={HEAT}>
                  {t("overview.below", { delta: formatValue(s.roomTarget - s.roomTemp) })}
                </text>
              )}
              {/* Radiator */}
              <g>
                {Array.from({ length: 8 }, (_, i) => (
                  <rect
                    key={i}
                    x={767 + i * 15}
                    y={302}
                    width={11}
                    height={70}
                    rx={5}
                    fill={heatingLoopOn ? bufferTopColor : IDLE}
                    opacity={heatingLoopOn ? 0.95 : 0.45}
                    className={heatingLoopOn ? "so-pulse" : undefined}
                    style={heatingLoopOn ? { animationDelay: `${i * 0.12}s` } : undefined}
                  />
                ))}
              </g>
            </Hotspot>

            {/* ── Pumps and pipe temperatures (on top of the pipes) ── */}
            <Hotspot
              part="pumps"
              selected={selected}
              onSelect={setSelected}
              label={t("overview.pumps")}
              ring={{ x: 308, y: 332, w: 56, h: 74, r: 18 }}
            >
              <PumpSymbol x={336} y={360} on={boilerLoopOn} label="P1" />
            </Hotspot>
            <Hotspot
              part="pumps"
              selected={selected}
              onSelect={setSelected}
              label={t("overview.pumps")}
              ring={{ x: 597, y: 132, w: 56, h: 74, r: 18 }}
            >
              <PumpSymbol x={625} y={160} on={heatingLoopOn} label="P3" />
            </Hotspot>
            <TempPill x={336} y={160} value={s.boilerTemp} color={supplyColor} />
          </svg>
        </div>

        {/* Detail panel */}
        <aside className="border-t lg:border-t-0 lg:border-l border-border/60 bg-secondary/20 p-4 sm:p-5">
          <div role="tablist" aria-label={t("overview.details")} className="mb-3 flex gap-1 rounded-xl bg-secondary/60 p-1">
            {tabs.map((part) => (
              <button
                key={part}
                role="tab"
                aria-selected={selected === part}
                onClick={() => setSelected(part)}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                  selected === part
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {details[part].title}
              </button>
            ))}
          </div>
          <div key={selected} className="so-fade">
            {details[selected].body}
          </div>
        </aside>
      </div>
    </section>
  );
}
