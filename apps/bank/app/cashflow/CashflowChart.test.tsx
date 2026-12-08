// @vitest-environment happy-dom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CashflowChart, createNiceNumberTicks, selectForecastEventMarkers, type CashflowChartData } from "./CashflowChart";

const data: CashflowChartData = {
  valuationDate: "2026-10-07",
  currency: "GBP",
  timezone: "Europe/London",
  eligibleAccountCount: 2,
  forecastSummary: {
    confirmedInflowsMinor: 0,
    confirmedOutflowsMinor: 5_000_00,
    estimatedInflowsMinor: 0,
    estimatedOutflowsMinor: 0,
    totalInflowsMinor: 0,
    totalOutflowsMinor: 5_000_00,
    netMovementMinor: -5_000_00,
    movements: [{
      id: "scheduled-1",
      date: "2026-10-08",
      label: "Scheduled supplier payment",
      amountMinor: 5_000_00,
      direction: "outflow",
      classification: "confirmed",
    }],
  },
  historical: [
    { date: "2026-10-06", closingBalanceMinor: 100_000_00 },
    { date: "2026-10-07", closingBalanceMinor: 110_000_00 },
  ],
  forecast: [{
    date: "2026-10-08",
    openingBalanceMinor: 110_000_00,
    closingBalanceMinor: 105_000_00,
    lowerIllustrativeMinor: 103_000_00,
    upperIllustrativeMinor: 107_000_00,
    movements: [{
      id: "scheduled-1",
      date: "2026-10-08",
      label: "Scheduled supplier payment",
      amountMinor: 5_000_00,
      direction: "outflow",
      classification: "confirmed",
    }],
  }, {
    date: "2026-10-09",
    openingBalanceMinor: 105_000_00,
    closingBalanceMinor: 105_000_00,
    lowerIllustrativeMinor: 103_000_00,
    upperIllustrativeMinor: 107_000_00,
    movements: [],
  }],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<CashflowChart data={data} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("CashflowChart", () => {
  it("provides an accessible description, summary and non-colour forecast treatment", () => {
    const chart = container.querySelector<SVGSVGElement>("svg[role='img']")!;
    expect(chart.getAttribute("aria-labelledby")).toBeTruthy();
    expect(chart.getAttribute("aria-describedby")).toBeTruthy();
    expect(chart.tabIndex).toBe(0);
    expect(container.textContent).toContain("Restricted balances and non-GBP accounts are excluded");
    expect(container.querySelector(".cashflow-forecast-line")).not.toBeNull();
    expect(container.querySelector(".cashflow-today-rule")).not.toBeNull();
  });

  it("supports logical keyboard inspection with exact currency values", async () => {
    const chart = container.querySelector<SVGSVGElement>("svg[role='img']")!;
    expect(container.querySelector(".cashflow-tooltip")).toBeNull();
    await act(async () => chart.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(container.querySelector(".cashflow-tooltip")?.textContent).toContain("£105,000.00");
    expect(container.querySelector(".cashflow-tooltip")?.textContent).toContain("Scheduled supplier payment");
    expect(container.querySelector("[aria-live='polite']")?.textContent).toContain("Forecast closing cash £105,000.00");
    expect(container.querySelector("[aria-live='polite']")?.textContent).toContain("Scheduled supplier payment, confirmed outflow, £5,000.00");
    await act(async () => chart.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })));
    expect(container.querySelector(".cashflow-tooltip")?.textContent).toContain("£100,000.00");
    await act(async () => chart.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(container.querySelector(".cashflow-tooltip")?.textContent).toContain("£110,000.00");
  });

  it("generates rounded, evenly spaced financial ticks", () => {
    const ticks = createNiceNumberTicks([708_612_157, 849_112_157], 5);
    expect(ticks).toEqual([700_000_000, 750_000_000, 800_000_000, 850_000_000]);
    expect(new Set(ticks.slice(1).map((value, index) => value - ticks[index]!))).toEqual(new Set([50_000_000]));
  });

  it("prioritises confirmed forecast event markers", () => {
    expect(container.querySelectorAll(".cashflow-event-marker--confirmed")).toHaveLength(1);
    expect(container.querySelectorAll(".cashflow-event-marker--estimated")).toHaveLength(0);
  });

  it("keeps every confirmed date and only the two largest estimated-only dates", () => {
    const point = (date: string, classification: "confirmed" | "estimated", amountMinor: number) => ({
      date,
      balanceMinor: 100_000_00,
      classification: "Forecast" as const,
      movements: [{ id: date, date, label: date, amountMinor, direction: "outflow" as const, classification }],
    });
    const points = [
      { date: "2026-10-07", balanceMinor: 100_000_00, classification: "Actual" as const, movements: [] },
      point("2026-10-08", "estimated", 100),
      point("2026-10-09", "confirmed", 50),
      point("2026-10-10", "estimated", 300),
      point("2026-10-11", "estimated", 200),
    ];

    expect(selectForecastEventMarkers(points, 1)).toEqual([
      { pointIndex: 2, classification: "confirmed" },
      { pointIndex: 3, classification: "estimated" },
      { pointIndex: 4, classification: "estimated" },
    ]);
  });

  it("offers a visible equivalent data table", async () => {
    const button = container.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    expect(button.textContent).toContain("View as table");
    await act(async () => button.click());
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const table = document.getElementById(button.getAttribute("aria-controls")!);
    expect(table?.querySelectorAll("tbody tr")).toHaveLength(4);
    expect(table?.textContent).toContain("Scheduled supplier payment");
    expect(table?.textContent).toContain("Lower illustrative projection");
    expect(table?.textContent).toContain("Movement detail unavailable — synthetic closing balance");
    expect(table?.textContent).toContain("No modelled movement");
  });
});
