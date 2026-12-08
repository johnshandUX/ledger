import { describe, expect, it } from "vitest";
import { createDemoTemporalContext } from "../temporal/index.js";
import { CALDERMERE_DEFAULT_SEED } from "../datasets/caldermere/create-dataset.js";
import {
  addIsoDays, adjustToNextWorkingDay, canonicalEventIdentity, canonicalPostingIdentity,
  canonicalGoldenFixtures,
  convertMinorUnits, createCaldermereCanonicalPilot, deriveBookedBalance,
  isEnglandWalesWorkingDay, lastEnglandWalesWorkingDay, londonBusinessInstant,
  projectCanonicalTransactions, validateCanonicalPilot,
} from "./index.js";
import type { CanonicalPilotDataset, TransferRelationship } from "./types.js";

function context(instant: string, version = "caldermere-canonical-pilot-v1") {
  const date = instant.slice(0, 10);
  return createDemoTemporalContext({
    referenceInstant: instant,
    seed: CALDERMERE_DEFAULT_SEED,
    generatorVersion: version,
    financialValuation: { mode: "context-reference" },
    generationConfig: { historyStart: date, historyEnd: date, forecastEnd: date, calendarVersion: "england-wales-2019-2037-v1", activityPolicyVersion: version },
  });
}

function pilot(instant = "2026-10-07T09:00:00Z") {
  return createCaldermereCanonicalPilot({ temporalContext: context(instant) });
}

describe("canonical financial contracts", () => {
  it("implements the readable operating and empty-account golden fixtures", () => {
    const operating = canonicalGoldenFixtures.operating;
    expect(operating.openingBalanceMinor + operating.postings.reduce((total, posting) => total + posting.amountMinor, 0)).toBe(operating.expectedClosingBalanceMinor);
    expect(canonicalGoldenFixtures.emptyReserve.openingBalanceMinor).toBe(canonicalGoldenFixtures.emptyReserve.expectedClosingBalanceMinor);
  });
  it("uses stable rule-local identities and parent-derived posting identities", () => {
    const input = { generatorVersion: "v1", seed: 1042, organisationId: "org", scopeId: "account", activityRuleId: "receipt", businessDate: "2026-10-07", occurrenceKey: "slot-1" };
    const first = canonicalEventIdentity(input);
    expect(canonicalEventIdentity(input)).toBe(first);
    expect(canonicalEventIdentity({ ...input, activityRuleId: "unrelated" })).not.toBe(first);
    expect(canonicalPostingIdentity(first, "source")).not.toBe(canonicalPostingIdentity(first, "destination"));
  });

  it("calibrates every pilot account exactly without changing the production fixtures", () => {
    const dataset = pilot();
    for (const policy of dataset.accounts) {
      const opening = dataset.openingCheckpoints.find((candidate) => candidate.accountId === policy.account.id)!;
      const allVisibleAfterAnchor = dataset.postings;
      const boundary = dataset.boundaryCheckpoints.find((candidate) => candidate.accountId === policy.account.id)!;
      expect(deriveBookedBalance(boundary, allVisibleAfterAnchor, dataset.valuationInstant)).toBe(policy.calibrationBalanceMinor);
      expect(Number.isSafeInteger(opening.bookedBalanceMinor)).toBe(true);
    }
  });

  it("keeps the intentional Equipment Replacement reserve empty and unchanged", () => {
    const dataset = pilot();
    const policy = dataset.accounts.find(({ account }) => account.id === "account-equipment-replacement")!;
    const boundary = dataset.boundaryCheckpoints.find(({ accountId }) => accountId === policy.account.id)!;
    expect(dataset.postings.filter(({ accountId }) => accountId === policy.account.id)).toHaveLength(0);
    expect(boundary.bookedBalanceMinor).toBe(76_302_917);
  });

  it("projects canonical postings without creating another financial source", () => {
    const dataset = pilot();
    const projected = projectCanonicalTransactions(dataset.events, dataset.postings);
    expect(projected).toHaveLength(dataset.postings.length);
    expect(projected[0]?.id).toBe(dataset.postings[0]?.id);
    expect(projected.every(({ amountMinor }) => amountMinor > 0)).toBe(true);
  });
});

