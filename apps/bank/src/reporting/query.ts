import type { DeepReadonly, FinanceDataset, Transaction } from "@johnshandux/ledger-synthetic-finance";
import { compareTransactionBookings, getBookedCalendarDate } from "../finance/transactions";
import { amountInputToMinor, type ReportConfiguration } from "./configuration";
import type { ReportOutputRow, ReportingDateRange, ReportingDirection } from "./types";

export type ReportingQuery = Readonly<{
  organisationId: string; selectedAccountIds: readonly string[]; period: ReportingDateRange;
  direction: ReportingDirection; minimumAmountMinor?: number; maximumAmountMinor?: number; currency?: string;
}>;
export type ReportingCoverage = Readonly<{
  earliestObservedDate?: string; latestObservedDate?: string; accountIdsWithHistory: readonly string[];
  accountIdsWithoutHistory: readonly string[]; observedRangesByAccount: Readonly<Record<string, ReportingDateRange>>;
  startsBeforeObservedRecords: boolean; endsAfterObservedRecords: boolean;
}>;
export type ReportingQueryResult = Readonly<{ rows: readonly ReportOutputRow[]; coverage: ReportingCoverage; representedCurrencies: readonly string[] }>;
export type ReportingQueryData = Pick<DeepReadonly<FinanceDataset>, "accounts" | "transactions" | "counterparties" | "payments">
  & Readonly<{ sessionTransactionIds?: readonly string[] }>;

export function reportQueryFromConfiguration(configuration: ReportConfiguration, organisationId: string, period: ReportingDateRange): ReportingQuery {
  return { organisationId, selectedAccountIds: configuration.selectedAccountIds, period, direction: configuration.direction,
    minimumAmountMinor: amountInputToMinor(configuration.filters.minimumAmount),
    maximumAmountMinor: amountInputToMinor(configuration.filters.maximumAmount),
    currency: configuration.filters.currency || undefined };
}

export function queryTransactionsForReport(dataset: ReportingQueryData, query: ReportingQuery): ReportingQueryResult {
  const organisationAccountIds = new Set(dataset.accounts.filter(account => account.businessId === query.organisationId).map(account => account.id));
  const requestedIds = [...new Set(query.selectedAccountIds)];
  const invalidIds = requestedIds.filter(id => !organisationAccountIds.has(id));
  if (invalidIds.length > 0) throw new Error(`Unknown or inaccessible account IDs: ${invalidIds.join(", ")}`);
  const ineligibleIds = dataset.accounts.filter(account => requestedIds.includes(account.id) && !isReportingAccountEligible(account)).map(account => account.id);
  if (ineligibleIds.length > 0) throw new Error(`Ineligible reporting account IDs: ${ineligibleIds.join(", ")}`);
  if (!["all", "incoming", "outgoing"].includes(query.direction)) throw new Error(`Unsupported reporting direction: ${query.direction}`);
  const selectedIds = new Set(requestedIds);
  const selectedTransactions = dataset.transactions.filter(transaction => selectedIds.has(transaction.accountId))
    .map(transaction => ({ transaction, date: getBookedCalendarDate(transaction.bookedAt) }));
  const rangesByAccount = new Map<string, ReportingDateRange>();
  let earliestObservedDate: string | undefined;
  let latestObservedDate: string | undefined;
  for (const { transaction, date } of selectedTransactions) {
    const range = rangesByAccount.get(transaction.accountId);
    rangesByAccount.set(transaction.accountId, {
      from: !range || date < range.from ? date : range.from,
      to: !range || date > range.to ? date : range.to,
    });
    if (!earliestObservedDate || date < earliestObservedDate) earliestObservedDate = date;
    if (!latestObservedDate || date > latestObservedDate) latestObservedDate = date;
  }
  const accountNames = new Map(dataset.accounts.map(account => [account.id, account.name]));
  const identifiers = new Map(dataset.accounts.map(account => [account.id, account.accountNumber ?? account.id]));
  const counterparties = new Map(dataset.counterparties.map(counterparty => [counterparty.id, counterparty.name]));
  const references = new Map(dataset.payments.map(payment => [payment.id, payment.reference]));
  const sessionOrder = new Map(dataset.sessionTransactionIds?.map((id, index) => [id, index]));
  const rows = selectedTransactions.filter(({ transaction, date }) => matches(transaction, date, query))
    .sort(({ transaction: left }, { transaction: right }) =>
      compareTransactionBookings(left, right, true, sessionOrder.get(left.id), sessionOrder.get(right.id)))
    .map(({ transaction, date }) => ({
    transactionId: transaction.id, transactionDate: date, bookedAt: transaction.bookedAt,
    accountId: transaction.accountId, accountName: accountNames.get(transaction.accountId) ?? transaction.accountId,
    accountIdentifier: identifiers.get(transaction.accountId) ?? transaction.accountId, currency: transaction.currency,
    description: transaction.description, counterparty: transaction.counterpartyId ? counterparties.get(transaction.counterpartyId) : undefined,
    paymentReference: transaction.paymentId ? references.get(transaction.paymentId) : undefined,
    direction: transaction.direction, amountMinor: transaction.amountMinor,
  } satisfies ReportOutputRow));
  const observedRangesByAccount = Object.fromEntries(requestedIds.flatMap(accountId => {
    const range = rangesByAccount.get(accountId);
    return range ? [[accountId, range]] : [];
  }));
  return { rows, coverage: {
    earliestObservedDate, latestObservedDate,
    accountIdsWithHistory: requestedIds.filter(id => rangesByAccount.has(id)),
    accountIdsWithoutHistory: requestedIds.filter(id => !rangesByAccount.has(id)),
    observedRangesByAccount,
    startsBeforeObservedRecords: Object.values(observedRangesByAccount).some(range => query.period.from < range.from),
    endsAfterObservedRecords: Object.values(observedRangesByAccount).some(range => query.period.to > range.to),
  }, representedCurrencies: [...new Set(rows.map(row => row.currency))].sort() };
}

export function isReportingAccountEligible(account: { status: string }) { return account.status !== "closed"; }

function matches(transaction: DeepReadonly<Transaction>, date: string, query: ReportingQuery) {
  if (date < query.period.from || date > query.period.to) return false;
  if (query.direction === "incoming" && transaction.direction !== "credit") return false;
  if (query.direction === "outgoing" && transaction.direction !== "debit") return false;
  if (query.currency && transaction.currency !== query.currency) return false;
  const magnitude = Math.abs(transaction.amountMinor);
  return !(query.minimumAmountMinor !== undefined && magnitude < query.minimumAmountMinor)
    && !(query.maximumAmountMinor !== undefined && magnitude > query.maximumAmountMinor);
}
