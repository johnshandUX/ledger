import {
  DEMO_BUSINESS_TIMEZONE,
  getTransactions,
  type Counterparty,
  type Payment,
  type Transaction,
} from "@johnshandux/ledger-synthetic-finance";

import { BANK_BUSINESS_ID, bankFinanceEnvironment } from "./environment";

export type BankTransaction = Transaction & {
  counterpartyName?: string;
  reference?: string;
  sessionOrder?: number;
};

const bookedDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DEMO_BUSINESS_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getBookedCalendarDate(bookedAt: string): string {
  const parts = bookedDateFormatter.formatToParts(new Date(bookedAt));
  const part = (type: "year" | "month" | "day") => parts.find(value => value.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function compareTransactionBookings(
  left: Pick<Transaction, "bookedAt" | "id">,
  right: Pick<Transaction, "bookedAt" | "id">,
  newestFirst: boolean,
  leftOrder?: number,
  rightOrder?: number,
): number {
  const hasSessionBooking = leftOrder !== undefined || rightOrder !== undefined;
  const byTime = hasSessionBooking
    ? Date.parse(left.bookedAt) - Date.parse(right.bookedAt)
    : left.bookedAt.localeCompare(right.bookedAt);
  const bySession = (leftOrder ?? -1) - (rightOrder ?? -1);
  return (newestFirst ? -1 : 1) * (byTime || bySession) || left.id.localeCompare(right.id);
}

export function getBankTransactionsForAccount(
  accountId: string,
): BankTransaction[] {
  return projectAccountTransactions(accountId, getTransactions(bankFinanceEnvironment, {
    businessId: BANK_BUSINESS_ID,
    accountId,
  }), bankFinanceEnvironment.counterparties, bankFinanceEnvironment.payments);
}

export function projectAccountTransactions(
  accountId: string,
  transactions: readonly Transaction[],
  counterparties: readonly Pick<Counterparty, "id" | "name">[],
  payments: readonly Pick<Payment, "id" | "reference">[],
  sessionTransactionIds: readonly string[] = [],
): BankTransaction[] {
  const counterpartyNames = new Map(
    counterparties.map(({ id, name }) => [id, name]),
  );
  const paymentReferences = new Map(
    payments.map(({ id, reference }) => [id, reference]),
  );
  const sessionOrder = new Map(sessionTransactionIds.map((id, index) => [id, index]));

  return transactions
    .filter(transaction => transaction.accountId === accountId)
    .map((transaction) => ({
      ...transaction,
      counterpartyName: transaction.counterpartyId
        ? counterpartyNames.get(transaction.counterpartyId)
        : undefined,
      reference: transaction.paymentId
        ? paymentReferences.get(transaction.paymentId)
        : undefined,
      sessionOrder: sessionOrder.get(transaction.id),
    }));
}
