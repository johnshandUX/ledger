"use client";

import {
  createCashflowForecast,
  addIsoDays,
  getEligibleCashPositionMinor,
  createCashPositionHistory,
  getEligibleCashAccounts,
  summariseCashflowForecast,
  type CashflowForecast,
  type CashflowMovement as DomainCashflowMovement,
  type FinanceDataset,
} from "@johnshandux/ledger-synthetic-finance";
import { formatCurrencyAmount } from "@johnshandux/ledger-design-system";
import { useMemo, useState } from "react";
import { BANK_BUSINESS_ID } from "../../src/finance/environment";
import { useBankRuntimeData, useBankState } from "../BankStateProvider";
import type { BankRuntimeData } from "../../src/finance/runtime-data";
import { useEffectiveAccounts, useEffectiveBalances, useEffectivePayments } from "../useBankEffectiveState";
import { CashflowChart, type CashflowChartData, type CashflowSelectionRequest } from "./CashflowChart";
import { CashflowSupport } from "./CashflowSupport";

const exactCurrency = (minor: number) => formatCurrencyAmount(minor / 100, "GBP", "en-GB");

function compactCurrency(minor: number, fractionDigits = 2) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    notation: "compact",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(minor / 100);
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  }).format(new Date(`${date}T12:00:00Z`));
}

function addMinorUnits(left: number, right: number) {
  const total = left + right;
  if (!Number.isSafeInteger(total)) {
    throw new RangeError("Derived minor-unit total exceeds the safe integer range.");
  }
  return total;
}

export type CashflowViewModel = Readonly<{
  currentPositionMinor: number;
  projectedPositionMinor: number;
  projectedChangeMinor: number;
  lowestPositionMinor: number;
  lowestPositionDate: string;
  lowPointChangeMinor: number;
  recoversAfterLow: boolean;
  confirmedOutflowsToLowMinor: number;
  estimatedOutflowsToLowMinor: number;
  estimatedInflowsToLowMinor: number;
}>;

export function createCashflowViewModel(data: CashflowChartData): CashflowViewModel {
  const currentPositionMinor = data.historical.at(-1)?.closingBalanceMinor ?? 0;
  const projectedPositionMinor = data.forecast.at(-1)?.closingBalanceMinor ?? currentPositionMinor;
  const lowest = data.forecast.reduce((minimum, point) =>
    point.closingBalanceMinor < minimum.closingBalanceMinor ? point : minimum,
  data.forecast[0]!);
  const movementsToLow = data.forecast.filter(point => point.date <= lowest.date).flatMap(point => point.movements);
  const lowestIndex = data.forecast.findIndex(point => point.date === lowest.date);
  const sum = (classification: "confirmed" | "estimated", direction: "inflow" | "outflow") => movementsToLow
    .filter(movement => movement.classification === classification && movement.direction === direction)
    .reduce((total, movement) => total + Math.abs(movement.amountMinor), 0);

  return {
    currentPositionMinor,
    projectedPositionMinor,
    projectedChangeMinor: projectedPositionMinor - currentPositionMinor,
    lowestPositionMinor: lowest.closingBalanceMinor,
    lowestPositionDate: lowest.date,
    lowPointChangeMinor: lowest.closingBalanceMinor - currentPositionMinor,
    recoversAfterLow: data.forecast.slice(lowestIndex + 1).some(point => point.closingBalanceMinor > lowest.closingBalanceMinor),
    confirmedOutflowsToLowMinor: sum("confirmed", "outflow"),
    estimatedOutflowsToLowMinor: sum("estimated", "outflow"),
    estimatedInflowsToLowMinor: sum("estimated", "inflow"),
  };
}

