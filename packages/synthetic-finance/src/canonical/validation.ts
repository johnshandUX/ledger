import { convertMinorUnits } from "./fx.js";
import { deriveBookedBalance } from "./balances.js";
import type {
  CanonicalPilotDataset,
  CanonicalValidationIssue,
  CanonicalValidationResult,
  CustomerAccountPosting,
  TransferRelationship,
} from "./types.js";

export function validateCanonicalPilot(dataset: CanonicalPilotDataset): CanonicalValidationResult {
  const issues: CanonicalValidationIssue[] = [];
  const accountById = new Map(dataset.accounts.map((policy) => [policy.account.id, policy]));
  const eventById = uniqueMap(dataset.events, "FIN-ID-001", issues);
  const postingById = uniqueMap(dataset.postings, "FIN-ID-001", issues);
  const transferByEvent = new Map<string, TransferRelationship>();

  for (const posting of dataset.postings) {
    const policy = accountById.get(posting.accountId);
    if (!policy) issue(issues, "FIN-BAL-001", "P0", "Posting references an account outside the pilot.", posting.id);
    else {
      if (posting.currency !== policy.account.currency) issue(issues, "FIN-BAL-001", "P0", "Posting currency does not match its account.", posting.id);
      if (policy.account.status === "closed") issue(issues, "FIN-BAL-004", "P1", "Closed account has a posting.", posting.id);
      if (policy.intentionalEmpty) issue(issues, "FIN-BAL-004", "P1", "Intentional empty account has a posting.", posting.id);
    }
    if (!Number.isSafeInteger(posting.amountMinor) || posting.amountMinor === 0) issue(issues, "FIN-BAL-001", "P0", "Posting amount must be a non-zero safe integer.", posting.id);
    if (!eventById.has(posting.eventId)) issue(issues, "FIN-ID-001", "P0", "Posting references a missing event.", posting.id);
    if (posting.status === "booked" && posting.bookedAt > dataset.valuationInstant) issue(issues, "TMP-001", "P0", "Booked posting is later than valuation.", posting.id);
  }

  for (const event of dataset.events) {
    const eventPostings = event.postingIds.map((id) => postingById.get(id));
    if (eventPostings.some((posting) => !posting)) issue(issues, "FIN-ID-001", "P0", "Event references a missing posting.", event.id);
    if (new Set(event.postingIds).size !== event.postingIds.length) issue(issues, "FIN-ID-001", "P0", "Event books the same posting more than once.", event.id);
    if (event.lifecycle === "booked" && eventPostings.length === 0) issue(issues, "FIN-BAL-001", "P0", "Booked event has no postings.", event.id);
  }

  for (const transfer of dataset.transfers) {
    if (transferByEvent.has(transfer.eventId)) issue(issues, "TRF-001", "P0", "Transfer event is related more than once.", transfer.id);
    transferByEvent.set(transfer.eventId, transfer);
    validateTransfer(transfer, postingById, issues);
    for (const feeEventId of transfer.feeEventIds) if (!eventById.has(feeEventId)) issue(issues, "TRF-002", "P0", "Transfer references a missing fee event.", transfer.id);
  }

  for (const event of dataset.events) {
    if ((event.classification === "internal-transfer" || event.classification === "cross-currency-transfer") && !transferByEvent.has(event.id)) {
      issue(issues, event.classification === "internal-transfer" ? "TRF-001" : "TRF-002", "P0", "Transfer event has no relationship.", event.id);
    }
  }

  for (const policy of dataset.accounts) {
    const anchor = dataset.openingCheckpoints.find((checkpoint) => checkpoint.accountId === policy.account.id);
    const opening = dataset.boundaryCheckpoints.find((checkpoint) => checkpoint.accountId === policy.account.id);
    const close = dataset.valuationCheckpoints.find((checkpoint) => checkpoint.accountId === policy.account.id);
    if (!anchor) issue(issues, "FIN-BAL-002", "P0", "Account has no calibrated opening checkpoint.", policy.account.id);
    if (!opening) issue(issues, "FIN-BAL-002", "P0", "Account has no rolling-window checkpoint.", policy.account.id);
    if (!close) issue(issues, "FIN-BAL-001", "P0", "Account has no valuation checkpoint.", policy.account.id);
    if (anchor && opening && deriveBookedBalance(anchor, dataset.checkpointSourcePostings, opening.asOf) !== opening.bookedBalanceMinor) {
      issue(issues, "FIN-BAL-002", "P0", "Rolling-window checkpoint does not reconcile to prior history.", opening.id);
    }
    if (anchor && anchor.bookedBalanceMinor < 0) issue(issues, "FIN-BAL-001", "P0", `Account ${policy.account.id} has a negative calibrated opening ${anchor.bookedBalanceMinor} without a facility.`, anchor.id);
    if (opening && opening.bookedBalanceMinor < 0) issue(issues, "FIN-BAL-002", "P0", `Account ${policy.account.id} has a negative rolling opening ${opening.bookedBalanceMinor} without a facility.`, opening.id);
    if (opening && close && deriveBookedBalance(opening, dataset.postings, dataset.valuationInstant) !== close.bookedBalanceMinor) {
      issue(issues, "FIN-BAL-001", "P0", "Valuation close does not reconcile to opening and booked movements.", close.id);
    }
    if (close && close.bookedBalanceMinor < 0) issue(issues, "FIN-BAL-001", "P0", `Account ${policy.account.id} has no approved facility for a negative balance.`, close.id);
    if (anchor) {
      let running = anchor.bookedBalanceMinor;
      for (const posting of dataset.checkpointSourcePostings
        .filter((candidate) => candidate.accountId === policy.account.id && candidate.status === "booked" && candidate.bookedAt > anchor.asOf)
        .sort((left, right) => left.bookedAt.localeCompare(right.bookedAt) || left.id.localeCompare(right.id))) {
        running += posting.amountMinor;
        if (running < 0) {
          issue(issues, "FIN-BAL-001", "P0", `Account ${policy.account.id} becomes negative at ${posting.bookedAt} without a facility.`, posting.id);
          break;
        }
      }
    }
    if (policy.intentionalEmpty && dataset.postings.some((posting) => posting.accountId === policy.account.id)) {
      issue(issues, "FIN-BAL-004", "P1", "Intentional empty account contains activity.", policy.account.id);
    }
  }
  return Object.freeze({ valid: issues.length === 0, issues: Object.freeze(issues) });
}

