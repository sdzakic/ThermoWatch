import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { TemperatureChart } from "./TemperatureChart";
import { PumpStatus } from "./PumpStatus";
import { SystemLog } from "./SystemLog";
import { SystemOverview } from "./SystemOverview";
import { parseBoilerStatus } from "@/lib/boilerStatus";
import { StatusHeader } from "./StatusHeader";
import { buildPumpTimelines, deriveLogEvents, type HistoryPoint } from "@/lib/history";

i18n.use(initReactI18next).init({ resources: { en: { translation: en } }, lng: "en", interpolation: { escapeValue: false } });

const MIN = 60_000;
const base = Date.UTC(2026, 11, 1, 12, 0);

const points: HistoryPoint[] = Array.from({ length: 12 }, (_, i) => ({
  t: base + i * 5 * MIN,
  tk: 60 + i, tlo: i % 4 === 0 ? null : 120, tak1: 70, tak2: 50, tsob: 21.3, fan: 30, oxy: 9, tdpl: 90, pri: 50, sec: 5,
  p1: (i % 2) as 0 | 1, p2: 0, p3: null, pc1: null,
  state: i < 6 ? "OFF" : "D4-4", se00: "0", se01: i > 8 ? "2000000" : "0",
}));

describe("heating panels", () => {
  it("renders the chart empty state", () => {
    render(<TemperatureChart points={[]} rangeStart={base} rangeEnd={base + 60 * MIN} timeRange="1h" onTimeRangeChange={() => {}} />);
    expect(screen.getByText(/Collecting data/)).toBeInTheDocument();
  });

  it("renders the chart with data and a working range menu", () => {
    let picked = "";
    render(
      <TemperatureChart points={points} rangeStart={base} rangeEnd={base + 60 * MIN} timeRange="1h" onTimeRangeChange={(r) => (picked = r)} />
    );
    fireEvent.click(screen.getByText("1 hour"));
    fireEvent.click(screen.getByText("7 days"));
    expect(picked).toBe("7d");
  });

  it("renders pump timelines and log with a working filter", () => {
    render(<PumpStatus timelines={buildPumpTimelines(points, base, base + 60 * MIN)} rangeStart={base} rangeEnd={base + 60 * MIN} />);
    expect(screen.getByText("Boiler pump (P1)")).toBeInTheDocument();
    expect(screen.queryByText("Heating pump (P3)")).toBeNull();

    render(<SystemLog events={deriveLogEvents(points)} />);
    expect(screen.getByText(/Burn started.*full power/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "code" } });
    expect(screen.queryByText(/Burn started/)).toBeNull();
    expect(screen.getByText(/SE01 = 2000000/)).toBeInTheDocument();
  });

  it("renders the overview from raw params and switches detail tabs", () => {
    const v = (x: string) => ({ v: x, ut: "2026-12-05 23:20:19" });
    const status = parseBoilerStatus({
      B_STATE: v("SP2"), B_Tk1: v("68.9"), B_Tlo1: v("250"), B_Tdpl1: v("112"), B_Tak1_1: v("61"), B_Tak2_1: v("51"),
      B_fan: v("2460"), B_Oxy1: v("12.6"), B_P1: v("1"), B_P3: v("1"), C1B_Tsob: v("23"), C1B_kor: v("4.6"),
      C1B_Tsob1: v("26"), C1B_Tpol1: v("-55"), W11: v("P6B14A86E"), W12: v("N6B1467AF"),
    });
    expect(status.flowTemp).toBeNull();
    expect(status.roomTarget).toBeCloseTo(27.6);
    expect(status.warnings.filter((w) => w.active).map((w) => w.code)).toEqual(["W11"]);
    expect(status.lastReport).toBe(Date.UTC(2026, 11, 5, 23, 20, 19));

    render(<SystemOverview status={status} points={points} rangeLabel="1 hour" />);
    expect(screen.getAllByText("SP2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Stabilising").length).toBeGreaterThan(0);
    expect(screen.getByText("2460 rpm", { selector: "dd" })).toBeInTheDocument();
    expect(screen.getByText(/Out of fuel \(W11\) since/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Buffer" }));
    expect(screen.getByText("≈ 47 %")).toBeInTheDocument();
    // 1426 l at a mean of 56 °C: (56 − 30) × 1.63 ≈ 42 kWh stored, (85 − 56) × 1.63 ≈ 47 kWh missing
    expect(screen.getByText("≈ 42")).toBeInTheDocument();
    expect(screen.getByText("≈ 47 kWh")).toBeInTheDocument();
    expect(screen.getByText("≈ 13 kg")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Wood type"), { target: { value: "spruce" } });
    fireEvent.change(screen.getByLabelText("Wood moisture"), { target: { value: "40" } });
    expect(screen.getByText("≈ 18 kg")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Heating" }));
    expect(screen.getByText("Flow setpoint")).toBeInTheDocument();
  });

  it("shows stale state and the manuals dialog in the header", () => {
    render(<StatusHeader isConnected={false} lastUpdate="x" />);
    expect(screen.getByText("Stale data")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Manuals and code reference" }));
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute("href")).toMatch(/centrometal\.hr\/.*BioTec-L-regulacija-HR\.pdf/);
    expect(screen.getByText("E29")).toBeInTheDocument();
  });
});
