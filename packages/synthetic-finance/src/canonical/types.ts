import type { Account, CurrencyCode, IsoDate, IsoDateTime } from "../domain/index.js";

export type CanonicalEventClassification =
  | "external-receipt" | "external-payment" | "internal-transfer"
  | "cross-currency-transfer" | "interest" | "charge" | "card-settlement"
  | "restricted-movement" | "adjustment" | "reversal";
export type CanonicalEventLifecycle = "planned" | "pending" | "booked" | "failed" | "cancelled" | "reversed";
export type CanonicalPostingClassification = "principal" | "fee" | "interest" | "adjustment" | "reversal";
export type CanonicalPostingRole = "external" | "source" | "destination" | "fee";

export type CanonicalFinancialEvent = Readonly<{
  id: string;
  organisationId: string;
  generatorVersion: string;
  seed: number;
  classification: CanonicalEventClassification;
  lifecycle: CanonicalEventLifecycle;
  activityRuleId: string;
  businessDate: IsoDate;
  occurrenceKey: string;
  postingIds: readonly string[];
  relatedCounterpartyId?: string;
  relatedPaymentId?: string;
  relatedTransferId?: string;
  relatedCardSettlementId?: string;
  reversesEventId?: string;
}>;

export type CustomerAccountPosting = Readonly<{
  id: string;
  eventId: string;
  accountId: string;
  currency: CurrencyCode;
  amountMinor: number;
  bookedAt: IsoDateTime;
  valueDate: IsoDate;
  status: "pending" | "booked" | "reversed";
  classification: CanonicalPostingClassification;
  role: CanonicalPostingRole;
  reversesPostingId?: string;
}>;

export type TransferRelationship = Readonly<{
  id: string;
  eventId: string;
  sourcePostingId: string;
  destinationPostingId: string;
  sourceAmountMinor: number;
  sourceCurrency: CurrencyCode;
  destinationAmountMinor: number;
  destinationCurrency: CurrencyCode;
  quoteConvention?: "destination-per-source";
  rateNumerator?: number;
  rateDenominator?: number;
  rounding?: "nearest-minor-unit-half-up";
  feeEventIds: readonly string[];
}>;

export type FinancialCheckpoint = Readonly<{
  id: string;
  accountId: string;
  currency: CurrencyCode;
  asOf: IsoDateTime;
  bookedBalanceMinor: number;
  generatorVersion: string;
  seed: number;
  provenance: "calibrated-opening" | "derived-periodic" | "rolling-window";
  derivedFromCheckpointId?: string;
}>;

export type PilotAccountPolicy = Readonly<{
  account: Account;
  calibrationBalanceMinor: number;
  purpose: string;
  intentionalEmpty: boolean;
}>;

export type CanonicalPilotDataset = Readonly<{
  generatorVersion: string;
  seed: number;
  organisationId: string;
  valuationInstant: IsoDateTime;
  valuationBusinessDate: IsoDate;
  historyStart: IsoDate;
  generationAnchor: IsoDate;
  accounts: readonly PilotAccountPolicy[];
  openingCheckpoints: readonly FinancialCheckpoint[];
  boundaryCheckpoints: readonly FinancialCheckpoint[];
  valuationCheckpoints: readonly FinancialCheckpoint[];
  checkpointSourcePostings: readonly CustomerAccountPosting[];
  events: readonly CanonicalFinancialEvent[];
  postings: readonly CustomerAccountPosting[];
  transfers: readonly TransferRelationship[];
}>;

export type CanonicalValidationIssue = Readonly<{
  invariantId: string;
  severity: "P0" | "P1" | "P2";
  message: string;
  entityId?: string;
}>;

export type CanonicalValidationResult = Readonly<{
  valid: boolean;
  issues: readonly CanonicalValidationIssue[];
}>;
