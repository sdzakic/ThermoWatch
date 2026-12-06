import {
    boilerPhase,
    phaseHasFire,
    type BoilerPhase,
    parsePumpValue,
    parseRawValue,
    parseSensorValue,
} from "../../shared/types/history";
import type { StatusParam } from "../../shared/types/status";

type Params = Partial<Record<string, StatusParam | undefined>>;

/** A warning register (W11, W12, …). Value format: one letter + hex unix time, e.g. "P6B14A86E". */
export interface BoilerWarning {
    /** Register name, e.g. "W11" */
    code: string;
    /** Raw value as reported */
    raw: string;
    /** true when the flag letter is "P" (interpreted as: warning raised and not yet cleared) */
    active: boolean;
    /** Time encoded in the value (epoch ms), or null if it could not be decoded */
    at: number | null;
}

/** Current boiler values for the live view. `null` = missing or sensor not connected. */
export interface BoilerStatusView {
    boilerTemp: number | null;
    /** B_Tlo1 — firebox / combustion chamber */
    fireboxTemp: number | null;
    /** B_Tdpl1 — flue gas */
    flueGasTemp: number | null;
    bufferTopTemp: number | null;
    bufferBottomTemp: number | null;
    flowTemp: number | null;
    flowSetpoint: number | null;
    roomTemp: number | null;
    roomTempSetting: number | null;
    roomTempCorrection: number | null;
    /** Setting + correction, when the setting is known */
    roomTarget: number | null;
    outdoorTemp: number | null;
    dhwTemp: number | null;
    /** B_fan — fan speed in rpm */
    fanRpm: number | null;
    oxygenLevel: number | null;
    primaryAir: number | null;
    secondaryAir: number | null;
    /** Raw B_STATE value, e.g. "GLW2" */
    boilerState: string | null;
    /** Phase of the burn cycle decoded from the state code */
    phase: BoilerPhase;
    /** True when there is a fire in the boiler */
    isBoilerRunning: boolean;
    pumps: { p1: 0 | 1 | null; p2: 0 | 1 | null; p3: 0 | 1 | null; pc1: 0 | 1 | null };
    pumpDemand: { p1: 0 | 1 | null; p2: 0 | 1 | null; p3: 0 | 1 | null };
    circuitOn: boolean | null;
    /** C1B_dayNight: 0 = day, anything else = night */
    nightMode: boolean | null;
    power: string | null;
    firmware: string | null;
    wifiFirmware: string | null;
    serviceCodes: { se00: string | null; se01: string | null };
    warnings: BoilerWarning[];
    /** Most recent time the boiler itself reported any value (epoch ms) */
    lastReport: number | null;
}

/** Parses the portal's "YYYY-MM-DD HH:MM:SS" (UTC) timestamps. */
export function parseUt(ut: string | undefined | null): number | null {
    if (!ut) return null;
    const ms = Date.parse(`${ut.trim().replace(" ", "T")}Z`);
    return Number.isFinite(ms) ? ms : null;
}

export function parseWarnings(params: Params): BoilerWarning[] {
    const out: BoilerWarning[] = [];
    for (const [code, param] of Object.entries(params)) {
        if (!/^W\d+$/.test(code)) continue;
        const raw = parseRawValue(param);
        if (!raw) continue;
        const m = /^([A-Za-z])([0-9A-Fa-f]{8})$/.exec(raw);
        out.push({
            code,
            raw,
            active: m ? m[1].toUpperCase() === "P" : false,
            at: m ? parseInt(m[2], 16) * 1000 : null,
        });
    }
    return out.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}

function latestReport(params: Params): number | null {
    let max: number | null = null;
    for (const param of Object.values(params)) {
        const ms = parseUt(param?.ut);
        if (ms !== null && (max === null || ms > max)) max = ms;
    }
    return max;
}

function flag(param: StatusParam | undefined): boolean | null {
    const v = parsePumpValue(param);
    return v === null ? null : v === 1;
}

