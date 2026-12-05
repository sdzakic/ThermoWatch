import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { TemperatureChart } from "./TemperatureChart";
import { PumpStatus } from "./PumpStatus";
import { SystemLog } from "./SystemLog";
import { HeatingSystemDiagram } from "./HeatingSystemDiagram";
import { StatusHeader } from "./StatusHeader";
import { buildPumpTimelines, deriveLogEvents, type HistoryPoint } from "@/lib/history";

i18n.use(initReactI18next).init({ resources: { en: { translation: en } }, lng: "en", interpolation: { escapeValue: false } });

const MIN = 60_000;
const base = Date.UTC(2026, 11, 1, 12, 0);

const points: HistoryPoint[] = Array.from({ length: 12 }, (_, i) => ({
  t: base + i * 5 * MIN,
  tk: 60 + i, tlo: i % 4 === 0 ? null : 120, tak1: 70, tak2: 50, tsob: 21.3, fan: 30, oxy: 9,
  p1: (i % 2) as 0 | 1, p2: 0, p3: null, pc1: null,
  state: i < 6 ? "OFF" : "GLW2", se00: "0", se01: i > 8 ? "2000000" : "0",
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
    expect(screen.getByText("Pump P1")).toBeInTheDocument();
    expect(screen.queryByText("Pump P3")).toBeNull();

    render(<SystemLog events={deriveLogEvents(points)} />);
    expect(screen.getByText(/Burn started/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "code" } });
    expect(screen.queryByText(/Burn started/)).toBeNull();
    expect(screen.getByText(/SE01 = 2000000/)).toBeInTheDocument();
  });

  it("shows — for disconnected sensors in the diagram", () => {
    render(
      <HeatingSystemDiagram
        boilerTemp={65} flueGasTemp={null} bufferTankTopTemp={70} bufferTankBottomTemp={50}
        radiatorSupplyTemp={null} radiatorReturnTemp={null} roomTemp={null} roomTempSetting={22}
        roomTempCorrection={null} boilerState="GLW2" isBoilerRunning isPump1Running={false}
        isPump2Running={false} fanSpeed={null} oxygenLevel={9}
      />
    );
    expect(screen.getByText("65°C")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(3);
    expect(screen.getByText("GLW2")).toBeInTheDocument();
  });

  it("shows stale state in the header", () => {
    render(<StatusHeader isConnected={false} lastUpdate="x" />);
    expect(screen.getByText("Stale data")).toBeInTheDocument();
  });
});