function validateTransfer(
  transfer: TransferRelationship,
  postingById: Map<string, CustomerAccountPosting>,
  issues: CanonicalValidationIssue[],
): void {
  const source = postingById.get(transfer.sourcePostingId);
  const destination = postingById.get(transfer.destinationPostingId);
  const invariant = transfer.sourceCurrency === transfer.destinationCurrency ? "TRF-001" : "TRF-002";
  if (!source || !destination) return issue(issues, invariant, "P0", "Transfer is missing a posting leg.", transfer.id);
  if (source.eventId !== transfer.eventId || destination.eventId !== transfer.eventId) issue(issues, invariant, "P0", "Transfer legs do not share the relationship event.", transfer.id);
  if (source.amountMinor !== -transfer.sourceAmountMinor || destination.amountMinor !== transfer.destinationAmountMinor) issue(issues, invariant, "P0", "Transfer relationship amounts do not match postings.", transfer.id);
  if (source.currency !== transfer.sourceCurrency || destination.currency !== transfer.destinationCurrency) issue(issues, invariant, "P0", "Transfer currencies do not match postings.", transfer.id);
  if (transfer.sourceCurrency === transfer.destinationCurrency) {
    if (transfer.sourceAmountMinor !== transfer.destinationAmountMinor || source.amountMinor + destination.amountMinor !== 0) issue(issues, "TRF-001", "P0", "Same-currency principal is not equal and opposite.", transfer.id);
    if (transfer.rateNumerator !== undefined || transfer.rateDenominator !== undefined) issue(issues, "TRF-001", "P0", "Same-currency transfer must not carry an FX rate.", transfer.id);
  } else {
    if (!transfer.rateNumerator || !transfer.rateDenominator || transfer.quoteConvention !== "destination-per-source" || transfer.rounding !== "nearest-minor-unit-half-up") {
      issue(issues, "TRF-002", "P0", "Cross-currency transfer lacks its exact FX convention.", transfer.id);
    } else if (convertMinorUnits(transfer.sourceAmountMinor, {
      quoteConvention: "destination-per-source",
      numerator: transfer.rateNumerator,
      denominator: transfer.rateDenominator,
      precision: 6,
      rounding: "nearest-minor-unit-half-up",
    }) !== transfer.destinationAmountMinor) issue(issues, "TRF-002", "P0", "Cross-currency destination does not reconcile to the stored rate.", transfer.id);
  }
}

function uniqueMap<T extends { id: string }>(
  records: readonly T[],
  invariantId: string,
  issues: CanonicalValidationIssue[],
): Map<string, T> {
  const result = new Map<string, T>();
  for (const record of records) {
    if (result.has(record.id)) issue(issues, invariantId, "P0", "Duplicate identity.", record.id);
    result.set(record.id, record);
  }
  return result;
}

function issue(issues: CanonicalValidationIssue[], invariantId: string, severity: "P0" | "P1" | "P2", message: string, entityId?: string): void {
  issues.push(Object.freeze({ invariantId, severity, message, ...(entityId ? { entityId } : {}) }));
}
