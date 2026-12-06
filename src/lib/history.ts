import {
    HISTORY_NUMERIC_FIELDS,
    HISTORY_PUMP_KEYS,
    HISTORY_STRING_FIELDS,
    POLL_INTERVAL_MINUTES,
    SENSOR_NOT_CONNECTED,
    boilerPhase,
    isBoilerStateRunning,
    isNonZeroCode,
    phaseHasFire,
    type BoilerHistoryFields,
    type HistoryNumericField,
    type HistoryPumpField,
} from "../../shared/types/history";

// ── Ranges & timing ─────────────────────────────────────────────────────

export const HISTORY_RANGES = ["1h", "6h", "24h", "7d"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

export const RANGE_MS: Record<HistoryRange, number> = {
    "1h": HOUR,
    "6h": 6 * HOUR,
    "24h": 24 * HOUR,
    "7d": 7 * 24 * HOUR,
};

export const POLL_INTERVAL_MS = POLL_INTERVAL_MINUTES * MINUTE;
/** Gap between readings after which we consider data missing (3 missed polls). */
export const MAX_GAP_MS = 3 * POLL_INTERVAL_MS;
/** The latest reading is considered stale after this long. */
export const STALE_AFTER_MS = 15 * MINUTE;
/** Upper bound of points rendered in the chart. */
export const MAX_CHART_POINTS = 400;

// ── Points ──────────────────────────────────────────────────────────────

/** A history reading with its timestamp in epoch milliseconds. */
export type HistoryPoint = BoilerHistoryFields & { t: number };

const NUMERIC_KEYS = Object.keys(HISTORY_NUMERIC_FIELDS) as HistoryNumericField[];
const STRING_KEYS = Object.keys(HISTORY_STRING_FIELDS) as (keyof typeof HISTORY_STRING_FIELDS)[];

/** Builds a HistoryPoint from raw Firestore doc data, defensively coercing every field. */
export function toHistoryPoint(t: number, data: Record<string, unknown>): HistoryPoint {
    const point = { t } as Record<string, unknown>;
    for (const key of NUMERIC_KEYS) {
        const v = data[key];
        point[key] = typeof v === "number" && Number.isFinite(v) && v !== SENSOR_NOT_CONNECTED ? v : null;
    }
    for (const key of HISTORY_PUMP_KEYS) {
        const v = data[key];
        point[key] = v === 1 || v === 0 ? v : null;
    }
    for (const key of STRING_KEYS) {
        const v = data[key];
        point[key] = typeof v === "string" && v !== "" ? v : null;
    }
    return point as HistoryPoint;
}

// ── Chart data ──────────────────────────────────────────────────────────

export type ChartRow = { t: number } & { [K in HistoryNumericField]: number | null };

function toChartRow(p: HistoryPoint): ChartRow {
    const row = { t: p.t } as ChartRow;
    for (const key of NUMERIC_KEYS) row[key] = p[key];
    return row;
}

function emptyRow(t: number): ChartRow {
    const row = { t } as ChartRow;
    for (const key of NUMERIC_KEYS) row[key] = null;
    return row;
}

/**
 * Averages points into equal time buckets so at most ~maxPoints rows remain.
 * Returns the rows and the bucket width used (0 when no downsampling happened).
 */
export function downsample(points: HistoryPoint[], maxPoints: number): { rows: ChartRow[]; bucketMs: number } {
    if (points.length <= maxPoints || points.length < 2) {
        return { rows: points.map(toChartRow), bucketMs: 0 };
    }
    const first = points[0].t;
    const span = points[points.length - 1].t - first;
    const bucketMs = Math.max(1, Math.ceil(span / maxPoints));

    const rows: ChartRow[] = [];
    let bucket: HistoryPoint[] = [];
    let bucketIndex = -1;

    const flush = () => {
        if (bucket.length === 0) return;
        const row = emptyRow(bucket.reduce((s, p) => s + p.t, 0) / bucket.length);
        for (const key of NUMERIC_KEYS) {
            const values = bucket.map((p) => p[key]).filter((v): v is number => v !== null);
            row[key] = values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
        }
        rows.push(row);
        bucket = [];
    };

    for (const p of points) {
        const idx = Math.floor((p.t - first) / bucketMs);
        if (idx !== bucketIndex) {
            flush();
            bucketIndex = idx;
        }
        bucket.push(p);
    }
    flush();
    return { rows, bucketMs };
}

/** Inserts an all-null row wherever consecutive rows are further apart than `gapMs`, so lines break. */
export function insertGaps(rows: ChartRow[], gapMs: number): ChartRow[] {
    const out: ChartRow[] = [];
    rows.forEach((row, i) => {
        if (i > 0 && row.t - rows[i - 1].t > gapMs) {
            out.push(emptyRow(rows[i - 1].t + 1));
        }
        out.push(row);
    });
    return out;
}

/** Downsamples (if needed) and breaks lines at data gaps. */
export function buildChartRows(points: HistoryPoint[], maxPoints = MAX_CHART_POINTS): ChartRow[] {
    const { rows, bucketMs } = downsample(points, maxPoints);
    return insertGaps(rows, Math.max(MAX_GAP_MS, 2 * bucketMs));
}

// ── Pump timelines ──────────────────────────────────────────────────────

export type PumpSegmentStatus = "on" | "off" | "unknown";

export interface PumpSegment {
    status: PumpSegmentStatus;
    start: number;
    end: number;
}

export interface PumpTimeline {
    key: HistoryPumpField;
    segments: PumpSegment[];
    /** Share of known time the pump was on (0–1), or null if nothing is known. */
    onRatio: number | null;
}

/**
 * Builds an on/off timeline per pump over [rangeStart, rangeEnd]. Each reading holds until
 * the next one, but never longer than `maxGap`; uncovered time is "unknown".
 * Pumps that never report a value in `points` are omitted.
 */
export function buildPumpTimelines(
    points: HistoryPoint[],
    rangeStart: number,
    rangeEnd: number,
    maxGap = MAX_GAP_MS
): PumpTimeline[] {
    const inRange = points.filter((p) => p.t <= rangeEnd);
    const timelines: PumpTimeline[] = [];

    for (const key of HISTORY_PUMP_KEYS) {
        if (!inRange.some((p) => p[key] !== null)) continue;

        const segments: PumpSegment[] = [];
        const push = (status: PumpSegmentStatus, start: number, end: number) => {
            const s = Math.max(start, rangeStart);
            const e = Math.min(end, rangeEnd);
            if (e <= s) return;
            const last = segments[segments.length - 1];
            if (last && last.status === status && last.end === s) {
                last.end = e;
            } else {
                segments.push({ status, start: s, end: e });
            }
        };

        let cursor = rangeStart;
        inRange.forEach((p, i) => {
            if (p.t > cursor) push("unknown", cursor, p.t);
            const next = i + 1 < inRange.length ? inRange[i + 1].t : rangeEnd;
            const holdEnd = Math.min(next, p.t + maxGap, rangeEnd);
            const v = p[key];
            push(v === 1 ? "on" : v === 0 ? "off" : "unknown", p.t, holdEnd);
            cursor = Math.max(cursor, holdEnd);
        });
        if (cursor < rangeEnd) push("unknown", cursor, rangeEnd);

        let on = 0;
        let known = 0;
        for (const seg of segments) {
            const d = seg.end - seg.start;
            if (seg.status === "on") on += d;
            if (seg.status !== "unknown") known += d;
        }

        timelines.push({ key, segments, onRatio: known > 0 ? on / known : null });
    }
    return timelines;
}

// ── Event log ───────────────────────────────────────────────────────────

export type LogEventKind = "state" | "code";

export interface StateLogEvent {
    id: string;
    kind: "state";
    variant: "burnStarted" | "burnEnded" | "stateChanged";
    /** Raw B_STATE value after the transition */
    code: string;
    from: string;
    to: string;
    start: number;
    /** When the state changed again; null while still current */
    end: number | null;
    startedBeforeRange: false;
}

export interface CodeLogEvent {
    id: string;
    kind: "code";
    /** "SE00" | "SE01" */
    code: string;
    /** Raw register value, not decoded */
    value: string;
    start: number;
    end: number | null;
    /** The code was already active at the first reading of the range */
    startedBeforeRange: boolean;
}

export type LogEvent = StateLogEvent | CodeLogEvent;

interface Run {
    value: string;
    start: number;
}

function runsOf(points: HistoryPoint[], key: keyof typeof HISTORY_STRING_FIELDS): Run[] {
    const runs: Run[] = [];
    for (const p of points) {
        const v = p[key];
        if (v === null) continue;
        if (runs.length === 0 || runs[runs.length - 1].value !== v) {
            runs.push({ value: v, start: p.t });
        }
    }
    return runs;
}

/** Boiler state transitions. The first observed state has no known transition and is skipped. */
export function deriveStateEvents(points: HistoryPoint[]): StateLogEvent[] {
    const runs = runsOf(points, "state");
    const events: StateLogEvent[] = [];
    // "Top door open" says nothing about the fire, so it keeps the previous burn status.
    const fireOf = (state: string, previous: boolean) =>
        boilerPhase(state) === "doorOpen" ? previous : (phaseHasFire(boilerPhase(state)) ?? isBoilerStateRunning(state));
    let wasRunning = runs.length ? fireOf(runs[0].value, false) : false;
    for (let i = 1; i < runs.length; i++) {
        const from = runs[i - 1].value;
        const to = runs[i].value;
        const isRunning = fireOf(to, wasRunning);
        const variant = !wasRunning && isRunning ? "burnStarted" : wasRunning && !isRunning ? "burnEnded" : "stateChanged";
        wasRunning = isRunning;
        events.push({
            id: `state-${runs[i].start}`,
            kind: "state",
            variant,
            code: to,
            from,
            to,
            start: runs[i].start,
            end: i + 1 < runs.length ? runs[i + 1].start : null,
            startedBeforeRange: false,
        });
    }
    return events;
}

/** Periods during which SE00 / SE01 held a non-zero value. */
export function deriveCodeEvents(points: HistoryPoint[]): CodeLogEvent[] {
    const events: CodeLogEvent[] = [];
    for (const [key, register] of [["se00", "SE00"], ["se01", "SE01"]] as const) {
        const runs = runsOf(points, key);
        runs.forEach((run, i) => {
            if (!isNonZeroCode(run.value)) return;
            events.push({
                id: `${key}-${run.start}`,
                kind: "code",
                code: register,
                value: run.value,
                start: run.start,
                end: i + 1 < runs.length ? runs[i + 1].start : null,
                startedBeforeRange: i === 0,
            });
        });
    }
    return events;
}

/** All log events, newest first. */
export function deriveLogEvents(points: HistoryPoint[]): LogEvent[] {
    return [...deriveStateEvents(points), ...deriveCodeEvents(points)].sort((a, b) => b.start - a.start);
}
