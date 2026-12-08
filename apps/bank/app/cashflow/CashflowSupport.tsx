"use client";

import { Button, formatCurrencyAmount } from "@johnshandux/ledger-design-system";
import { useMemo, useState } from "react";
import type { CashflowChartData, CashflowMovement } from "./CashflowChart";

const INITIAL_MOVEMENT_COUNT = 5;

const exactCurrency = (minor: number) => formatCurrencyAmount(minor / 100, "GBP", "en-GB");

function compactCurrency(minor: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(minor / 100);
}

function formatMovementDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  }).format(new Date(`${date}T12:00:00Z`));
}

export type UpcomingCashflowMovement = CashflowMovement & Readonly<{ forecastBalanceMinor: number }>;

export type CashflowSupportModel = Readonly<{
  confirmedInflowsMinor: number;
  confirmedOutflowsMinor: number;
  estimatedInflowsMinor: number;
  estimatedOutflowsMinor: number;
  totalInflowsMinor: number;
  totalOutflowsMinor: number;
  netMovementMinor: number;
  upcomingMovements: readonly UpcomingCashflowMovement[];
}>;

export function createCashflowSupportModel(data: CashflowChartData): CashflowSupportModel {
  const upcomingMovements = data.forecastSummary.movements.map(movement => ({
    ...movement,
    forecastBalanceMinor: data.forecast.find(day => day.date === movement.date)?.closingBalanceMinor ?? 0,
  }));

  return {
    confirmedInflowsMinor: data.forecastSummary.confirmedInflowsMinor,
    confirmedOutflowsMinor: data.forecastSummary.confirmedOutflowsMinor,
    estimatedInflowsMinor: data.forecastSummary.estimatedInflowsMinor,
    estimatedOutflowsMinor: data.forecastSummary.estimatedOutflowsMinor,
    totalInflowsMinor: data.forecastSummary.totalInflowsMinor,
    totalOutflowsMinor: data.forecastSummary.totalOutflowsMinor,
    netMovementMinor: data.forecastSummary.netMovementMinor,
    upcomingMovements,
  };
}

export function CashflowSupport({
  data,
  onSelectDate,
}: {
  data: CashflowChartData;
  onSelectDate: (date: string) => void;
}) {
  const model = useMemo(() => createCashflowSupportModel(data), [data]);
  const [showAllMovements, setShowAllMovements] = useState(false);
  const scaleMaximum = Math.max(model.totalInflowsMinor, model.totalOutflowsMinor, 1);
  const visibleMovements = showAllMovements
    ? model.upcomingMovements
    : model.upcomingMovements.slice(0, INITIAL_MOVEMENT_COUNT);
  const remainingMovementCount = model.upcomingMovements.length - INITIAL_MOVEMENT_COUNT;
  const hasMovements = model.upcomingMovements.length > 0;
  const netDirection = model.netMovementMinor < 0 ? "Decrease" : model.netMovementMinor > 0 ? "Increase" : "No net movement";
  const netPrefix = model.netMovementMinor < 0 ? "−" : model.netMovementMinor > 0 ? "+" : "";

  return <section className="cashflow-support" aria-label="Forecast supporting information">
    <section className="cashflow-flow-comparison" aria-labelledby="cashflow-flow-title">
      <header className="cashflow-support-heading">
        <h2 id="cashflow-flow-title">Money in and money out</h2>
        <p>Expected movement across the 30-day forecast.</p>
      </header>

      {hasMovements ? <>
        <div className="cashflow-flow-bars" aria-label={`Projected money in ${exactCurrency(model.totalInflowsMinor)}. Projected money out ${exactCurrency(model.totalOutflowsMinor)}.`}>
          <div className="cashflow-flow-row">
            <div className="cashflow-flow-label"><span>Money in</span><strong>{compactCurrency(model.totalInflowsMinor)}</strong></div>
            <div className="cashflow-flow-track" aria-hidden="true"><span className="cashflow-flow-bar cashflow-flow-bar--inflow" style={{ width: `${(model.totalInflowsMinor / scaleMaximum) * 100}%` }} /></div>
            <p><span>Confirmed {compactCurrency(model.confirmedInflowsMinor)}</span><span>Estimated {compactCurrency(model.estimatedInflowsMinor)}</span></p>
          </div>
          <div className="cashflow-flow-row">
            <div className="cashflow-flow-label"><span>Money out</span><strong>{compactCurrency(model.totalOutflowsMinor)}</strong></div>
            <div className="cashflow-flow-track" aria-hidden="true"><span className="cashflow-flow-bar cashflow-flow-bar--outflow" style={{ width: `${(model.totalOutflowsMinor / scaleMaximum) * 100}%` }} /></div>
            <p><span>Confirmed {compactCurrency(model.confirmedOutflowsMinor)}</span><span>Estimated {compactCurrency(model.estimatedOutflowsMinor)}</span></p>
          </div>
        </div>
        <div className="cashflow-flow-net">
          <span>Net projected movement</span>
          <strong aria-label={model.netMovementMinor === 0 ? `${netDirection}, ${exactCurrency(0)}` : `${netDirection} of ${exactCurrency(Math.abs(model.netMovementMinor))}`}>
            {netPrefix}{exactCurrency(Math.abs(model.netMovementMinor))}
          </strong>
        </div>
      </> : <p className="cashflow-support-empty">No projected cash movements are currently included in this forecast.</p>}
    </section>

    <section className="cashflow-upcoming" aria-labelledby="cashflow-upcoming-title">
      <header className="cashflow-support-heading">
        <h2 id="cashflow-upcoming-title">Upcoming cash movements</h2>
        <p>Select a movement to inspect its date in the cash-position chart.</p>
      </header>

      {hasMovements ? <>
        <ol className="cashflow-movement-list">
          {visibleMovements.map(movement => {
            const signedAmount = `${movement.direction === "outflow" ? "−" : "+"}${exactCurrency(Math.abs(movement.amountMinor))}`;
            return <li key={movement.id}>
              <button
                type="button"
                onClick={() => onSelectDate(movement.date)}
                aria-label={`${formatMovementDate(movement.date)}, ${movement.label}, ${movement.classification} ${movement.direction}, ${signedAmount}. Inspect projected closing cash ${exactCurrency(movement.forecastBalanceMinor)}.`}
              >
                <time dateTime={movement.date}>{formatMovementDate(movement.date)}</time>
                <span className="cashflow-movement-description">
                  <strong>{movement.label}</strong>
                  <small className={`cashflow-movement-classification cashflow-movement-classification--${movement.classification}`}>{movement.classification}</small>
                </span>
                <span className={`cashflow-movement-amount cashflow-movement-amount--${movement.direction}`}>{signedAmount}</span>
              </button>
            </li>;
          })}
        </ol>
        {remainingMovementCount > 0 && <Button
          className="cashflow-movement-toggle"
          variant="secondary"
          size="small"
          type="button"
          aria-expanded={showAllMovements}
          onClick={() => setShowAllMovements(value => !value)}
        >
          {showAllMovements ? "Show fewer movements" : `Show all ${model.upcomingMovements.length} movements`}
        </Button>}
      </> : <p className="cashflow-support-empty">No upcoming movements are included in the current 30-day forecast.</p>}
    </section>
  </section>;
}
