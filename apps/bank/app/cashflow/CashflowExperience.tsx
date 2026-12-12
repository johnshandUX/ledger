"use client";

import type { FinanceDataset } from "@johnshandux/ledger-synthetic-finance";
import { Alert, AlertDescription, formatCurrencyAmount } from "@johnshandux/ledger-design-system";
import { useMemo, useState } from "react";
import { createCashflowChartData } from "../../src/finance/cashflow";
import { useBankRuntimeData, useBankState, usePersonalSettings } from "../BankStateProvider";
import { useEffectiveAccounts, useEffectiveBalances, useEffectivePayments, useEffectiveSessionTransactions } from "../useBankEffectiveState";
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
  const { baseline, settings } = useBankState();
  const { estimatedMarkers } = usePersonalSettings();
  const minimum = settings?.business?.cashMinimum;
  const runtimeData = useBankRuntimeData();
  const accounts = useEffectiveAccounts();
  const balances = useEffectiveBalances();
  const payments = useEffectivePayments();
  const sessionTransactions = useEffectiveSessionTransactions();
  const [selectionRequest, setSelectionRequest] = useState<CashflowSelectionRequest>();

  const data = useMemo(() => createCashflowChartData({
    ...baseline,
    accounts,
    balances,
    payments,
  } as unknown as FinanceDataset, baseline as unknown as FinanceDataset, runtimeData, sessionTransactions), [accounts, balances, baseline, payments, runtimeData, sessionTransactions]);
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

    {minimum != null && viewModel.lowestPositionMinor < minimum && <Alert variant="warning">
      <AlertDescription>Forecast cash falls below the {exactCurrency(minimum)} minimum on {formatDate(viewModel.lowestPositionDate)}.</AlertDescription>
    </Alert>}
    <CashflowChart data={data} selectionRequest={selectionRequest} showEstimatedMarkers={estimatedMarkers} />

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
