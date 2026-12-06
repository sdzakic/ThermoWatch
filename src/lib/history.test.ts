import { describe, it, expect } from "vitest";
import { toHistoryFields, parseSensorValue, isNonZeroCode, isBoilerStateRunning } from "../../shared/types/history";
import { parseBoilerStatus } from "./boilerStatus";
import {
  buildChartRows,
  buildPumpTimelines,
  deriveLogEvents,
  downsample,
  toHistoryPoint,
  type HistoryPoint,
} from "./history";
import { formatValue } from "./format";

const p = (v: string) => ({ v, ut: "2026-01-01 00:00:00" });
const MIN = 60_000;

function point(t: number, overrides: Partial<HistoryPoint> = {}): HistoryPoint {
  return {
    t,
    tk: 60, tlo: 120, tak1: 70, tak2: 50, tsob: 21, fan: 0, oxy: 9, tdpl: 90, pri: 50, sec: 5,
    p1: 0, p2: 0, p3: null, pc1: null,
    state: "OFF", se00: "0", se01: "0",
    ...overrides,
  };
}

describe("shared history mapping", () => {
  it("maps -55 and garbage to null and pumps to 0/1", () => {
    const fields = toHistoryFields({
      B_Tk1: p("70.9"),
      B_Tlo1: p("-55"),
      B_Tak1_1: p("abc"),
      C1B_Tsob1: p("21,5"),
      B_P1: p("1"),
      B_P2: p("0"),
      B_STATE: p("GLW2"),
      SE01: p("2000000"),
    });
    expect(fields.tk).toBe(70.9);
    expect(fields.tlo).toBeNull();
    expect(fields.tak1).toBeNull();
    expect(fields.tak2).toBeNull();
    expect(fields.tsob).toBe(21.5);
    expect(fields.p1).toBe(1);
    expect(fields.p2).toBe(0);
    expect(fields.p3).toBeNull();
    expect(fields.state).toBe("GLW2");
    expect(fields.se00).toBeNull();
    expect(fields.se01).toBe("2000000");
  });

  it("parses helpers", () => {
    expect(parseSensorValue(undefined)).toBeNull();
    expect(parseSensorValue(p("-55.0"))).toBeNull();
    expect(parseSensorValue(p("0"))).toBe(0);
    expect(isNonZeroCode("0")).toBe(false);
    expect(isNonZeroCode("00")).toBe(false);
    expect(isNonZeroCode("2000000")).toBe(true);
    expect(isBoilerStateRunning("OFF")).toBe(false);
    expect(isBoilerStateRunning("GLW2")).toBe(false);
    expect(isBoilerStateRunning("D4-4")).toBe(true);
    expect(isBoilerStateRunning("PF-SP2")).toBe(true);
  });
});

describe("parseBoilerStatus", () => {
  it("returns null (not 0) for disconnected sensors", () => {
    const s = parseBoilerStatus({ B_Tk1: p("65"), B_Tpov1: p("-55"), B_STATE: p("OFF") });
    expect(s.boilerTemp).toBe(65);
    expect(s.dhwTemp).toBeNull();
    expect(s.roomTemp).toBeNull();
    expect(s.isBoilerRunning).toBe(false);
    expect(formatValue(s.dhwTemp)).toBe("—");
  });
});

describe("toHistoryPoint", () => {
  it("coerces invalid fields to null", () => {
    const pt = toHistoryPoint(1, { tk: -55, tlo: "x", p1: 2, state: "" });
    expect(pt.tk).toBeNull();
    expect(pt.tlo).toBeNull();
    expect(pt.p1).toBeNull();
    expect(pt.state).toBeNull();
  });
});

describe("chart rows", () => {
  it("downsamples to at most ~maxPoints rows", () => {
    const pts = Array.from({ length: 2016 }, (_, i) => point(i * 5 * MIN));
    const { rows } = downsample(pts, 400);
    expect(rows.length).toBeLessThanOrEqual(401);
    expect(rows[0].tk).toBe(60);
  });

  it("inserts a null row at data gaps", () => {
    const rows = buildChartRows([point(0), point(5 * MIN), point(60 * MIN)]);
    expect(rows).toHaveLength(4);
    expect(rows[2].tk).toBeNull();
  });
});

describe("pump timelines", () => {
  it("builds segments and omits pumps without data", () => {
    const pts = [point(10 * MIN, { p1: 1 }), point(15 * MIN, { p1: 0 }), point(20 * MIN, { p1: 0 })];
    const timelines = buildPumpTimelines(pts, 0, 25 * MIN);
    expect(timelines.map((tl) => tl.key)).toEqual(["p1", "p2"]);
    const p1 = timelines[0];
    expect(p1.segments.map((s) => s.status)).toEqual(["unknown", "on", "off"]);
    expect(p1.segments[2].end).toBe(25 * MIN);
    expect(p1.onRatio).toBeCloseTo(5 / 15);
  });

  it("marks long gaps as unknown", () => {
    const pts = [point(0, { p1: 1 }), point(60 * MIN, { p1: 1 })];
    const p1 = buildPumpTimelines(pts, 0, 60 * MIN)[0];
    expect(p1.segments.map((s) => s.status)).toEqual(["on", "unknown"]);
  });
});

describe("log events", () => {
  it("derives burn start/end and non-zero code periods", () => {
    const pts = [
      point(0, { state: "OFF" }),
      point(5 * MIN, { state: "S1", se00: "0" }),
      point(10 * MIN, { state: "D4-4", se00: "17" }),
      point(15 * MIN, { state: "OFF", se00: "0", se01: "2000000" }),
    ];
    const events = deriveLogEvents(pts);
    const kinds = events.map((e) => (e.kind === "state" ? e.variant : e.code));
    expect(kinds).toEqual(["burnEnded", "SE01", "stateChanged", "SE00", "burnStarted"]);
    const se00 = events.find((e) => e.code === "SE00");
    expect(se00 && se00.kind === "code" && se00.value).toBe("17");
    expect(se00?.end).toBe(15 * MIN);
    const se01 = events.find((e) => e.code === "SE01");
    expect(se01?.end).toBeNull();
  });

  it("flags codes already active at range start", () => {
    const events = deriveLogEvents([point(0, { se01: "5" }), point(5 * MIN, { se01: "5" })]);
    expect(events).toHaveLength(1);
    expect(events[0].startedBeforeRange).toBe(true);
  });
});
