import { describe, expect, it } from "vitest";
import { caldermereDataset } from "../datasets/caldermere/index.js";
import {
  CALDERMERE_CASHFLOW_FORECAST_DAYS,
  CALDERMERE_CASHFLOW_HISTORY_DAYS,
  CALDERMERE_CASHFLOW_VALUATION_DATE,
  createCashflowForecast,
  createCashPositionHistory,
  caldermereHistoricalCashflowMovements,
  getEligibleCashAccounts,
  getEligibleCashPositionMinor,
  summariseCashflowForecast,
  type CashflowForecast,
  type CashflowMovement,
  type EstimatedCashflowAssumption,
} from "./index.js";

const businessId = caldermereDataset.businesses[0]!.id;

describe("cashflow foundations", () => {
  it("includes active unrestricted GBP accounts only", () => {
    const accounts = getEligibleCashAccounts(caldermereDataset, businessId);
    expect(accounts).toHaveLength(22);
    expect(accounts.every(({ currency, status, accountType }) => currency === "GBP" && status === "active" && accountType !== "restricted")).toBe(true);
    expect(accounts.map(({ id }) => id)).not.toContain("account-restricted-project");
    expect(accounts.map(({ id }) => id)).not.toContain("account-historical-plant");
  });

  it("reconciles valuation history to eligible canonical ledger balances", () => {
    const history = createCashPositionHistory(caldermereDataset, businessId);
    const finalDay = history.at(-1)!;
    expect(history).toHaveLength(CALDERMERE_CASHFLOW_HISTORY_DAYS + 1);
    expect(history[0]!.date).toBe("2026-07-09");
    expect(finalDay.date).toBe(CALDERMERE_CASHFLOW_VALUATION_DATE);
    expect(finalDay.closingBalanceMinor).toBe(837_512_157);
    expect(finalDay.closingBalanceMinor).toBe(getEligibleCashPositionMinor(caldermereDataset, businessId));
    expect(finalDay.accountClosings.reduce((total, item) => total + item.closingBalanceMinor, 0)).toBe(finalDay.closingBalanceMinor);
    for (const closing of finalDay.accountClosings) {
      expect(closing.closingBalanceMinor).toBe(caldermereDataset.balances.find(({ accountId }) => accountId === closing.accountId)?.ledgerBalanceMinor);
    }
  });

  it("keeps the historical fixture deterministic without repeating a weekly sawtooth", () => {
    const first = createCashPositionHistory(caldermereDataset, businessId);
    const second = createCashPositionHistory(caldermereDataset, businessId);
    expect(first).toEqual(second);

    const dailyChanges = first.slice(1).map((day, index) => day.closingBalanceMinor - first[index]!.closingBalanceMinor);
    const sameAsPreviousWeek = dailyChanges.slice(7).filter((change, index) => change === dailyChanges[index]).length;
    expect(new Set(dailyChanges).size).toBeGreaterThan(60);
    expect(sameAsPreviousWeek).toBeLessThan(5);
    expect(first.every((day) => day.accountClosings.reduce((total, account) => total + account.closingBalanceMinor, 0) === day.closingBalanceMinor)).toBe(true);
  });

  it("keeps material historical assumptions explicit and reconciled into daily closes", () => {
    const history = createCashPositionHistory(caldermereDataset, businessId);

    for (const movement of caldermereHistoricalCashflowMovements) {
      const dayIndex = history.findIndex(({ date }) => date === movement.date);
      const day = history[dayIndex]!;
      const previousDay = history[dayIndex - 1]!;
      expect(day.materialMovements).toContainEqual(movement);
      const signedMaterialAmount = movement.direction === "inflow" ? movement.amountMinor : -movement.amountMinor;
      const routineRemainder = day.closingBalanceMinor - previousDay.closingBalanceMinor - signedMaterialAmount;
      expect(Math.abs(routineRemainder)).toBeLessThan(6_000_000);
    }
  });

  it("produces a deterministic 30-day forecast with confirmed and estimated movements", () => {
    const history = createCashPositionHistory(caldermereDataset, businessId);
    const first = createCashflowForecast(caldermereDataset, businessId, history);
    expect(first).toEqual(createCashflowForecast(caldermereDataset, businessId, history));
    expect(first.days).toHaveLength(CALDERMERE_CASHFLOW_FORECAST_DAYS);
    expect(first.days[0]!.date).toBe("2026-10-08");
    expect(first.days.at(-1)!.date).toBe("2026-11-06");
    expect(first.days[0]!.openingCashPositionMinor).toBe(837_512_157);
    expect(first.days[0]!.confirmedOutflowsMinor).toBe(894_418);
    expect(first.days.flatMap(({ movements }) => movements).filter(({ classification }) => classification === "confirmed")).toHaveLength(4);
    expect(first.days.flatMap(({ movements }) => movements).some(({ classification }) => classification === "estimated")).toBe(true);
  });

  it("keeps no-movement dates continuous and ranges estimated movements", () => {
    const forecast = createCashflowForecast(caldermereDataset, businessId, createCashPositionHistory(caldermereDataset, businessId));
    const noMovement = forecast.days.find(({ date }) => date === "2026-10-10")!;
    const firstEstimate = forecast.days.find(({ date }) => date === "2026-10-09")!;
    expect(noMovement.movements).toEqual([]);
    expect(noMovement.closingProjectedCashPositionMinor).toBe(noMovement.openingCashPositionMinor);
    expect(firstEstimate.upperIllustrativeProjectionMinor - firstEstimate.closingProjectedCashPositionMinor).toBe(3_600_000);
    expect(firstEstimate.closingProjectedCashPositionMinor - firstEstimate.lowerIllustrativeProjectionMinor).toBe(3_600_000);
  });

  it("supports negative projected balances without clamping", () => {
    const history = createCashPositionHistory(caldermereDataset, businessId).map((day) => day.date === CALDERMERE_CASHFLOW_VALUATION_DATE ? { ...day, closingBalanceMinor: 100 } : day);
    const assumptions: EstimatedCashflowAssumption[] = [{ id: "stress-outflow", label: "Stress outflow", direction: "outflow", amountMinor: 1_000_000_000, dates: ["2026-10-08"] }];
    const forecast = createCashflowForecast({ ...caldermereDataset, payments: [] }, businessId, history, assumptions);
    expect(forecast.days[0]!.closingProjectedCashPositionMinor).toBe(-999_999_900);
  });

  it("does not read transactions, preventing internal-transfer double counting", () => {
    const history = createCashPositionHistory(caldermereDataset, businessId);
    const duplicated = { ...caldermereDataset, transactions: [...caldermereDataset.transactions, ...caldermereDataset.transactions] };
    expect(createCashPositionHistory(duplicated, businessId)).toEqual(history);
    expect(createCashflowForecast(duplicated, businessId, history)).toEqual(createCashflowForecast(caldermereDataset, businessId, history));
  });

  it("rejects unsafe minor-unit aggregation instead of losing precision", () => {
    const eligibleIds = new Set(getEligibleCashAccounts(caldermereDataset, businessId).slice(0, 2).map(({ id }) => id));
    const unsafe = {
      ...caldermereDataset,
      balances: caldermereDataset.balances.map((balance) => eligibleIds.has(balance.accountId)
        ? { ...balance, ledgerBalanceMinor: Number.MAX_SAFE_INTEGER }
        : balance),
    };
    expect(() => getEligibleCashPositionMinor(unsafe, businessId)).toThrow(RangeError);
  });

  it("excludes scheduled movements outside the 30-day boundary", () => {
    const source = caldermereDataset.payments.find(({ status, currency }) => status === "scheduled" && currency === "GBP")!;
    const history = createCashPositionHistory(caldermereDataset, businessId);
    const dataset = {
      ...caldermereDataset,
      payments: [
        ...caldermereDataset.payments,
        { ...source, id: "payment-before-window", scheduledFor: "2026-10-07" },
        { ...source, id: "payment-after-window", scheduledFor: "2026-11-07" },
      ],
    };
    const ids = createCashflowForecast(dataset, businessId, history).days.flatMap(({ movements }) => movements.map(({ sourceId }) => sourceId));
    expect(ids).not.toContain("payment-before-window");
    expect(ids).not.toContain("payment-after-window");
  });

  it("summarises confirmed and estimated forecast movements and reconciles the closing change", () => {
    const forecast = createCashflowForecast(caldermereDataset, businessId, createCashPositionHistory(caldermereDataset, businessId));
    const summary = summariseCashflowForecast(forecast);
    const opening = forecast.days[0]!.openingCashPositionMinor;
    const closing = forecast.days.at(-1)!.closingProjectedCashPositionMinor;

    expect(summary.confirmedInflowsMinor).toBe(0);
    expect(summary.confirmedOutflowsMinor).toBe(40_780_767);
    expect(summary.estimatedInflowsMinor).toBe(90_000_000);
    expect(summary.estimatedOutflowsMinor).toBe(45_200_000);
    expect(summary.totalInflowsMinor).toBe(90_000_000);
    expect(summary.totalOutflowsMinor).toBe(85_980_767);
    expect(summary.netMovementMinor).toBe(4_019_233);
    expect(closing).toBe(opening + summary.netMovementMinor);
    expect(summary.movements).toHaveLength(forecast.days.flatMap(({ movements }) => movements).length);
  });

  it("orders same-day movements deterministically by classification, direction, label and id", () => {
    const movements: CashflowMovement[] = [
      movement("estimated-out", "estimated", "outflow", "Zulu", "movement-4"),
      movement("confirmed-out", "confirmed", "outflow", "Alpha", "movement-3"),
      movement("estimated-in", "estimated", "inflow", "Beta", "movement-2"),
      movement("confirmed-in", "confirmed", "inflow", "Alpha", "movement-1"),
    ];
    const summary = summariseCashflowForecast(forecastWithMovements(movements));
    expect(summary.movements.map(({ id }) => id)).toEqual([
      "confirmed-in",
      "confirmed-out",
      "estimated-in",
      "estimated-out",
    ]);
  });

  it("handles empty and one-direction forecasts without misleading totals", () => {
    const empty = summariseCashflowForecast(forecastWithMovements([]));
    expect(empty).toMatchObject({
      totalInflowsMinor: 0,
      totalOutflowsMinor: 0,
      netMovementMinor: 0,
      movements: [],
    });

    const outgoing = summariseCashflowForecast(forecastWithMovements([
      movement("only-out", "estimated", "outflow", "Only outflow", "movement-out", 25_000),
    ]));
    expect(outgoing.totalInflowsMinor).toBe(0);
    expect(outgoing.totalOutflowsMinor).toBe(25_000);
    expect(outgoing.netMovementMinor).toBe(-25_000);
  });
});

function movement(
  id: string,
  classification: CashflowMovement["classification"],
  direction: CashflowMovement["direction"],
  label: string,
  sourceId: string,
  amountMinor = 1_000,
): CashflowMovement {
  return {
    id,
    date: "2026-10-08",
    amountMinor,
    direction,
    classification,
    label,
    source: classification === "confirmed" ? "scheduled-payment" : "synthetic-recurring-assumption",
    sourceId,
  };
}

function forecastWithMovements(movements: CashflowMovement[]): CashflowForecast {
  return {
    valuationDate: CALDERMERE_CASHFLOW_VALUATION_DATE,
    timezone: "Europe/London",
    currency: "GBP",
    rangeLabel: "Illustrative range",
    rangeMethod: "Test range",
    days: [{
      date: "2026-10-08",
      openingCashPositionMinor: 100_000,
      confirmedInflowsMinor: 0,
      confirmedOutflowsMinor: 0,
      estimatedInflowsMinor: 0,
      estimatedOutflowsMinor: 0,
      closingProjectedCashPositionMinor: 100_000,
      lowerIllustrativeProjectionMinor: 100_000,
      upperIllustrativeProjectionMinor: 100_000,
      movements,
    }],
  };
}
