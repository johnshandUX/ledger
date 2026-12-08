import type {
  BalanceSnapshot, CardTransaction, ExpenseRecord, IsoDate, IsoDateTime,
  Payment, Transaction,
} from "../domain/index.js";
import type { FinanceDataset } from "../validation/index.js";
import type { CanonicalFinancialEvent, CustomerAccountPosting, TransferRelationship } from "./types.js";

export type BoundedAccountPosition = Readonly<{
  accountId: string;
  currency: string;
  openingBookedBalanceMinor: number;
  closingBookedBalanceMinor: number;
  minimumIntermediateBalanceMinor: number;
  boundaryPolicy: "controlled-current" | "controlled-opening";
}>;

export type CardSettlementRelationship = Readonly<{
  id: string;
  settlementEventId: string;
  fundingAccountId: string;
  periodFrom: IsoDate;
  periodTo: IsoDate;
  currency: "GBP";
  includedCardTransactionIds: readonly string[];
  /** Positive purchase-minus-refund principal; the account posting is its negative. */
  netAmountMinor: number;
}>;

export type CashflowDailyPoint = Readonly<{
  date: IsoDate;
  closingBalanceMinor: number;
  externalInflowMinor: number;
  externalOutflowMinor: number;
}>;

export type ForecastMovement = Readonly<{
  id: string;
  date: IsoDate;
  amountMinor: number;
  currency: "GBP";
  classification: "confirmed-commitment" | "estimated-receipt" | "estimated-expenditure";
  relatedPaymentId?: string;
}>;

export type AdministrativeActivity = Readonly<{
  id: string;
  userId?: string;
  kind: "login" | "invitation" | "access-change";
  occurredAt: IsoDateTime;
  status: "completed" | "outstanding";
  description: string;
}>;

export type BoundedSnapshotIndexes = Readonly<{
  transactionIdsByAccount: Readonly<Record<string, readonly string[]>>;
  postingIdsByAccount: Readonly<Record<string, readonly string[]>>;
  eventIdByPaymentId: Readonly<Record<string, string>>;
}>;

export type CaldermereBoundedSnapshot = Readonly<{
  generatorVersion: string;
  seed: number;
  referenceInstant: IsoDateTime;
  businessDate: IsoDate;
  historyStart: IsoDate;
  forecastEnd: IsoDate;
  finance: FinanceDataset;
  events: readonly CanonicalFinancialEvent[];
  postings: readonly CustomerAccountPosting[];
  transfers: readonly TransferRelationship[];
  positions: readonly BoundedAccountPosition[];
  cardSettlements: readonly CardSettlementRelationship[];
  cashflowHistory: readonly CashflowDailyPoint[];
  cashflowForecast: readonly ForecastMovement[];
  administrativeActivity: readonly AdministrativeActivity[];
  indexes: BoundedSnapshotIndexes;
}>;

export type BoundedSnapshotEvidence = Readonly<{
  accounts: number;
  accountsWithHistory: number;
  transactions: number;
  payments: number;
  cardTransactions: number;
  expenseRecords: number;
  balances: readonly BalanceSnapshot[];
  representativeTransactions: readonly Transaction[];
  representativePayments: readonly Payment[];
  representativeCardTransactions: readonly CardTransaction[];
  representativeExpenses: readonly ExpenseRecord[];
}>;
