import type { StatusParam } from "./status";

/**
 * Compact per-poll history stored in Firestore (`boilerHistory/{isoTimestamp}`).
 * Shared between the scheduled poller (writer) and the dashboard (reader).
 */

/** Firestore collection holding compact history docs. Referenced by security rules. */
export const HISTORY_COLLECTION = "boilerHistory";

/** History docs get `expireAt = ts + HISTORY_RETENTION_DAYS` for a Firestore TTL policy. */
export const HISTORY_RETENTION_DAYS = 30;

/** How often the poller runs, in minutes. */
export const POLL_INTERVAL_MINUTES = 5;

/** The controller reports this value for a temperature sensor that is not connected. */
export const SENSOR_NOT_CONNECTED = -55;

/** Compact field → Centrometal status param, numeric sensor/analog values. */
export const HISTORY_NUMERIC_FIELDS = {
    /** Boiler water temperature (°C) */
    tk: "B_Tk1",
    /** Firebox / combustion chamber temperature (°C) */
    tlo: "B_Tlo1",
    /** Flue gas temperature (°C) */
    tdpl: "B_Tdpl1",
    /** Buffer tank top (°C) */
    tak1: "B_Tak1_1",
    /** Buffer tank bottom (°C) */
    tak2: "B_Tak2_1",
    /** Room temperature, circuit 1 (°C) */
    tsob: "C1B_Tsob1",
    /** Fan speed (rpm) */
    fan: "B_fan",
    /** Primary air (%) */
    pri: "B_priS",
    /** Secondary air (%) */
    sec: "B_secS",
    /** Oxygen / lambda (%) */
    oxy: "B_Oxy1",
} as const;

/** Compact field → Centrometal status param, pump on/off states (stored as 0/1). */
export const HISTORY_PUMP_FIELDS = {
    p1: "B_P1",
    p2: "B_P2",
    p3: "B_P3",
    /** Heating circuit 1 pump */
    pc1: "C1B_P",
} as const;

/** Compact field → Centrometal status param, raw string values. */
export const HISTORY_STRING_FIELDS = {
    /** Boiler state code, e.g. "GLW2" */
    state: "B_STATE",
    /** Service/error code register 0 */
    se00: "SE00",
    /** Service/error code register 1 */
    se01: "SE01",
} as const;

export type HistoryNumericField = keyof typeof HISTORY_NUMERIC_FIELDS;
export type HistoryPumpField = keyof typeof HISTORY_PUMP_FIELDS;
export type HistoryStringField = keyof typeof HISTORY_STRING_FIELDS;

export const HISTORY_PUMP_KEYS = Object.keys(HISTORY_PUMP_FIELDS) as HistoryPumpField[];

/** The measured values of one poll. `null` = missing, unparsable, or sensor not connected. */
export type BoilerHistoryFields =
    { [K in HistoryNumericField]: number | null } &
    { [K in HistoryPumpField]: 0 | 1 | null } &
    { [K in HistoryStringField]: string | null };

/**
 * Shape of a `boilerHistory` document. `TTimestamp` is the Firestore Timestamp class
 * of whichever SDK is used (firebase-admin on the backend, firebase on the web).
 */
export type BoilerHistoryDoc<TTimestamp> = BoilerHistoryFields & {
    ts: TTimestamp;
    expireAt: TTimestamp;
};

type ParamLookup = Partial<Record<string, StatusParam | undefined>>;

/** Parses a numeric sensor value. Returns null for missing, unparsable, or -55 (not connected). */
export function parseSensorValue(param: StatusParam | undefined | null): number | null {
    const raw = param?.v;
    if (raw === undefined || raw === null) return null;
    const trimmed = String(raw).trim().replace(",", ".");
    if (trimmed === "") return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num === SENSOR_NOT_CONNECTED) return null;
    return num;
}

