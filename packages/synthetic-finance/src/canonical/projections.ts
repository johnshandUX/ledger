import type { Transaction } from "../domain/index.js";
import type { CanonicalFinancialEvent, CustomerAccountPosting } from "./types.js";

export function projectCanonicalTransactions(
  events: readonly CanonicalFinancialEvent[],
  postings: readonly CustomerAccountPosting[],
): readonly Transaction[] {
  const eventById = new Map(events.map((event) => [event.id, event]));
  return postings.filter((posting) => posting.status === "booked").map((posting) => {
    const event = eventById.get(posting.eventId);
    if (!event) throw new RangeError(`Posting ${posting.id} references a missing event.`);
    return {
      id: posting.id,
      accountId: posting.accountId,
      bookedAt: posting.bookedAt,
      valueDate: posting.valueDate,
      amountMinor: Math.abs(posting.amountMinor),
      currency: posting.currency,
      direction: posting.amountMinor >= 0 ? "credit" : "debit",
      description: descriptionFor(event),
      ...(event.relatedCounterpartyId ? { counterpartyId: event.relatedCounterpartyId } : {}),
    };
  });
}

function descriptionFor(event: CanonicalFinancialEvent): string {
  switch (event.classification) {
    case "external-receipt": return "Customer receipt";
    case "external-payment": return "Commercial payment";
    case "internal-transfer": return "Internal account transfer";
    case "cross-currency-transfer": return "Internal foreign exchange transfer";
    case "interest": return "Interest credit";
    case "charge": return "Account charge";
    case "card-settlement": return "Commercial card settlement";
    case "restricted-movement": return "Restricted account movement";
    case "adjustment": return "Financial adjustment";
    case "reversal": return "Financial reversal";
  }
}
