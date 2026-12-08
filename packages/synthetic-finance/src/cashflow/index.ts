import type { Account, AccountId, BusinessId, IsoDate, MinorUnitAmount } from "../domain/index.js";
import { addUtcDays } from "../internal/date.js";
import { addMinorUnits } from "../internal/money.js";
import type { FinanceDataset } from "../validation/index.js";

export const CALDERMERE_CASHFLOW_VALUATION_DATE = "2026-10-07" as IsoDate;
export const CALDERMERE_CASHFLOW_TIMEZONE = "Europe/London";
export const CALDERMERE_CASHFLOW_HISTORY_DAYS = 90;
export const CALDERMERE_CASHFLOW_FORECAST_DAYS = 30;

export type CashflowMovementClassification = "confirmed" | "estimated";
export type CashflowMovementDirection = "inflow" | "outflow";
export interface CashflowMovement { id: string; date: IsoDate; amountMinor: MinorUnitAmount; direction: CashflowMovementDirection; classification: CashflowMovementClassification; label: string; source: "scheduled-payment" | "synthetic-recurring-assumption"; sourceId: string; }
export interface AccountClosingBalance { accountId: AccountId; closingBalanceMinor: MinorUnitAmount; }
export interface HistoricalCashflowMovement { id: string; date: IsoDate; amountMinor: MinorUnitAmount; direction: CashflowMovementDirection; label: string; source: "synthetic-history-assumption"; }
export interface HistoricalCashPositionDay { date: IsoDate; closingBalanceMinor: MinorUnitAmount; accountClosings: AccountClosingBalance[]; materialMovements: HistoricalCashflowMovement[]; source: "synthetic-reconciled-history"; assumptionId: "caldermere-history-v2"; }
export interface ForecastCashPositionDay { date: IsoDate; openingCashPositionMinor: MinorUnitAmount; confirmedInflowsMinor: MinorUnitAmount; confirmedOutflowsMinor: MinorUnitAmount; estimatedInflowsMinor: MinorUnitAmount; estimatedOutflowsMinor: MinorUnitAmount; closingProjectedCashPositionMinor: MinorUnitAmount; lowerIllustrativeProjectionMinor: MinorUnitAmount; upperIllustrativeProjectionMinor: MinorUnitAmount; movements: CashflowMovement[]; }
export interface CashflowForecast { valuationDate: IsoDate; timezone: typeof CALDERMERE_CASHFLOW_TIMEZONE; currency: "GBP"; rangeLabel: "Illustrative range"; rangeMethod: string; days: ForecastCashPositionDay[]; }
export interface EstimatedCashflowAssumption { id: string; label: string; direction: CashflowMovementDirection; amountMinor: MinorUnitAmount; dates: readonly IsoDate[]; }
export interface CashflowForecastSummary {
  confirmedInflowsMinor: MinorUnitAmount;
  confirmedOutflowsMinor: MinorUnitAmount;
  estimatedInflowsMinor: MinorUnitAmount;
  estimatedOutflowsMinor: MinorUnitAmount;
  totalInflowsMinor: MinorUnitAmount;
  totalOutflowsMinor: MinorUnitAmount;
  netMovementMinor: MinorUnitAmount;
  movements: CashflowMovement[];
}

/**
 * Hand-authored material events used only by the reconciled history fixture. They explain its
 * largest changes without claiming a relationship to Caldermere's incomplete transaction ledger.
 */
export const caldermereHistoricalCashflowMovements = [
  { id: "history-quarterly-contract-receipt", date: "2026-07-24", amountMinor: 21_500_000, direction: "inflow", label: "Synthetic quarterly contract receipt", source: "synthetic-history-assumption" },
  { id: "history-equipment-supplier-run", date: "2026-08-12", amountMinor: 17_800_000, direction: "outflow", label: "Synthetic equipment supplier run", source: "synthetic-history-assumption" },
  { id: "history-project-milestone-receipt", date: "2026-09-08", amountMinor: 25_600_000, direction: "inflow", label: "Synthetic project milestone receipt", source: "synthetic-history-assumption" },
  { id: "history-payroll-and-tax-run", date: "2026-09-25", amountMinor: 14_200_000, direction: "outflow", label: "Synthetic payroll and tax run", source: "synthetic-history-assumption" },
] as const satisfies readonly HistoricalCashflowMovement[];

