import { format } from "date-fns";

/** Placeholder shown for missing / not-connected values. */
export const NO_VALUE = "—";

/** Formats a number rounded to at most `digits` decimals, or "—" for null. */
export function formatValue(value: number | null | undefined, digits = 1): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return NO_VALUE;
    const factor = 10 ** digits;
    return String(Math.round(value * factor) / factor);
}

/** Formats a value with a unit suffix, or "—" (without unit) for null. */
export function formatWithUnit(value: number | null | undefined, unit: string, digits = 1): string {
    const text = formatValue(value, digits);
    return text === NO_VALUE ? text : `${text}${unit}`;
}

export function formatDateTime(ms: number): string {
    return format(ms, "dd.MM.yyyy HH:mm");
}

export function formatShortDateTime(ms: number): string {
    return format(ms, "dd.MM. HH:mm");
}
