import { describe, expect, it } from "vitest";
import {
    BUFFER_KWH_PER_K,
    bufferEnergyKwh,
    bufferPowerKw,
    woodById,
    woodKgFor,
    woodKwhPerKg,
    woodKwhPerStackedM3,
} from "./energy";
import { toHistoryPoint } from "./history";

describe("energy", () => {
    it("knows the heat capacity of the 1426 l buffer", () => {
        expect(BUFFER_KWH_PER_K).toBeCloseTo(1.63, 2);
        expect(bufferEnergyKwh(30, 85)).toBeCloseTo(89.6, 0);
        expect(bufferEnergyKwh(85, 60)).toBe(0);
    });

    it("gives realistic firewood values", () => {
        const beech = woodById("beech");
        expect(woodKwhPerKg(beech, 20)).toBeCloseTo(3.94, 1);
        expect(woodKwhPerKg(beech, 40)).toBeLessThan(3);
        expect(woodKwhPerStackedM3(beech, 20)).toBeGreaterThan(2000);
        expect(woodKwhPerStackedM3(beech, 20)).toBeLessThan(2300);
        expect(woodKwhPerStackedM3(woodById("spruce"), 20)).toBeLessThan(1500);
        // 50 kWh into the water at 90 % efficiency
        expect(woodKgFor(50, beech, 20)).toBeCloseTo(14.1, 0);
        expect(woodById("nope").id).toBe("beech");
    });

    it("derives buffer power from the temperature trend", () => {
        const now = Date.UTC(2026, 11, 6, 12, 0);
        const at = (minAgo: number, top: number, bottom: number) =>
            toHistoryPoint(now - minAgo * 60_000, { tak1: top, tak2: bottom });
        // Mean rises 3 °C in 30 min → 6 °C/h × 1.63 ≈ 9.8 kW
        expect(bufferPowerKw([at(35, 60, 50), at(20, 61, 52), at(5, 63, 53)], now)).toBeCloseTo(9.8, 1);
        expect(bufferPowerKw([at(35, 63, 53), at(5, 60, 50)], now)).toBeLessThan(0);
        // Too old, or too short a span
        expect(bufferPowerKw([at(90, 60, 50), at(60, 63, 53)], now)).toBeNull();
        expect(bufferPowerKw([at(10, 60, 50), at(5, 63, 53)], now)).toBeNull();
    });
});