/** Explicit fictional demo assumptions; never inferred predictions or accounting records. */
export const caldermereEstimatedCashflowAssumptions = [
  { id: "estimated-customer-receipts-weekly", label: "Estimated weekly customer receipts", direction: "inflow", amountMinor: 18_000_000, dates: ["2026-10-09", "2026-10-16", "2026-10-23", "2026-10-30", "2026-11-06"] },
  { id: "estimated-supplier-run-weekly", label: "Estimated weekly supplier run", direction: "outflow", amountMinor: 9_500_000, dates: ["2026-10-13", "2026-10-20", "2026-10-27", "2026-11-03"] },
  { id: "estimated-operating-costs-monthly", label: "Estimated monthly operating costs", direction: "outflow", amountMinor: 7_200_000, dates: ["2026-11-02"] },
] as const satisfies readonly EstimatedCashflowAssumption[];

export function getEligibleCashAccounts(dataset: FinanceDataset, businessId: BusinessId): Account[] {
  return dataset.accounts.filter((account) => account.businessId === businessId && account.currency === "GBP" && account.status === "active" && account.accountType !== "restricted");
}

export function getEligibleCashPositionMinor(dataset: FinanceDataset, businessId: BusinessId): MinorUnitAmount {
  return sumMinorUnits(getEligibleAccountBalances(dataset, businessId).map(({ balance }) => balance));
}

/** Synthetic reconciled balances, not a reconstruction from the transaction ledger. */
export function createCashPositionHistory(dataset: FinanceDataset, businessId: BusinessId): HistoricalCashPositionDay[] {
  const accounts = getEligibleAccountBalances(dataset, businessId);
  const finalPosition = sumMinorUnits(accounts.map(({ balance }) => balance));
  const dates = Array.from({ length: CALDERMERE_CASHFLOW_HISTORY_DAYS + 1 }, (_, index) =>
    addUtcDays(CALDERMERE_CASHFLOW_VALUATION_DATE, index - CALDERMERE_CASHFLOW_HISTORY_DAYS),
  );
  const dailyChanges = dates.slice(1).map((date, index) => createSyntheticHistoricalDailyChange(date, index));
  const openingPosition = addMinorUnits(finalPosition, -sumMinorUnits(dailyChanges));
  let aggregate = openingPosition;

  return dates.map((date, index) => {
    if (index > 0) aggregate = addMinorUnits(aggregate, dailyChanges[index - 1]!);
    const materialMovements = caldermereHistoricalCashflowMovements.filter((movement) => movement.date === date);
    return {
      date,
      closingBalanceMinor: aggregate,
      accountClosings: allocateAggregateAcrossAccounts(aggregate, accounts),
      materialMovements,
      source: "synthetic-reconciled-history",
      assumptionId: "caldermere-history-v2",
    };
  });
}