export function parseBoilerStatus(params: Params): BoilerStatusView {
    const boilerState = parseRawValue(params.B_STATE);
    const phase = boilerPhase(boilerState);
    const fireboxTemp = parseSensorValue(params.B_Tlo1);
    // Door open / unknown codes say nothing about the fire: fall back to the firebox temperature.
    const isBoilerRunning = phaseHasFire(phase) ?? (fireboxTemp !== null && fireboxTemp > 150);
    const roomTempSetting = parseSensorValue(params.C1B_Tsob);
    const roomTempCorrection = parseSensorValue(params.C1B_kor);
    return {
        boilerTemp: parseSensorValue(params.B_Tk1),
        fireboxTemp,
        flueGasTemp: parseSensorValue(params.B_Tdpl1),
        bufferTopTemp: parseSensorValue(params.B_Tak1_1),
        bufferBottomTemp: parseSensorValue(params.B_Tak2_1),
        flowTemp: parseSensorValue(params.C1B_Tpol1),
        flowSetpoint: parseSensorValue(params.C1B_Tpol),
        roomTemp: parseSensorValue(params.C1B_Tsob1),
        roomTempSetting,
        roomTempCorrection,
        roomTarget: roomTempSetting === null ? null : roomTempSetting + (roomTempCorrection ?? 0),
        outdoorTemp: parseSensorValue(params.B_Tva1),
        dhwTemp: parseSensorValue(params.B_Tpov1),
        fanRpm: parseSensorValue(params.B_fan),
        oxygenLevel: parseSensorValue(params.B_Oxy1),
        primaryAir: parseSensorValue(params.B_priS),
        secondaryAir: parseSensorValue(params.B_secS),
        boilerState,
        phase,
        isBoilerRunning,
        pumps: {
            p1: parsePumpValue(params.B_P1),
            p2: parsePumpValue(params.B_P2),
            p3: parsePumpValue(params.B_P3),
            pc1: parsePumpValue(params.C1B_P),
        },
        pumpDemand: {
            p1: parsePumpValue(params.B_zahP1),
            p2: parsePumpValue(params.B_zahP2),
            p3: parsePumpValue(params.B_zahP3),
        },
        circuitOn: flag(params.C1B_onOff),
        nightMode: flag(params.C1B_dayNight),
        power: parseRawValue(params.B_sng),
        firmware: parseRawValue(params.B_VER),
        wifiFirmware: parseRawValue(params.B_WifiVER),
        serviceCodes: { se00: parseRawValue(params.SE00), se01: parseRawValue(params.SE01) },
        warnings: parseWarnings(params),
        lastReport: latestReport(params),
    };
}

/**
 * Rough buffer charge in percent from the mean of the top and bottom sensors,
 * between an "empty" tank at 30 °C and a "full" one at 85 °C. An estimate only:
 * two sensors cannot see the real stratification.
 */
export const BUFFER_EMPTY_C = 30;
export const BUFFER_FULL_C = 85;

export function bufferChargePercent(top: number | null, bottom: number | null): number | null {
    if (top === null || bottom === null) return null;
    const mean = (top + bottom) / 2;
    const pct = ((mean - BUFFER_EMPTY_C) / (BUFFER_FULL_C - BUFFER_EMPTY_C)) * 100;
    return Math.max(0, Math.min(100, Math.round(pct)));
}

const TEMP_STOPS: [number, [number, number, number]][] = [
    [20, [59, 130, 246]], // blue
    [40, [139, 155, 224]], // periwinkle
    [55, [245, 167, 66]], // amber
    [70, [249, 115, 22]], // orange
    [90, [220, 38, 38]], // red
];

/**
 * Maps a water temperature to a colour from cool blue (≤20 °C) through amber to
 * hot red (≥90 °C). The scale deliberately avoids green, which reads as "OK" rather than "warm".
 */
export function tempColor(t: number | null): string {
    if (t === null) return "hsl(var(--idle))";
    const first = TEMP_STOPS[0];
    const last = TEMP_STOPS[TEMP_STOPS.length - 1];
    if (t <= first[0]) return `rgb(${first[1].join(" ")})`;
    if (t >= last[0]) return `rgb(${last[1].join(" ")})`;
    for (let i = 1; i < TEMP_STOPS.length; i++) {
        const [t1, c1] = TEMP_STOPS[i];
        if (t > t1) continue;
        const [t0, c0] = TEMP_STOPS[i - 1];
        const k = (t - t0) / (t1 - t0);
        return `rgb(${c0.map((c, j) => Math.round(c + (c1[j] - c) * k)).join(" ")})`;
    }
    return `rgb(${last[1].join(" ")})`;
}
