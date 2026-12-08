import { deriveBookedBalance } from "./balances.js";
import { projectCanonicalTransactions } from "./projections.js";
import type { CanonicalPilotDataset } from "./types.js";

export type PilotAccountEvidence = Readonly<{
  accountId: string;
  accountName: string;
  purpose: string;
  currency: string;
  openingBalanceMinor: number;
  eventCount: number;
  postingCount: number;
  projectedTransactionCount: number;
  externalInflowsMinor: number;
  externalOutflowsMinor: number;
  internalTransferInflowsMinor: number;
  internalTransferOutflowsMinor: number;
  closingBalanceMinor: number;
  reconciliationDifferenceMinor: number;
  earliestTransactionDate?: string;
  latestTransactionDate?: string;
}>;

export function createPilotEvidence(dataset: CanonicalPilotDataset): readonly PilotAccountEvidence[] {
  const eventById = new Map(dataset.events.map((event) => [event.id, event]));
  const projected = projectCanonicalTransactions(dataset.events, dataset.postings);
  return Object.freeze(dataset.accounts.map((policy) => {
    const opening = dataset.boundaryCheckpoints.find(({ accountId }) => accountId === policy.account.id)!;
    const close = dataset.valuationCheckpoints.find(({ accountId }) => accountId === policy.account.id)!;
    const postings = dataset.postings.filter(({ accountId }) => accountId === policy.account.id);
    const external = postings.filter((posting) => {
      const classification = eventById.get(posting.eventId)?.classification;
      return classification !== "internal-transfer" && classification !== "cross-currency-transfer";
    });
    const internal = postings.filter((posting) => {
      const classification = eventById.get(posting.eventId)?.classification;
      return classification === "internal-transfer" || classification === "cross-currency-transfer";
    });
    const dates = postings.map(({ valueDate }) => valueDate).sort();
    const derivedClose = deriveBookedBalance(opening, postings, dataset.valuationInstant);
    return Object.freeze({
      accountId: policy.account.id,
      accountName: policy.account.name,
      purpose: policy.purpose,
      currency: policy.account.currency,
      openingBalanceMinor: opening.bookedBalanceMinor,
      eventCount: new Set(postings.map(({ eventId }) => eventId)).size,
      postingCount: postings.length,
      projectedTransactionCount: projected.filter(({ accountId }) => accountId === policy.account.id).length,
      externalInflowsMinor: sum(external.filter(({ amountMinor }) => amountMinor > 0).map(({ amountMinor }) => amountMinor)),
      externalOutflowsMinor: -sum(external.filter(({ amountMinor }) => amountMinor < 0).map(({ amountMinor }) => amountMinor)),
      internalTransferInflowsMinor: sum(internal.filter(({ amountMinor }) => amountMinor > 0).map(({ amountMinor }) => amountMinor)),
      internalTransferOutflowsMinor: -sum(internal.filter(({ amountMinor }) => amountMinor < 0).map(({ amountMinor }) => amountMinor)),
      closingBalanceMinor: close.bookedBalanceMinor,
      reconciliationDifferenceMinor: close.bookedBalanceMinor - derivedClose,
      ...(dates[0] ? { earliestTransactionDate: dates[0] } : {}),
      ...(dates.at(-1) ? { latestTransactionDate: dates.at(-1) } : {}),
    });
  }));
}

function sum(values: readonly number[]): number { return values.reduce((total, value) => total + value, 0); }