export function createCashflowForecast(dataset: FinanceDataset, businessId: BusinessId, history: readonly HistoricalCashPositionDay[], assumptions: readonly EstimatedCashflowAssumption[] = caldermereEstimatedCashflowAssumptions): CashflowForecast {
  const valuationPosition = history.find(({ date }) => date === CALDERMERE_CASHFLOW_VALUATION_DATE)?.closingBalanceMinor;
  if (valuationPosition === undefined) throw new RangeError(`History must include ${CALDERMERE_CASHFLOW_VALUATION_DATE}.`);
  const eligibleAccountIds = new Set(getEligibleCashAccounts(dataset, businessId).map(({ id }) => id));
  const forecastEnd = addUtcDays(CALDERMERE_CASHFLOW_VALUATION_DATE, CALDERMERE_CASHFLOW_FORECAST_DAYS);
  const movements: CashflowMovement[] = [
    ...dataset.payments.filter((payment) => payment.businessId === businessId && payment.currency === "GBP" && payment.status === "scheduled" && payment.scheduledFor !== undefined && payment.scheduledFor > CALDERMERE_CASHFLOW_VALUATION_DATE && payment.scheduledFor <= forecastEnd && eligibleAccountIds.has(payment.sourceAccountId)).map((payment): CashflowMovement => ({ id: `confirmed-${payment.id}`, date: payment.scheduledFor!, amountMinor: payment.amountMinor, direction: "outflow", classification: "confirmed", label: `Scheduled payment ${payment.reference}`, source: "scheduled-payment", sourceId: payment.id })),
    ...assumptions.flatMap((assumption) => assumption.dates.filter((date) => date > CALDERMERE_CASHFLOW_VALUATION_DATE && date <= forecastEnd).map((date): CashflowMovement => ({ id: `${assumption.id}-${date}`, date, amountMinor: assumption.amountMinor, direction: assumption.direction, classification: "estimated", label: assumption.label, source: "synthetic-recurring-assumption", sourceId: assumption.id }))),
  ];
  let previousClose = valuationPosition;
  let cumulativeEstimatedUncertaintyMinor = 0;
  const days = Array.from({ length: CALDERMERE_CASHFLOW_FORECAST_DAYS }, (_, index) => {
    const date = addUtcDays(CALDERMERE_CASHFLOW_VALUATION_DATE, index + 1);
    const dailyMovements = movements.filter((movement) => movement.date === date);
    const confirmedInflowsMinor = sumMovements(dailyMovements, "confirmed", "inflow");
    const confirmedOutflowsMinor = sumMovements(dailyMovements, "confirmed", "outflow");
    const estimatedInflowsMinor = sumMovements(dailyMovements, "estimated", "inflow");
    const estimatedOutflowsMinor = sumMovements(dailyMovements, "estimated", "outflow");
    const openingCashPositionMinor = previousClose;
    const closingProjectedCashPositionMinor = sumMinorUnits([openingCashPositionMinor, confirmedInflowsMinor, -confirmedOutflowsMinor, estimatedInflowsMinor, -estimatedOutflowsMinor]);
    cumulativeEstimatedUncertaintyMinor = addMinorUnits(cumulativeEstimatedUncertaintyMinor, Math.round(addMinorUnits(estimatedInflowsMinor, estimatedOutflowsMinor) * 0.2));
    previousClose = closingProjectedCashPositionMinor;
    return { date, openingCashPositionMinor, confirmedInflowsMinor, confirmedOutflowsMinor, estimatedInflowsMinor, estimatedOutflowsMinor, closingProjectedCashPositionMinor, lowerIllustrativeProjectionMinor: addMinorUnits(closingProjectedCashPositionMinor, -cumulativeEstimatedUncertaintyMinor), upperIllustrativeProjectionMinor: addMinorUnits(closingProjectedCashPositionMinor, cumulativeEstimatedUncertaintyMinor), movements: dailyMovements } satisfies ForecastCashPositionDay;
  });
  return { valuationDate: CALDERMERE_CASHFLOW_VALUATION_DATE, timezone: CALDERMERE_CASHFLOW_TIMEZONE, currency: "GBP", rangeLabel: "Illustrative range", rangeMethod: "Symmetric cumulative allowance equal to 20% of estimated movement amounts; confirmed movements add no range width.", days };
}

/**
 * Derives the Stage 2 movement summary from the forecast itself. This selector does not infer or
 * duplicate movements: each forecast movement is counted once, and its ordered list uses explicit
 * secondary keys so presentation remains stable when several movements share a value date.
 */
export function summariseCashflowForecast(forecast: CashflowForecast): CashflowForecastSummary {
  const movements = forecast.days
    .flatMap(({ movements: dailyMovements }) => dailyMovements)
    .sort((left, right) => left.date.localeCompare(right.date)
      || classificationOrder(left.classification) - classificationOrder(right.classification)
      || directionOrder(left.direction) - directionOrder(right.direction)
      || left.label.localeCompare(right.label)
      || left.id.localeCompare(right.id));
  const confirmedInflowsMinor = sumMovements(movements, "confirmed", "inflow");
  const confirmedOutflowsMinor = sumMovements(movements, "confirmed", "outflow");
  const estimatedInflowsMinor = sumMovements(movements, "estimated", "inflow");
  const estimatedOutflowsMinor = sumMovements(movements, "estimated", "outflow");
  const totalInflowsMinor = addMinorUnits(confirmedInflowsMinor, estimatedInflowsMinor);
  const totalOutflowsMinor = addMinorUnits(confirmedOutflowsMinor, estimatedOutflowsMinor);
  return {
    confirmedInflowsMinor,
    confirmedOutflowsMinor,
    estimatedInflowsMinor,
    estimatedOutflowsMinor,
    totalInflowsMinor,
    totalOutflowsMinor,
    netMovementMinor: addMinorUnits(totalInflowsMinor, -totalOutflowsMinor),
    movements,
  };
}

