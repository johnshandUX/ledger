import { validateFinanceDataset } from "../validation/index.js";
import type { CaldermereBoundedSnapshot } from "./bounded-types.js";

export type BoundedSnapshotValidation = Readonly<{
  valid: boolean;
  issues: readonly string[];
}>;

export function validateCaldermereBoundedSnapshot(snapshot: CaldermereBoundedSnapshot): BoundedSnapshotValidation {
  const issues: string[] = [];
  const finance = validateFinanceDataset(snapshot.finance);
  if (!finance.valid) issues.push(...finance.errors.map(({ path, message }) => `${path}: ${message}`));
  const accounts = new Set(snapshot.finance.accounts.map(({ id }) => id));
  const postings = new Map(snapshot.postings.map((posting) => [posting.id, posting]));
  const events = new Map(snapshot.events.map((event) => [event.id, event]));
  if (postings.size !== snapshot.postings.length) issues.push("Duplicate canonical posting identity.");
  if (events.size !== snapshot.events.length) issues.push("Duplicate canonical event identity.");
  for (const posting of snapshot.postings) {
    if (!accounts.has(posting.accountId)) issues.push(`Posting ${posting.id} references missing account ${posting.accountId}.`);
    if (!Number.isSafeInteger(posting.amountMinor) || posting.amountMinor === 0) issues.push(`Posting ${posting.id} has an invalid amount.`);
    if (posting.bookedAt > snapshot.referenceInstant) issues.push(`Posting ${posting.id} is booked after the valuation instant.`);
  }
  for (const position of snapshot.positions) {
    const movement = snapshot.postings.filter(({ accountId }) => accountId === position.accountId).reduce((sum, posting) => sum + posting.amountMinor, 0);
    if (position.openingBookedBalanceMinor + movement !== position.closingBookedBalanceMinor) issues.push(`Account ${position.accountId} does not reconcile.`);
    if (position.minimumIntermediateBalanceMinor < 0) issues.push(`Account ${position.accountId} has a negative intermediate balance.`);
  }
  for (const transfer of snapshot.transfers) {
    const source = postings.get(transfer.sourcePostingId), destination = postings.get(transfer.destinationPostingId);
    if (!source || !destination) { issues.push(`Transfer ${transfer.id} is missing a leg.`); continue; }
    if (source.eventId !== transfer.eventId || destination.eventId !== transfer.eventId) issues.push(`Transfer ${transfer.id} legs do not share its event.`);
    if (source.amountMinor !== -transfer.sourceAmountMinor || destination.amountMinor !== transfer.destinationAmountMinor) issues.push(`Transfer ${transfer.id} principal does not match its postings.`);
    if (transfer.rateNumerator && transfer.rateDenominator) {
      const expected = Number((BigInt(transfer.sourceAmountMinor) * BigInt(transfer.rateNumerator) + BigInt(transfer.rateDenominator / 2)) / BigInt(transfer.rateDenominator));
      if (expected !== transfer.destinationAmountMinor) issues.push(`Transfer ${transfer.id} FX conversion is incorrect.`);
    } else if (transfer.sourceCurrency !== transfer.destinationCurrency || transfer.sourceAmountMinor !== transfer.destinationAmountMinor) issues.push(`Transfer ${transfer.id} same-currency principal is inconsistent.`);
  }
  const checkElapsed = (id: string, ...timestamps: (string | undefined)[]) => {
    if (timestamps.some((instant) => instant && Date.parse(instant) > Date.parse(snapshot.referenceInstant))) {
      issues.push(`Lifecycle timestamp for ${id} is later than the valuation instant.`);
    }
  };
  const beneficiaries = new Map(snapshot.finance.beneficiaries.map((item) => [item.id, item]));
  const counterparties = new Set(snapshot.finance.counterparties.map(({ id }) => id));
  const transactions = new Map(snapshot.finance.transactions.map((item) => [item.id, item]));
  const paymentEvents = new Map(snapshot.events.filter(({ relatedPaymentId }) => relatedPaymentId).map((event) => [event.relatedPaymentId!, event]));
  for (const payment of snapshot.finance.payments) {
    const event = paymentEvents.get(payment.id);
    checkElapsed(payment.id, payment.createdAt, payment.completedAt, payment.failedAt, payment.cancelledAt);
    if (payment.status === "completed") {
      const posting = event?.postingIds.map((id) => postings.get(id)).find((candidate) => candidate?.accountId === payment.sourceAccountId && candidate.amountMinor < 0);
      const transaction = posting && transactions.get(posting.id);
      if (!posting || event?.classification !== "external-payment" || event.postingIds.length !== 1 || posting.eventId !== event.id ||
          posting.currency !== payment.currency || posting.amountMinor !== -payment.amountMinor || posting.status !== "booked" ||
          transaction?.paymentId !== payment.id || transaction.accountId !== posting.accountId || transaction.currency !== posting.currency ||
          transaction.direction !== "debit" || transaction.amountMinor !== payment.amountMinor || transaction.bookedAt !== posting.bookedAt ||
          payment.completedAt !== posting.bookedAt || payment.createdAt > posting.bookedAt) {
        issues.push(`Completed payment ${payment.id} does not reconcile to a booked debit.`);
      }
      const recipient = event?.relatedCounterpartyId;
      if (!recipient || !counterparties.has(recipient) || beneficiaries.get(payment.beneficiaryId)?.counterpartyId !== recipient || transaction?.counterpartyId !== recipient) {
        issues.push(`Completed payment ${payment.id} has a missing or inconsistent recipient relationship.`);
      }
    } else if (event) issues.push(`Non-completed payment ${payment.id} has a booked principal event.`);
    if (payment.status === "awaiting-approval" && !snapshot.finance.paymentApprovals.some((approval) => approval.paymentId === payment.id && approval.status === "pending")) issues.push(`Awaiting-approval payment ${payment.id} has no pending approval action.`);
  }
  for (const approval of snapshot.finance.paymentApprovals) checkElapsed(approval.id, approval.createdAt, approval.actedAt);
  for (const activity of snapshot.administrativeActivity) checkElapsed(activity.id, activity.occurredAt);
  for (const transaction of snapshot.finance.transactions) checkElapsed(transaction.id, transaction.bookedAt);
  for (const transaction of snapshot.finance.cardTransactions) {
    checkElapsed(transaction.id, transaction.transactedAt, transaction.settledAt);
    if ((transaction.status === "settled") !== Boolean(transaction.settledAt) ||
        (transaction.settledAt && transaction.settledAt < transaction.transactedAt)) {
      issues.push(`Card transaction ${transaction.id} has inconsistent settlement status or timing.`);
    }
  }
  for (const expense of snapshot.finance.expenseRecords) {
    checkElapsed(expense.id, expense.receiptAttachedAt, expense.reviewedAt, expense.reconciledAt);
    if ((expense.receiptStatus === "attached") !== Boolean(expense.receiptAttachedAt) ||
        (expense.reviewStatus === "reviewed") !== Boolean(expense.reviewedAt) ||
        (expense.reconciliationStatus === "reconciled") !== Boolean(expense.reconciledAt) ||
        (expense.reconciledAt && (!expense.reviewedAt || expense.reconciledAt < expense.reviewedAt))) {
      issues.push(`Expense ${expense.id} has inconsistent lifecycle status or timing.`);
    }
  }
  const includedCards = snapshot.cardSettlements.flatMap(({ includedCardTransactionIds }) => includedCardTransactionIds);
  if (new Set(includedCards).size !== includedCards.length) issues.push("A card transaction is included in more than one settlement.");
  const cardById = new Map(snapshot.finance.cardTransactions.map((transaction) => [transaction.id, transaction]));
  for (const settlement of snapshot.cardSettlements) {
    const included = settlement.includedCardTransactionIds.map((id) => cardById.get(id));
    if (included.some((transaction) => !transaction)) { issues.push(`Card settlement ${settlement.id} references a missing card transaction.`); continue; }
    if (included.some((transaction) => transaction!.status !== "settled" || transaction!.currency !== settlement.currency || transaction!.transactedAt.slice(0, 10) < settlement.periodFrom || transaction!.transactedAt.slice(0, 10) > settlement.periodTo)) issues.push(`Card settlement ${settlement.id} contains an ineligible card transaction.`);
    const net = included.reduce((sum, transaction) => sum + (transaction!.type === "refund" ? -transaction!.amountMinor : transaction!.amountMinor), 0);
    if (net !== settlement.netAmountMinor) issues.push(`Card settlement ${settlement.id} net amount does not match included card activity.`);
    const event = events.get(settlement.settlementEventId);
    const posting = event?.postingIds.map((id) => postings.get(id)).find((candidate) => candidate?.accountId === settlement.fundingAccountId);
    if (posting && included.some((transaction) => transaction!.settledAt! > posting.bookedAt)) {
      issues.push(`Card settlement ${settlement.id} books before an included card transaction settled.`);
    }
    if (!posting || posting.currency !== settlement.currency || posting.amountMinor !== -settlement.netAmountMinor) issues.push(`Card settlement ${settlement.id} does not reconcile to its funding-account posting.`);
  }
  return { valid: issues.length === 0, issues };
}