describe("transfer and FX invariants", () => {
  it("pairs same-currency principal exactly and nets to zero", () => {
    const dataset = pilot();
    const relationship = dataset.transfers.find(({ sourceCurrency, destinationCurrency }) => sourceCurrency === destinationCurrency)!;
    const legs = dataset.postings.filter(({ eventId }) => eventId === relationship.eventId);
    expect(legs).toHaveLength(2);
    expect(legs.reduce((total, posting) => total + posting.amountMinor, 0)).toBe(0);
  });

  it("uses exact rational destination-per-source FX and half-up minor-unit rounding", () => {
    expect(convertMinorUnits(100_000, { quoteConvention: "destination-per-source", numerator: 1_275_000, denominator: 1_000_000, precision: 6, rounding: "nearest-minor-unit-half-up" })).toBe(127_500);
    expect(convertMinorUnits(1, { quoteConvention: "destination-per-source", numerator: 1_500_000, denominator: 1_000_000, precision: 6, rounding: "nearest-minor-unit-half-up" })).toBe(2);
    const dataset = pilot();
    const relationship = dataset.transfers.find(({ sourceCurrency, destinationCurrency }) => sourceCurrency !== destinationCurrency)!;
    expect(convertMinorUnits(relationship.sourceAmountMinor, { quoteConvention: "destination-per-source", numerator: relationship.rateNumerator!, denominator: relationship.rateDenominator!, precision: 6, rounding: "nearest-minor-unit-half-up" })).toBe(relationship.destinationAmountMinor);
    expect(relationship.feeEventIds).toHaveLength(1);
    const fee = dataset.events.find(({ id }) => id === relationship.feeEventIds[0]);
    expect(fee?.classification).toBe("charge");
  });

  it.each([
    ["missing leg", (relationship: TransferRelationship) => ({ ...relationship, destinationPostingId: "missing" }), "TRF-002"],
    ["mismatched principal", (relationship: TransferRelationship) => ({ ...relationship, destinationAmountMinor: relationship.destinationAmountMinor + 1 }), "TRF-002"],
  ])("rejects malformed transfer: %s", (_name, mutate, invariant) => {
    const dataset = pilot();
    const index = dataset.transfers.findIndex(({ sourceCurrency, destinationCurrency }) => sourceCurrency !== destinationCurrency);
    const transfers = [...dataset.transfers];
    transfers[index] = mutate(transfers[index]!);
    const result = validateCanonicalPilot({ ...dataset, transfers });
    expect(result.issues.some((issue) => issue.invariantId === invariant)).toBe(true);
  });

  it("rejects duplicate transfer booking", () => {
    const dataset = pilot();
    const result = validateCanonicalPilot({ ...dataset, transfers: [...dataset.transfers, dataset.transfers[0]!] });
    expect(result.issues.some(({ invariantId }) => invariantId === "TRF-001")).toBe(true);
  });
});

describe("calendar and temporal eligibility", () => {
  it("handles weekends, holidays, substitutes, month-end and leap day", () => {
    expect(isEnglandWalesWorkingDay("2026-12-25")).toBe(false);
    expect(isEnglandWalesWorkingDay("2022-09-19")).toBe(false);
    expect(adjustToNextWorkingDay("2026-12-26")).toBe("2026-12-29");
    expect(lastEnglandWalesWorkingDay(2028, 2)).toBe("2028-02-29");
    expect(isEnglandWalesWorkingDay("2038-01-04")).toBe(true);
    expect(isEnglandWalesWorkingDay("2038-01-01")).toBe(false);
  });

  it("converts London business hours across both DST transitions", () => {
    expect(londonBusinessInstant("2027-03-26", 10)).toBe("2027-03-26T10:00:00.000Z");
    expect(londonBusinessInstant("2027-03-29", 10)).toBe("2027-03-29T09:00:00.000Z");
    expect(londonBusinessInstant("2027-10-29", 10)).toBe("2027-10-29T09:00:00.000Z");
    expect(londonBusinessInstant("2027-11-01", 10)).toBe("2027-11-01T10:00:00.000Z");
  });

  it("never includes a booked posting after the partial-day valuation", () => {
    const dataset = pilot("2026-10-07T09:00:00Z");
    expect(dataset.postings.every(({ bookedAt }) => bookedAt <= dataset.valuationInstant)).toBe(true);
    const malformed = structuredClone(dataset) as CanonicalPilotDataset;
    (malformed.postings as unknown as Array<CanonicalPilotDataset["postings"][number]>).push({ ...dataset.postings[0]!, id: "future", bookedAt: "2026-10-07T09:00:00.001Z" });
    expect(validateCanonicalPilot(malformed).issues.some(({ invariantId }) => invariantId === "TMP-001")).toBe(true);
  });

  it("rejects a checkpoint that manufactures one minor unit", () => {
    const dataset = pilot();
    const boundaryCheckpoints = [...dataset.boundaryCheckpoints];
    boundaryCheckpoints[0] = { ...boundaryCheckpoints[0]!, bookedBalanceMinor: boundaryCheckpoints[0]!.bookedBalanceMinor + 1 };
    const result = validateCanonicalPilot({ ...dataset, boundaryCheckpoints });
    expect(result.issues.some(({ invariantId }) => invariantId === "FIN-BAL-002")).toBe(true);
  });
});

