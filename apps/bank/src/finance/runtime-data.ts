import type {
  CashflowDailyPoint,
  ForecastMovement,
  FinanceDataset,
} from "@johnshandux/ledger-synthetic-finance";

export type BankRuntimeData = Readonly<{
  cashflowHistory: readonly CashflowDailyPoint[];
  cashflowForecast: readonly ForecastMovement[];
}>;

export type BankRuntimeSnapshot = Readonly<{
  baseline: FinanceDataset;
  runtimeData: BankRuntimeData;
}>;