export function CashflowExperience() {
  const { baseline } = useBankState();
  const runtimeData = useBankRuntimeData();
  const accounts = useEffectiveAccounts();
  const balances = useEffectiveBalances();
  const payments = useEffectivePayments();
  const [selectionRequest, setSelectionRequest] = useState<CashflowSelectionRequest>();

  const data = useMemo(() => createCashflowChartData({
    ...baseline,
    accounts,
    balances,
    payments,
  } as unknown as FinanceDataset, baseline as unknown as FinanceDataset, runtimeData), [accounts, balances, baseline, payments, runtimeData]);
  const viewModel = useMemo(() => createCashflowViewModel(data), [data]);
  const changeDirection = viewModel.projectedChangeMinor >= 0 ? "increase" : "decrease";

  return <div className="cashflow-workspace">
    <p className="cashflow-scope">
      Caldermere Ltd <span aria-hidden="true">·</span> GBP cash position <span aria-hidden="true">·</span> Valuation date {formatDate(data.valuationDate)} <span aria-hidden="true">·</span> 90 days + 30-day forecast
    </p>

    <section className="cashflow-metrics" aria-label="Cashflow summary">
      <div className="cashflow-metric">
        <p className="cashflow-metric-label">Current cash position</p>
        <p className="cashflow-metric-value" aria-label={exactCurrency(viewModel.currentPositionMinor)} title={exactCurrency(viewModel.currentPositionMinor)}>{compactCurrency(viewModel.currentPositionMinor)}</p>
        <p className="cashflow-metric-detail">Across {data.eligibleAccountCount} eligible GBP accounts</p>
      </div>
      <div className="cashflow-metric">
        <p className="cashflow-metric-label">Projected in 30 days</p>
        <p className="cashflow-metric-value" aria-label={exactCurrency(viewModel.projectedPositionMinor)} title={exactCurrency(viewModel.projectedPositionMinor)}>{compactCurrency(viewModel.projectedPositionMinor)}</p>
        <p className="cashflow-metric-detail cashflow-metric-detail--forecast">
          {viewModel.projectedChangeMinor >= 0 ? "+" : "−"}{compactCurrency(Math.abs(viewModel.projectedChangeMinor), 1)} projected {changeDirection}
        </p>
      </div>
      <div className="cashflow-metric">
        <p className="cashflow-metric-label">Lowest projected</p>
        <p className="cashflow-metric-value" aria-label={exactCurrency(viewModel.lowestPositionMinor)} title={exactCurrency(viewModel.lowestPositionMinor)}>{compactCurrency(viewModel.lowestPositionMinor)}</p>
        <p className="cashflow-metric-detail">{formatDate(viewModel.lowestPositionDate)}</p>
      </div>
    </section>

    <CashflowChart data={data} selectionRequest={selectionRequest} />

    <section className="cashflow-insight" aria-labelledby="cashflow-insight-title">
      <div>
        <p className="cashflow-insight-eyebrow">Forecast insight</p>
        <h2 id="cashflow-insight-title">
          {viewModel.lowPointChangeMinor < 0 && viewModel.recoversAfterLow
            ? `Cash could fall by ${compactCurrency(Math.abs(viewModel.lowPointChangeMinor), 1)} before recovering`
            : viewModel.lowPointChangeMinor < 0
              ? `Cash could fall by ${compactCurrency(Math.abs(viewModel.lowPointChangeMinor), 1)} over the forecast period`
              : "Cash is projected to remain above its current position"}
        </h2>
        <p>
          The lowest projected closing position is {exactCurrency(viewModel.lowestPositionMinor)} on {formatDate(viewModel.lowestPositionDate)}.
          {viewModel.confirmedOutflowsToLowMinor > 0 && ` Up to that date, the model includes ${compactCurrency(viewModel.confirmedOutflowsToLowMinor, 1)} of confirmed outflows.`}
          {viewModel.estimatedOutflowsToLowMinor > 0 && ` It also includes ${compactCurrency(viewModel.estimatedOutflowsToLowMinor, 1)} of estimated outflows and ${compactCurrency(viewModel.estimatedInflowsToLowMinor, 1)} of estimated inflows.`}
          {" "}This deterministic forecast is illustrative, not a guaranteed outcome.
        </p>
      </div>
      <button
        type="button"
        className="cashflow-insight-action ledger-link"
        onClick={() => setSelectionRequest(current => ({
          date: viewModel.lowestPositionDate,
          requestId: (current?.requestId ?? 0) + 1,
        }))}
      >
        Explore this period <span aria-hidden="true">→</span>
      </button>
    </section>

    <CashflowSupport
      data={data}
      onSelectDate={(date) => setSelectionRequest(current => ({
        date,
        requestId: (current?.requestId ?? 0) + 1,
      }))}
    />
  </div>;
}