describe("determinism, overlap and continuity", () => {
  it("repeats exactly and ignores account iteration order", () => {
    const temporalContext = context("2027-05-17T16:00:00Z");
    const first = createCaldermereCanonicalPilot({ temporalContext });
    const repeated = createCaldermereCanonicalPilot({ temporalContext });
    const reversed = createCaldermereCanonicalPilot({ temporalContext, accountOrder: [...first.accounts.map(({ account }) => account.id)].reverse() });
    expect(repeated).toEqual(first);
    expect(reversed.events).toEqual(first.events);
    expect(reversed.postings).toEqual(first.postings);
  });

  it("does not perturb other rules when one unrelated rule is disabled", () => {
    const temporalContext = context("2027-05-17T16:00:00Z");
    const complete = createCaldermereCanonicalPilot({ temporalContext });
    const reduced = createCaldermereCanonicalPilot({ temporalContext, disabledRuleIds: ["reserve-interest"] });
    const unaffected = complete.events.filter(({ activityRuleId }) => activityRuleId !== "reserve-interest");
    expect(reduced.events).toEqual(unaffected);
  });

  it("preserves immutable overlap across adjacent valuations and rolling expiry", () => {
    const first = pilot("2027-05-17T16:00:00Z");
    const next = pilot("2027-05-18T16:00:00Z");
    const nextById = new Map(next.events.map((event) => [event.id, event]));
    const overlap = first.events.filter(({ businessDate }) => businessDate >= next.historyStart && nextById.has(first.events.find((candidate) => candidate.businessDate === businessDate)?.id ?? ""));
    expect(overlap.length).toBeGreaterThan(500);
    for (const event of first.events) if (event.businessDate >= next.historyStart && nextById.has(event.id)) expect(nextById.get(event.id)).toEqual(event);
    for (const policy of next.accounts) {
      const boundary = next.boundaryCheckpoints.find(({ accountId }) => accountId === policy.account.id)!;
      expect(deriveBookedBalance(boundary, next.postings, next.valuationInstant), policy.account.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("changes the identity universe when generator version changes", () => {
    const base = { generatorVersion: "v1", seed: 1042, organisationId: "org", scopeId: "account", activityRuleId: "receipt", businessDate: "2027-01-01", occurrenceKey: "slot" };
    expect(canonicalEventIdentity(base)).not.toBe(canonicalEventIdentity({ ...base, generatorVersion: "v2" }));
  });

  it.each(["2026-10-07T09:00:00Z", "2026-11-27T12:00:00Z", "2027-01-07T12:00:00Z", "2027-05-07T12:00:00Z", "2027-10-07T12:00:00Z", "2029-10-07T12:00:00Z", "2037-06-30T12:00:00Z"])("reconciles non-negative balances at %s", (instant) => {
    const dataset = pilot(instant);
    expect(validateCanonicalPilot(dataset).valid).toBe(true);
    for (const policy of dataset.accounts) {
      const opening = dataset.boundaryCheckpoints.find(({ accountId }) => accountId === policy.account.id)!;
      expect(deriveBookedBalance(opening, dataset.postings, dataset.valuationInstant), policy.account.id).toBeGreaterThanOrEqual(0);
    }
  });
});
