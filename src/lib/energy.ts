/**
 * Energy estimates for the buffer tank and the firewood needed to charge it.
 * Everything here is an approximation: two sensors cannot see the real temperature
 * layers in the tank, and firewood varies from log to log.
 */

import type { HistoryPoint } from "./history";

/** Centrometal CAS 1503 buffer tank: water content in litres. */
export const BUFFER_VOLUME_L = 1426;

/** Heat capacity of water around 60 °C: 4.186 kJ/(kg·K) × 0.983 kg/l, in kWh/(l·K). */
const WATER_KWH_PER_L_K = (4.186 * 0.983) / 3600;

/** Energy to warm the whole buffer by 1 °C, in kWh (≈ 1.63). */
export const BUFFER_KWH_PER_K = BUFFER_VOLUME_L * WATER_KWH_PER_L_K;

/** Share of the wood's energy that ends up in the water (the BioTec-L is rated above 90 %). */
export const BOILER_EFFICIENCY = 0.9;

/** Solid wood in one stacked cubic metre of split logs. */
const SOLID_PER_STACKED_M3 = 0.65;

/** Energy needed to evaporate the water in the wood, kWh per kg of water. */
const EVAPORATION_KWH_PER_KG = 0.68;

export interface WoodType {
    id: string;
    name: { en: string; hr: string };
    /** Oven-dry density of solid wood, kg/m³ */
    dryDensity: number;
    /** Net calorific value of oven-dry wood, kWh/kg */
    dryKwhPerKg: number;
}

const HARDWOOD_KWH = 5.1;
const SOFTWOOD_KWH = 5.3;

export const WOOD_TYPES: WoodType[] = [
    { id: "hornbeam", name: { en: "Hornbeam", hr: "Grab" }, dryDensity: 750, dryKwhPerKg: HARDWOOD_KWH },
    { id: "locust", name: { en: "Black locust", hr: "Bagrem" }, dryDensity: 730, dryKwhPerKg: HARDWOOD_KWH },
    { id: "beech", name: { en: "Beech", hr: "Bukva" }, dryDensity: 680, dryKwhPerKg: HARDWOOD_KWH },
    { id: "oak", name: { en: "Oak", hr: "Hrast" }, dryDensity: 660, dryKwhPerKg: HARDWOOD_KWH },
    { id: "ash", name: { en: "Ash", hr: "Jasen" }, dryDensity: 650, dryKwhPerKg: HARDWOOD_KWH },
    { id: "birch", name: { en: "Birch", hr: "Breza" }, dryDensity: 610, dryKwhPerKg: HARDWOOD_KWH },
    { id: "pine", name: { en: "Pine", hr: "Bor" }, dryDensity: 490, dryKwhPerKg: SOFTWOOD_KWH },
    { id: "spruce", name: { en: "Spruce", hr: "Smreka" }, dryDensity: 430, dryKwhPerKg: SOFTWOOD_KWH },
    { id: "fir", name: { en: "Fir", hr: "Jela" }, dryDensity: 410, dryKwhPerKg: SOFTWOOD_KWH },
    { id: "poplar", name: { en: "Poplar", hr: "Topola" }, dryDensity: 410, dryKwhPerKg: HARDWOOD_KWH },
];

/** Water content as a share of the total weight. */
export const MOISTURE_LEVELS = [15, 20, 30, 40] as const;

export const DEFAULT_WOOD = "beech";
export const DEFAULT_MOISTURE = 20;

export function woodById(id: string): WoodType {
    return WOOD_TYPES.find((w) => w.id === id) ?? WOOD_TYPES.find((w) => w.id === DEFAULT_WOOD)!;
}

/** Net energy in one kg of wood at the given moisture (percent of total weight), kWh. */
export function woodKwhPerKg(wood: WoodType, moisturePct: number): number {
    const w = moisturePct / 100;
    return wood.dryKwhPerKg * (1 - w) - EVAPORATION_KWH_PER_KG * w;
}

/** Net energy in one stacked cubic metre of split logs at the given moisture, kWh. */
export function woodKwhPerStackedM3(wood: WoodType, moisturePct: number): number {
    const w = moisturePct / 100;
    const kgPerSolidM3 = wood.dryDensity / (1 - w);
    return SOLID_PER_STACKED_M3 * kgPerSolidM3 * woodKwhPerKg(wood, moisturePct);
}

/** Kilograms of wood to burn to deliver `kwh` of heat to the water. */
export function woodKgFor(kwh: number, wood: WoodType, moisturePct: number): number {
    return kwh / (woodKwhPerKg(wood, moisturePct) * BOILER_EFFICIENCY);
}

export function bufferMeanTemp(top: number | null, bottom: number | null): number | null {
    return top === null || bottom === null ? null : (top + bottom) / 2;
}

/** Energy held in the buffer between two mean temperatures, kWh (never negative). */
export function bufferEnergyKwh(fromC: number, toC: number): number {
    return Math.max(0, toC - fromC) * BUFFER_KWH_PER_K;
}

const RATE_WINDOW_MS = 45 * 60 * 1000;
const RATE_MIN_SPAN_MS = 15 * 60 * 1000;
const RATE_MAX_AGE_MS = 20 * 60 * 1000;

/**
 * Net power flowing into (+) or out of (−) the buffer, in kW, from how its mean
 * temperature moved over roughly the last 45 minutes. Null when the history is too
 * short, too old or has a gap.
 */
export function bufferPowerKw(points: HistoryPoint[], now: number = Date.now()): number | null {
    const usable = points.filter((p) => p.tak1 !== null && p.tak2 !== null);
    const last = usable[usable.length - 1];
    if (!last || now - last.t > RATE_MAX_AGE_MS) return null;
    const first = usable.find((p) => p.t >= last.t - RATE_WINDOW_MS);
    if (!first || last.t - first.t < RATE_MIN_SPAN_MS) return null;
    const mean = (p: HistoryPoint) => ((p.tak1 as number) + (p.tak2 as number)) / 2;
    const hours = (last.t - first.t) / 3_600_000;
    return ((mean(last) - mean(first)) * BUFFER_KWH_PER_K) / hours;
}