export function createCashflowChartData(dataset: FinanceDataset, baselineDataset: FinanceDataset = dataset, runtimeData?: BankRuntimeData): CashflowChartData {
  if (runtimeData) return createSnapshotChartData(dataset, runtimeData);
  const baselineHistory = createCashPositionHistory(baselineDataset, BANK_BUSINESS_ID);
  const effectiveValuationDay = createCashPositionHistory(dataset, BANK_BUSINESS_ID).at(-1)!;
  const history = baselineHistory.map((day, index) => index === baselineHistory.length - 1 ? effectiveValuationDay : day);
  const forecast = createCashflowForecast(dataset, BANK_BUSINESS_ID, history);
  const forecastSummary = summariseCashflowForecast(forecast);
  const mapMovement = (movement: (typeof forecastSummary.movements)[number]) => ({
    id: movement.id,
    date: movement.date,
    label: movement.label,
    amountMinor: movement.direction === "outflow" ? -Math.abs(movement.amountMinor) : Math.abs(movement.amountMinor),
    direction: movement.direction,
    classification: movement.classification,
  });
  return {
    valuationDate: forecast.valuationDate,
    currency: forecast.currency,
    timezone: forecast.timezone,
    eligibleAccountCount: getEligibleCashAccounts(dataset, BANK_BUSINESS_ID).length,
    forecastSummary: {
      confirmedInflowsMinor: forecastSummary.confirmedInflowsMinor,
      confirmedOutflowsMinor: forecastSummary.confirmedOutflowsMinor,
      estimatedInflowsMinor: forecastSummary.estimatedInflowsMinor,
      estimatedOutflowsMinor: forecastSummary.estimatedOutflowsMinor,
      totalInflowsMinor: forecastSummary.totalInflowsMinor,
      totalOutflowsMinor: forecastSummary.totalOutflowsMinor,
      netMovementMinor: forecastSummary.netMovementMinor,
      movements: forecastSummary.movements.map(mapMovement),
    },
    historical: history.map((day) => ({
      date: day.date,
      closingBalanceMinor: day.closingBalanceMinor,
      movements: day.materialMovements.map((movement) => ({
        id: movement.id,
        date: movement.date,
        label: movement.label,
        amountMinor: movement.amountMinor,
        direction: movement.direction,
        classification: "actual" as const,
      })),
    })),
    forecast: forecast.days.map((day) => ({
      date: day.date,
      openingBalanceMinor: day.openingCashPositionMinor,
      closingBalanceMinor: day.closingProjectedCashPositionMinor,
      lowerIllustrativeMinor: day.lowerIllustrativeProjectionMinor,
      upperIllustrativeMinor: day.upperIllustrativeProjectionMinor,
      movements: day.movements.map(mapMovement),
    })),
  };
}

