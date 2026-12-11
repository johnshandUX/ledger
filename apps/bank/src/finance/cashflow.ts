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
  type Transaction,
} from "@johnshandux/ledger-synthetic-finance";
import { BANK_BUSINESS_ID } from "./environment";
import type { BankRuntimeData } from "./runtime-data";

export type CashflowMovement = Readonly<{
  id: string;
  date: string;
  label: string;
  amountMinor: number;
  direction: "inflow" | "outflow";
  classification: "actual" | "confirmed" | "estimated";
}>;

export type CashflowHistoricalPoint = Readonly<{
  date: string;
  closingBalanceMinor: number;
  movements?: readonly CashflowMovement[];
}>;

export type CashflowForecastPoint = Readonly<{
  date: string;
  openingBalanceMinor: number;
  closingBalanceMinor: number;
  lowerIllustrativeMinor: number;
  upperIllustrativeMinor: number;
  movements: readonly CashflowMovement[];
}>;

export type CashflowChartData = Readonly<{
  valuationDate: string;
  currency: "GBP";
  timezone: "Europe/London";
  eligibleAccountCount: number;
  forecastSummary: Readonly<{
    confirmedInflowsMinor: number;
    confirmedOutflowsMinor: number;
    estimatedInflowsMinor: number;
    estimatedOutflowsMinor: number;
    totalInflowsMinor: number;
    totalOutflowsMinor: number;
    netMovementMinor: number;
    movements: readonly CashflowMovement[];
  }>;
  historical: readonly CashflowHistoricalPoint[];
  forecast: readonly CashflowForecastPoint[];
}>;

function addMinorUnits(left: number, right: number) {
  const total = left + right;
  if (!Number.isSafeInteger(total)) {
    throw new RangeError("Derived minor-unit total exceeds the safe integer range.");
  }
  return total;
}

export function createCashflowChartData(
  dataset: FinanceDataset,
  baselineDataset: FinanceDataset = dataset,
  runtimeData?: BankRuntimeData,
  sessionTransactions: readonly Readonly<Transaction>[] = [],
): CashflowChartData {
  const eligible = new Set(getEligibleCashAccounts(dataset, BANK_BUSINESS_ID).map(({ id }) => id));
  if (runtimeData) return createSnapshotChartData(dataset, runtimeData, eligible, sessionTransactions);
  const baselineHistory = createCashPositionHistory(baselineDataset, BANK_BUSINESS_ID);
  const effectiveValuationDay = createCashPositionHistory(dataset, BANK_BUSINESS_ID).at(-1)!;
  const history = baselineHistory.map((day, index) => index === baselineHistory.length - 1 ? effectiveValuationDay : day);
  const forecast = createCashflowForecast(dataset, BANK_BUSINESS_ID, history);
  const forecastSummary = summariseCashflowForecast(forecast);
  const actuals = sessionActualsForDay(sessionTransactions, eligible, forecast.valuationDate);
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
    eligibleAccountCount: eligible.size,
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
      movements: [...day.materialMovements.map((movement) => ({
        id: movement.id,
        date: movement.date,
        label: movement.label,
        amountMinor: movement.amountMinor,
        direction: movement.direction,
        classification: "actual" as const,
      })), ...(day.date === forecast.valuationDate
        ? actualMovements(day.date, actuals.inflowsMinor, actuals.outflowsMinor, "session-")
        : [])],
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

function createSnapshotChartData(
  dataset: FinanceDataset,
  runtimeData: BankRuntimeData,
  eligible: ReadonlySet<string>,
  sessionTransactions: readonly Readonly<Transaction>[],
): CashflowChartData {
  const valuationDate = runtimeData.cashflowHistory.at(-1)!.date;
  const end = addIsoDays(valuationDate, 30);
  const current = getEligibleCashPositionMinor(dataset, BANK_BUSINESS_ID);
  const actuals = sessionActualsForDay(sessionTransactions, eligible, valuationDate);
  const historical = runtimeData.cashflowHistory.slice(-91).map(day => {
    const isValuationDay = day.date === valuationDate;
    return {
      date: day.date,
      closingBalanceMinor: isValuationDay ? current : day.closingBalanceMinor,
      movements: actualMovements(
        day.date,
        isValuationDay ? addMinorUnits(day.externalInflowMinor, actuals.inflowsMinor) : day.externalInflowMinor,
        isValuationDay ? addMinorUnits(day.externalOutflowMinor, actuals.outflowsMinor) : day.externalOutflowMinor,
      ),
    };
  });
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

function sessionActualsForDay(transactions: readonly Readonly<Transaction>[], eligible: ReadonlySet<string>, date: string) {
  let inflowsMinor = 0;
  let outflowsMinor = 0;
  for (const transaction of transactions) {
    if (transaction.valueDate !== date || transaction.currency !== "GBP" || !eligible.has(transaction.accountId)) continue;
    if (transaction.direction === "credit") inflowsMinor = addMinorUnits(inflowsMinor, transaction.amountMinor);
    else outflowsMinor = addMinorUnits(outflowsMinor, transaction.amountMinor);
  }
  return { inflowsMinor, outflowsMinor };
}

function actualMovements(date: string, inflowsMinor: number, outflowsMinor: number, prefix = ""): CashflowMovement[] {
  const movements: CashflowMovement[] = [
    { id: `${prefix}in-${date}`, date, label: "Booked inflows", amountMinor: inflowsMinor, direction: "inflow", classification: "actual" },
    { id: `${prefix}out-${date}`, date, label: "Booked outflows", amountMinor: -outflowsMinor, direction: "outflow", classification: "actual" },
  ];
  return movements.filter(({ amountMinor }) => amountMinor !== 0);
}
