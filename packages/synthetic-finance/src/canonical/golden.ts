import { canonicalEventIdentity, canonicalPostingIdentity, canonicalRelationshipIdentity } from "./identity.js";
import type { CanonicalFinancialEvent, CustomerAccountPosting, TransferRelationship } from "./types.js";

const identity = (rule: string, scope: string, occurrenceKey: string) => canonicalEventIdentity({
  generatorVersion: "v1-contract", seed: 1042, organisationId: "business-caldermere",
  scopeId: scope, activityRuleId: rule, businessDate: "2026-10-06", occurrenceKey,
});

function bookedEvent(id: string, classification: CanonicalFinancialEvent["classification"], rule: string, postingIds: readonly string[], transferId?: string): CanonicalFinancialEvent {
  return Object.freeze({ id, organisationId: "business-caldermere", generatorVersion: "v1-contract", seed: 1042, classification, lifecycle: "booked", activityRuleId: rule, businessDate: "2026-10-06", occurrenceKey: "golden", postingIds: Object.freeze([...postingIds]), ...(transferId ? { relatedTransferId: transferId } : {}) });
}

const operatingReceiptId = identity("golden-operating-receipt", "account-main-operating", "golden");
const operatingPaymentId = identity("golden-operating-payment", "account-main-operating", "golden");
const operatingReceiptPosting = canonicalPostingIdentity(operatingReceiptId, "external");
const operatingPaymentPosting = canonicalPostingIdentity(operatingPaymentId, "external");

const sameCurrencyEventId = identity("golden-transfer-gbp", "main->working-capital", "golden");
const sameCurrencyTransferId = canonicalRelationshipIdentity(sameCurrencyEventId);
const sameSourceId = canonicalPostingIdentity(sameCurrencyEventId, "source-principal");
const sameDestinationId = canonicalPostingIdentity(sameCurrencyEventId, "destination-principal");

const fxEventId = identity("golden-transfer-fx", "main->usd", "golden");
const fxTransferId = canonicalRelationshipIdentity(fxEventId);
const fxSourceId = canonicalPostingIdentity(fxEventId, "source-principal");
const fxDestinationId = canonicalPostingIdentity(fxEventId, "destination-principal");

export const canonicalGoldenFixtures = Object.freeze({
  operating: Object.freeze({
    openingBalanceMinor: 1_000_000,
    events: Object.freeze([
      bookedEvent(operatingReceiptId, "external-receipt", "golden-operating-receipt", [operatingReceiptPosting]),
      bookedEvent(operatingPaymentId, "external-payment", "golden-operating-payment", [operatingPaymentPosting]),
    ]),
    postings: Object.freeze([
      posting(operatingReceiptPosting, operatingReceiptId, "account-main-operating", "GBP", 250_000, "external"),
      posting(operatingPaymentPosting, operatingPaymentId, "account-main-operating", "GBP", -100_000, "external"),
    ]),
    expectedClosingBalanceMinor: 1_150_000,
  }),
  sameCurrencyTransfer: transferFixture(sameCurrencyEventId, sameCurrencyTransferId, sameSourceId, sameDestinationId, "GBP", "GBP", 500_000, 500_000),
  crossCurrencyTransfer: transferFixture(fxEventId, fxTransferId, fxSourceId, fxDestinationId, "GBP", "USD", 100_000, 127_500, 1_275_000, 1_000_000),
  emptyReserve: Object.freeze({ accountId: "account-equipment-replacement", openingBalanceMinor: 76_302_917, postings: Object.freeze([]), expectedClosingBalanceMinor: 76_302_917 }),
});

function posting(id: string, eventId: string, accountId: string, currency: "GBP" | "USD", amountMinor: number, role: CustomerAccountPosting["role"]): CustomerAccountPosting {
  return Object.freeze({ id, eventId, accountId, currency, amountMinor, bookedAt: "2026-10-06T09:00:00.000Z", valueDate: "2026-10-06", status: "booked", classification: "principal", role });
}

function transferFixture(eventId: string, id: string, sourcePostingId: string, destinationPostingId: string, sourceCurrency: "GBP", destinationCurrency: "GBP" | "USD", sourceAmountMinor: number, destinationAmountMinor: number, rateNumerator?: number, rateDenominator?: number) {
  const relationship: TransferRelationship = Object.freeze({ id, eventId, sourcePostingId, destinationPostingId, sourceAmountMinor, sourceCurrency, destinationAmountMinor, destinationCurrency, ...(rateNumerator && rateDenominator ? { quoteConvention: "destination-per-source" as const, rateNumerator, rateDenominator, rounding: "nearest-minor-unit-half-up" as const } : {}), feeEventIds: Object.freeze([]) });
  return Object.freeze({
    event: bookedEvent(eventId, sourceCurrency === destinationCurrency ? "internal-transfer" : "cross-currency-transfer", "golden-transfer", [sourcePostingId, destinationPostingId], id),
    postings: Object.freeze([
      posting(sourcePostingId, eventId, "account-main-operating", sourceCurrency, -sourceAmountMinor, "source"),
      posting(destinationPostingId, eventId, destinationCurrency === "GBP" ? "account-working-capital-reserve" : "account-usd-operating", destinationCurrency, destinationAmountMinor, "destination"),
    ]),
    relationship,
  });
}