function getEligibleAccountBalances(dataset: FinanceDataset, businessId: BusinessId): Array<{ account: Account; balance: MinorUnitAmount }> {
  return getEligibleCashAccounts(dataset, businessId).map((account) => {
    const snapshot = dataset.balances.filter(({ accountId }) => accountId === account.id).reduce<(typeof dataset.balances)[number] | undefined>((latest, balance) => (!latest || balance.asOf > latest.asOf ? balance : latest), undefined);
    if (!snapshot) throw new Error(`Eligible account ${account.id} has no balance snapshot.`);
    return { account, balance: snapshot.ledgerBalanceMinor };
  });
}

function allocateAggregateAcrossAccounts(aggregate: MinorUnitAmount, accounts: readonly { account: Account; balance: MinorUnitAmount }[]): AccountClosingBalance[] {
  const canonicalTotal = sumMinorUnits(accounts.map(({ balance }) => balance));
  let allocated = 0;
  return accounts.map(({ account, balance }, index) => {
    const closingBalanceMinor = index === accounts.length - 1 ? addMinorUnits(aggregate, -allocated) : proportionalMinorUnits(aggregate, balance, canonicalTotal);
    allocated = addMinorUnits(allocated, closingBalanceMinor);
    return { accountId: account.id, closingBalanceMinor };
  });
}

function sumMovements(movements: readonly CashflowMovement[], classification: CashflowMovementClassification, direction: CashflowMovementDirection): MinorUnitAmount {
  return sumMinorUnits(movements.filter((movement) => movement.classification === classification && movement.direction === direction).map(({ amountMinor }) => amountMinor));
}

function sumMinorUnits(values: readonly MinorUnitAmount[]): MinorUnitAmount {
  return values.reduce(addMinorUnits, 0);
}

function classificationOrder(classification: CashflowMovementClassification): number {
  return classification === "confirmed" ? 0 : 1;
}

function directionOrder(direction: CashflowMovementDirection): number {
  return direction === "inflow" ? 0 : 1;
}

/**
 * A versioned, deterministic operating-flow assumption. The two hand-authored cycles use
 * different lengths so the fixture does not imply a repeated weekly pattern. Material events are
 * layered on by date and remain separately inspectable in the returned history.
 */
function createSyntheticHistoricalDailyChange(date: IsoDate, index: number): MinorUnitAmount {
  const elevenDayOperatingCycle = [
    -1_900_000, 1_100_000, 2_700_000, -600_000, 1_500_000, -2_300_000,
    3_100_000, 400_000, -1_200_000, 2_000_000, -800_000,
  ] as const;
  const seventeenDayCollectionCycle = [
    900_000, -400_000, 1_300_000, -1_100_000, 600_000, 1_700_000, -700_000,
    200_000, -1_500_000, 1_100_000, 500_000, -900_000, 1_900_000, -300_000,
    800_000, -1_200_000, 400_000,
  ] as const;
  const routineNetMovement = sumMinorUnits([
    720_000,
    elevenDayOperatingCycle[index % elevenDayOperatingCycle.length]!,
    seventeenDayCollectionCycle[index % seventeenDayCollectionCycle.length]!,
  ]);
  const materialNetMovement = sumMinorUnits(
    caldermereHistoricalCashflowMovements
      .filter((movement) => movement.date === date)
      .map((movement) => movement.direction === "inflow" ? movement.amountMinor : -movement.amountMinor),
  );
  return addMinorUnits(routineNetMovement, materialNetMovement);
}

function proportionalMinorUnits(total: MinorUnitAmount, part: MinorUnitAmount, whole: MinorUnitAmount): MinorUnitAmount {
  if (whole === 0) throw new RangeError("Cannot allocate a cash position across a zero balance total.");
  const numerator = BigInt(total) * BigInt(part);
  const denominator = BigInt(whole);
  const magnitude = numerator < 0n ? -numerator : numerator;
  const divisor = denominator < 0n ? -denominator : denominator;
  const rounded = (magnitude + divisor / 2n) / divisor;
  const signed = (numerator < 0n) !== (denominator < 0n) ? -rounded : rounded;
  const result = Number(signed);
  if (!Number.isSafeInteger(result)) throw new RangeError("Allocated minor-unit amount exceeds the safe integer range.");
  return result;
}