/** Parses a pump state into 0/1. Returns null for missing or unrecognised values. */
export function parsePumpValue(param: StatusParam | undefined | null): 0 | 1 | null {
    const raw = param?.v;
    if (raw === undefined || raw === null) return null;
    const num = Number(String(raw).trim());
    if (!Number.isFinite(num)) return null;
    return num > 0 ? 1 : 0;
}

/** Returns the trimmed raw string, or null if missing/empty. */
export function parseRawValue(param: StatusParam | undefined | null): string | null {
    const raw = param?.v;
    if (raw === undefined || raw === null) return null;
    const trimmed = String(raw).trim();
    return trimmed === "" ? null : trimmed;
}

/** Converts a full status param map into the compact history fields. */
export function toHistoryFields(params: ParamLookup): BoilerHistoryFields {
    const out = {} as Record<string, number | string | null>;
    for (const [field, key] of Object.entries(HISTORY_NUMERIC_FIELDS)) {
        out[field] = parseSensorValue(params[key]);
    }
    for (const [field, key] of Object.entries(HISTORY_PUMP_FIELDS)) {
        out[field] = parsePumpValue(params[key]);
    }
    for (const [field, key] of Object.entries(HISTORY_STRING_FIELDS)) {
        out[field] = parseRawValue(params[key]);
    }
    return out as BoilerHistoryFields;
}

/** Coarse phase of the burn cycle, from the state list in the BioTec-L control manual. */
export type BoilerPhase =
    | "off"
    | "ignition"
    | "stabilising"
    | "burning"
    | "paused"
    | "embers"
    | "doorOpen"
    | "shutdown"
    | "unknown";

/**
 * Maps a raw B_STATE value (e.g. "D4-4", "PF-GLW2") to its phase. A "PF-" prefix
 * (state after a power failure) and the portal's undocumented "-N" suffix are ignored.
 */
export function boilerPhase(state: string | null | undefined): BoilerPhase {
    if (state === null || state === undefined) return "unknown";
    let s = state.trim().toUpperCase();
    if (s === "" ) return "unknown";
    if (s === "PF-ON") return "ignition";
    if (s.startsWith("PF-")) s = s.slice(3);
    const base = s.split("-")[0];
    if (base === "OFF" || base === "0") return "off";
    if (base === "OFF1") return "shutdown";
    if (base === "S0" || base === "S1") return "ignition";
    if (base === "SP1" || base === "SP2") return "stabilising";
    if (base === "SD4" || /^D[1-4]$/.test(base) || base === "GLW4") return "burning";
    if (/^DIF[1-4]$/.test(base)) return "paused";
    if (/^GLW[1-3]$/.test(base)) return "embers";
    if (base === "DOP0") return "doorOpen";
    return "unknown";
}

/**
 * Whether a phase means there is a fire in the boiler. Returns null for phases that
 * say nothing about it (top door open, unrecognised code).
 */
export function phaseHasFire(phase: BoilerPhase): boolean | null {
    switch (phase) {
        case "ignition":
        case "stabilising":
        case "burning":
        case "paused":
            return true;
        case "off":
        case "embers":
        case "shutdown":
            return false;
        default:
            return null;
    }
}

/**
 * Whether a B_STATE value means the boiler is firing. Ember keeping (GLW1–3), OFF and
 * shutdown are not; an unrecognised non-empty code is treated as firing.
 */
export function isBoilerStateRunning(state: string | null | undefined): boolean {
    const phase = boilerPhase(state);
    const fire = phaseHasFire(phase);
    if (fire !== null) return fire;
    if (phase === "doorOpen") return false;
    return state !== null && state !== undefined && state.trim() !== "";
}

/** Whether a service code register holds a non-zero value. */
export function isNonZeroCode(value: string | null | undefined): boolean {
    if (value === null || value === undefined) return false;
    const s = value.trim();
    if (s === "") return false;
    const num = Number(s);
    return Number.isFinite(num) ? num !== 0 : true;
}