function createSnapshotChartData(dataset: FinanceDataset, runtimeData: BankRuntimeData): CashflowChartData {
  const valuationDate = runtimeData.cashflowHistory.at(-1)!.date;
  const end = addIsoDays(valuationDate, 30);
  const eligible = new Set(getEligibleCashAccounts(dataset, BANK_BUSINESS_ID).map(account => account.id));
  const current = getEligibleCashPositionMinor(dataset, BANK_BUSINESS_ID);
  const historical = runtimeData.cashflowHistory.slice(-91).map(day => ({
    date: day.date,
    closingBalanceMinor: day.date === valuationDate ? current : day.closingBalanceMinor,
    movements: [
      { id: `in-${day.date}`, label: "Booked inflows", amountMinor: day.externalInflowMinor, direction: "inflow" as const },
      { id: `out-${day.date}`, label: "Booked outflows", amountMinor: -day.externalOutflowMinor, direction: "outflow" as const },
    ].filter(movement => movement.amountMinor !== 0).map(movement => ({ ...movement, date: day.date, classification: "actual" as const })),
  }));
  const commitments = dataset.payments.flatMap(payment =>
    payment.status === "scheduled" && payment.scheduledFor && eligible.has(payment.sourceAccountId) && payment.currency === "GBP"
      ? [{ id: payment.id, date: payment.scheduledFor, label: payment.reference, amountMinor: payment.amountMinor, direction: "outflow" as const, classification: "confirmed" as const, source: "scheduled-payment" as const, sourceId: payment.id }]
      : []);
  const estimates = runtimeData.cashflowForecast.filter(movement => movement.classification !== "confirmed-commitment").map(movement => ({
    id: movement.id,
    date: movement.date,
    amountMinor: Math.abs(movement.amountMinor),
    label: movement.amountMinor > 0 ? "Estimated receipts" : "Estimated expenditure",
    direction: movement.amountMinor > 0 ? "inflow" as const : "outflow" as const,
    classification: "estimated" as const,
    source: "synthetic-recurring-assumption" as const,
    sourceId: movement.id,
  }));
  const movements: DomainCashflowMovement[] = [...commitments, ...estimates]
    .filter(movement => movement.date > valuationDate && movement.date <= end);
  let closing = current;
  let uncertainty = 0;
  const domainDays = Array.from({ length: 30 }, (_, index) => {
    const date = addIsoDays(valuationDate, index + 1);
    const daily = movements.filter(movement => movement.date === date);
    const openingBalanceMinor = closing;
    const total = (classification: "confirmed" | "estimated", direction: "inflow" | "outflow") => daily
      .filter(movement => movement.classification === classification && movement.direction === direction)
      .reduce((sum, movement) => addMinorUnits(sum, movement.amountMinor), 0);
    const confirmedInflowsMinor = total("confirmed", "inflow");
    const confirmedOutflowsMinor = total("confirmed", "outflow");
    const estimatedInflowsMinor = total("estimated", "inflow");
    const estimatedOutflowsMinor = total("estimated", "outflow");
    for (const movement of daily) {
      closing = addMinorUnits(closing, movement.direction === "inflow" ? movement.amountMinor : -movement.amountMinor);
      if (movement.classification === "estimated") uncertainty = addMinorUnits(uncertainty, Math.round(Math.abs(movement.amountMinor) / 5));
    }
    return {
      date,
      openingCashPositionMinor: openingBalanceMinor,
      confirmedInflowsMinor,
      confirmedOutflowsMinor,
      estimatedInflowsMinor,
      estimatedOutflowsMinor,
      closingProjectedCashPositionMinor: closing,
      lowerIllustrativeProjectionMinor: addMinorUnits(closing, -uncertainty),
      upperIllustrativeProjectionMinor: addMinorUnits(closing, uncertainty),
      movements: daily,
    };
  });
  const domainForecast = {
    valuationDate,
    timezone: "Europe/London",
    currency: "GBP",
    rangeLabel: "Illustrative range",
    rangeMethod: "Symmetric cumulative allowance equal to 20% of estimated movement amounts; confirmed movements add no range width.",
    days: domainDays,
  } satisfies CashflowForecast;
  const summary = summariseCashflowForecast(domainForecast);
  const mapMovement = (movement: DomainCashflowMovement) => ({
    id: movement.id,
    date: movement.date,
    label: movement.label,
    amountMinor: movement.direction === "outflow" ? -Math.abs(movement.amountMinor) : Math.abs(movement.amountMinor),
    direction: movement.direction,
    classification: movement.classification,
  });
  const forecast = domainDays.map(day => ({
    date: day.date,
    openingBalanceMinor: day.openingCashPositionMinor,
    closingBalanceMinor: day.closingProjectedCashPositionMinor,
    lowerIllustrativeMinor: day.lowerIllustrativeProjectionMinor,
    upperIllustrativeMinor: day.upperIllustrativeProjectionMinor,
    movements: day.movements.map(mapMovement),
  }));
  return {
    valuationDate, currency: "GBP", timezone: "Europe/London", eligibleAccountCount: eligible.size, historical, forecast,
    forecastSummary: {
      confirmedInflowsMinor: summary.confirmedInflowsMinor,
      confirmedOutflowsMinor: summary.confirmedOutflowsMinor,
      estimatedInflowsMinor: summary.estimatedInflowsMinor,
      estimatedOutflowsMinor: summary.estimatedOutflowsMinor,
      totalInflowsMinor: summary.totalInflowsMinor,
      totalOutflowsMinor: summary.totalOutflowsMinor,
      netMovementMinor: summary.netMovementMinor,
      movements: summary.movements.map(mapMovement),
    },
  };
}
