import type { BalanceSnapshot, IsoDateTime } from "../domain/index.js";
import type { CustomerAccountPosting, FinancialCheckpoint, PilotAccountPolicy } from "./types.js";
import { canonicalPostingIdentity } from "./identity.js";

export function deriveBookedBalance(
  opening: FinancialCheckpoint,
  postings: readonly CustomerAccountPosting[],
  through: IsoDateTime,
): number {
  let balance = opening.bookedBalanceMinor;
  for (const posting of postings) {
    if (posting.accountId !== opening.accountId || posting.currency !== opening.currency) continue;
    if (posting.status === "booked" && posting.bookedAt > opening.asOf && posting.bookedAt <= through) {
      balance = safeAdd(balance, posting.amountMinor);
    }
  }
  return balance;
}

export function deriveCheckpoint(
  opening: FinancialCheckpoint,
  postings: readonly CustomerAccountPosting[],
  asOf: IsoDateTime,
  provenance: FinancialCheckpoint["provenance"] = "derived-periodic",
): FinancialCheckpoint {
  if (asOf < opening.asOf) throw new RangeError("Checkpoint cannot precede its opening.");
  return Object.freeze({
    id: `checkpoint-${canonicalPostingIdentity(opening.id, asOf).slice(8)}`,
    accountId: opening.accountId,
    currency: opening.currency,
    asOf,
    bookedBalanceMinor: deriveBookedBalance(opening, postings, asOf),
    generatorVersion: opening.generatorVersion,
    seed: opening.seed,
    provenance,
    derivedFromCheckpointId: opening.id,
  });
}

export function calibrateOpeningCheckpoint(
  policy: PilotAccountPolicy,
  generatorVersion: string,
  seed: number,
  generationAnchorInstant: IsoDateTime,
  calibrationInstant: IsoDateTime,
  postings: readonly CustomerAccountPosting[],
): FinancialCheckpoint {
  const movement = postings
    .filter((posting) => posting.accountId === policy.account.id && posting.status === "booked"
      && posting.bookedAt > generationAnchorInstant && posting.bookedAt <= calibrationInstant)
    .reduce((total, posting) => safeAdd(total, posting.amountMinor), 0);
  return Object.freeze({
    id: `checkpoint-calibration-opening-${policy.account.id}-${generatorVersion}-${seed}`,
    accountId: policy.account.id,
    currency: policy.account.currency,
    asOf: generationAnchorInstant,
    bookedBalanceMinor: safeAdd(policy.calibrationBalanceMinor, -movement),
    generatorVersion,
    seed,
    provenance: "calibrated-opening",
  });
}

export function projectBalanceSnapshot(
  policy: PilotAccountPolicy,
  opening: FinancialCheckpoint,
  postings: readonly CustomerAccountPosting[],
  asOf: IsoDateTime,
): BalanceSnapshot {
  const ledgerBalanceMinor = deriveBookedBalance(opening, postings, asOf);
  return {
    id: `canonical-balance-${policy.account.id}-${asOf}`,
    accountId: policy.account.id,
    asOf,
    ledgerBalanceMinor,
    availableBalanceMinor: ledgerBalanceMinor,
    currency: policy.account.currency,
  };
}

function safeAdd(left: number, right: number): number {
  const result = left + right;
  if (!Number.isSafeInteger(result)) throw new RangeError("Balance arithmetic exceeded safe integer range.");
  return result;
}
