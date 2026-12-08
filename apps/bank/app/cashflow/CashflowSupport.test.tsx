// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CashflowChartData, CashflowMovement } from "./CashflowChart";
import { CashflowSupport, createCashflowSupportModel } from "./CashflowSupport";

const movement = (
  id: string,
  date: string,
  amountMinor: number,
  direction: CashflowMovement["direction"],
  classification: CashflowMovement["classification"],
): CashflowMovement => ({ id, date, amountMinor, direction, classification, label: `Movement ${id}` });

const data: CashflowChartData = {
  valuationDate: "2026-10-07",
  currency: "GBP",
  timezone: "Europe/London",
  eligibleAccountCount: 2,
  forecastSummary: {
    confirmedInflowsMinor: 4_000,
    confirmedOutflowsMinor: 1_000,
    estimatedInflowsMinor: 2_500,
    estimatedOutflowsMinor: 1_500,
    totalInflowsMinor: 6_500,
    totalOutflowsMinor: 2_500,
    netMovementMinor: 4_000,
    movements: [
      movement("a", "2026-10-08", 1_000, "outflow", "confirmed"),
      movement("b", "2026-10-08", 2_000, "inflow", "estimated"),
      movement("c", "2026-10-09", 4_000, "inflow", "confirmed"),
      movement("d", "2026-10-09", 1_000, "outflow", "estimated"),
      movement("e", "2026-10-10", 500, "inflow", "estimated"),
      movement("f", "2026-10-10", 500, "outflow", "estimated"),
    ],
  },
  historical: [{ date: "2026-10-07", closingBalanceMinor: 1_000_000 }],
  forecast: [
    { date: "2026-10-08", openingBalanceMinor: 1_000_000, closingBalanceMinor: 1_001_000, lowerIllustrativeMinor: 999_000, upperIllustrativeMinor: 1_003_000, movements: [movement("b", "2026-10-08", 2_000, "inflow", "estimated"), movement("a", "2026-10-08", 1_000, "outflow", "confirmed")] },
    { date: "2026-10-09", openingBalanceMinor: 1_001_000, closingBalanceMinor: 1_004_000, lowerIllustrativeMinor: 1_002_000, upperIllustrativeMinor: 1_006_000, movements: [movement("c", "2026-10-09", 4_000, "inflow", "confirmed"), movement("d", "2026-10-09", 1_000, "outflow", "estimated")] },
    { date: "2026-10-10", openingBalanceMinor: 1_004_000, closingBalanceMinor: 1_004_000, lowerIllustrativeMinor: 1_002_000, upperIllustrativeMinor: 1_006_000, movements: [movement("e", "2026-10-10", 500, "inflow", "estimated"), movement("f", "2026-10-10", 500, "outflow", "estimated")] },
  ],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("CashflowSupport", () => {
  it("aggregates confirmed and estimated flows and reconciles net movement", () => {
    const model = createCashflowSupportModel(data);
    expect(model.confirmedInflowsMinor).toBe(4_000);
    expect(model.confirmedOutflowsMinor).toBe(1_000);
    expect(model.estimatedInflowsMinor).toBe(2_500);
    expect(model.estimatedOutflowsMinor).toBe(1_500);
    expect(model.totalInflowsMinor).toBe(6_500);
    expect(model.totalOutflowsMinor).toBe(2_500);
    expect(model.netMovementMinor).toBe(4_000);
    expect(data.historical.at(-1)!.closingBalanceMinor + model.netMovementMinor).toBe(data.forecast.at(-1)!.closingBalanceMinor);
  });

  it("orders same-date movements deterministically and reveals every movement", async () => {
    await act(async () => root.render(<CashflowSupport data={data} onSelectDate={() => undefined} />));
    const labels = [...container.querySelectorAll(".cashflow-movement-description strong")].map(node => node.textContent);
    expect(labels).toEqual(["Movement a", "Movement b", "Movement c", "Movement d", "Movement e"]);
    const toggle = [...container.querySelectorAll("button")].find(button => button.textContent?.includes("Show all"))!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await act(async () => toggle.click());
    expect(container.querySelectorAll(".cashflow-movement-list li")).toHaveLength(6);
    expect(container.textContent).toContain("Movement f");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("selects a movement date with a complete accessible name", async () => {
    const onSelectDate = vi.fn();
    await act(async () => root.render(<CashflowSupport data={data} onSelectDate={onSelectDate} />));
    const firstMovement = container.querySelector<HTMLButtonElement>(".cashflow-movement-list button")!;
    expect(firstMovement.getAttribute("aria-label")).toContain("confirmed outflow");
    expect(firstMovement.getAttribute("aria-label")).toContain("Inspect projected closing cash");
    await act(async () => firstMovement.click());
    expect(onSelectDate).toHaveBeenCalledWith("2026-10-08");
  });

  it("uses one proportional scale for inflow and outflow bars", async () => {
    await act(async () => root.render(<CashflowSupport data={data} onSelectDate={() => undefined} />));
    const inflow = container.querySelector<HTMLElement>(".cashflow-flow-bar--inflow")!;
    const outflow = container.querySelector<HTMLElement>(".cashflow-flow-bar--outflow")!;
    expect(inflow.style.width).toBe("100%");
    expect(Number.parseFloat(outflow.style.width)).toBeCloseTo((2_500 / 6_500) * 100);
  });

  it("uses meaningful empty states without rendering zero-value bars", async () => {
    const empty = {
      ...data,
      forecastSummary: {
        confirmedInflowsMinor: 0,
        confirmedOutflowsMinor: 0,
        estimatedInflowsMinor: 0,
        estimatedOutflowsMinor: 0,
        totalInflowsMinor: 0,
        totalOutflowsMinor: 0,
        netMovementMinor: 0,
        movements: [],
      },
      forecast: data.forecast.map(day => ({ ...day, closingBalanceMinor: 1_000_000, movements: [] })),
    };
    await act(async () => root.render(<CashflowSupport data={empty} onSelectDate={() => undefined} />));
    expect(container.textContent).toContain("No projected cash movements");
    expect(container.textContent).toContain("No upcoming movements");
    expect(container.querySelector(".cashflow-flow-bars")).toBeNull();
    expect(container.querySelector(".cashflow-movement-list")).toBeNull();
  });

  it("describes a balanced forecast without assigning a direction to zero", async () => {
    const balanced = {
      ...data,
      forecastSummary: {
        ...data.forecastSummary,
        totalInflowsMinor: 2_500,
        totalOutflowsMinor: 2_500,
        netMovementMinor: 0,
      },
    };
    await act(async () => root.render(<CashflowSupport data={balanced} onSelectDate={() => undefined} />));
    const net = container.querySelector(".cashflow-flow-net strong")!;
    expect(net.textContent).toBe("£0.00");
    expect(net.getAttribute("aria-label")).toBe("No net movement, £0.00");
  });
});
