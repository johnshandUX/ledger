import type { CurrencyCode, IsoDate } from "../domain/index.js";
import type { DemoTemporalContext } from "../temporal/index.js";
import { caldermereAccounts } from "../datasets/caldermere/accounts.js";
import { caldermereBalances } from "../datasets/caldermere/balances.js";
import { CALDERMERE_AS_OF, CALDERMERE_BUSINESS_ID } from "../datasets/caldermere/shared.js";
import { calibrateOpeningCheckpoint, deriveCheckpoint } from "./balances.js";
import {
  addIsoDays, addIsoMonths, enumerateIsoDates, isEnglandWalesWorkingDay,
  lastEnglandWalesWorkingDay, londonBusinessInstant, PILOT_CALENDAR_VERSION,
} from "./calendar.js";
import { convertMinorUnits, deterministicGbpUsdRate } from "./fx.js";
import { canonicalEventIdentity, canonicalPostingIdentity, canonicalRelationshipIdentity, ruleLocalInteger } from "./identity.js";
import type {
  CanonicalFinancialEvent, CanonicalPilotDataset, CustomerAccountPosting,
  PilotAccountPolicy, TransferRelationship,
} from "./types.js";
import { validateCanonicalPilot } from "./validation.js";

export const CALDERMERE_PILOT_GENERATOR_VERSION = "caldermere-canonical-pilot-v1";
export const CALDERMERE_PILOT_ANCHOR = "2025-10-06";

const pilotDefinitions = [
  ["account-main-operating", "Central operations and treasury", false],
  ["account-uk-customer-receipts", "UK customer receipt clearing", false],
  ["account-supplier-payments", "Weekly supplier payment runs", false],
  ["account-monthly-payroll", "Monthly payroll clearing", false],
  ["account-working-capital-reserve", "Working-capital liquidity reserve", false],
  ["account-equipment-replacement", "Intentional active empty reserve", true],
  ["account-usd-operating", "USD operations and treasury", false],
] as const;

export type CreateCanonicalPilotOptions = Readonly<{
  temporalContext: DemoTemporalContext;
  historyMonths?: number;
  accountOrder?: readonly string[];
  disabledRuleIds?: readonly string[];
}>;

export function createCaldermereCanonicalPilot(options: CreateCanonicalPilotOptions): CanonicalPilotDataset {
  const valuationInstant = options.temporalContext.financialValuation.instant;
  const valuationBusinessDate = options.temporalContext.financialValuation.businessDate;
  const historyMonths = options.historyMonths ?? 12;
  if (!Number.isInteger(historyMonths) || historyMonths < 1 || historyMonths > 36) throw new RangeError("historyMonths must be between 1 and 36.");
  const policies = pilotPolicies(options.accountOrder);
  const disabled = new Set(options.disabledRuleIds ?? []);
  const generated = generateAllActivity(CALDERMERE_PILOT_ANCHOR, valuationBusinessDate, valuationInstant, options.temporalContext.seed, disabled);
  const anchorInstant = `${CALDERMERE_PILOT_ANCHOR}T00:00:00.000Z`;
  const openings = policies.map((policy) => calibrateOpeningCheckpoint(
    policy,
    CALDERMERE_PILOT_GENERATOR_VERSION,
    options.temporalContext.seed,
    anchorInstant,
    CALDERMERE_AS_OF,
    generated.postings,
  ));
  const historyStart = addIsoDays(addIsoMonths(valuationBusinessDate, -historyMonths), 1);
  const boundaryInstant = `${historyStart}T00:00:00.000Z`;
  const boundaryCheckpoints = openings.map((opening) => deriveCheckpoint(opening, generated.postings, boundaryInstant, "rolling-window"));
  const visibleEventIds = new Set(generated.postings.filter((posting) => posting.valueDate >= historyStart && posting.bookedAt <= valuationInstant).map((posting) => posting.eventId));
  const events = generated.events.filter((event) => visibleEventIds.has(event.id));
  const postings = generated.postings.filter((posting) => visibleEventIds.has(posting.eventId));
  const transfers = generated.transfers.filter((transfer) => visibleEventIds.has(transfer.eventId));
  const valuationCheckpoints = boundaryCheckpoints.map((opening) => deriveCheckpoint(opening, postings, valuationInstant));
  const dataset = Object.freeze({
    generatorVersion: CALDERMERE_PILOT_GENERATOR_VERSION,
    seed: options.temporalContext.seed,
    organisationId: CALDERMERE_BUSINESS_ID,
    valuationInstant,
    valuationBusinessDate,
    historyStart,
    generationAnchor: CALDERMERE_PILOT_ANCHOR,
    accounts: Object.freeze(policies),
    openingCheckpoints: Object.freeze(openings),
    boundaryCheckpoints: Object.freeze(boundaryCheckpoints),
    valuationCheckpoints: Object.freeze(valuationCheckpoints),
    checkpointSourcePostings: Object.freeze(generated.postings),
    events: Object.freeze(events),
    postings: Object.freeze(postings),
    transfers: Object.freeze(transfers),
  }) satisfies CanonicalPilotDataset;
  const validation = validateCanonicalPilot(dataset);
  if (!validation.valid) throw new Error(`Canonical pilot failed validation: ${validation.issues.map((issue) => `${issue.invariantId}:${issue.entityId ?? "dataset"}:${issue.message}`).join(", ")}`);
  return dataset;
}

function pilotPolicies(accountOrder?: readonly string[]): PilotAccountPolicy[] {
  const byId = new Map<string, (typeof pilotDefinitions)[number]>(pilotDefinitions.map((definition) => [definition[0], definition]));
  const order = accountOrder ?? pilotDefinitions.map((definition) => definition[0]);
  if (order.length !== pilotDefinitions.length || new Set(order).size !== order.length || order.some((id) => !byId.has(id))) throw new RangeError("accountOrder must contain every pilot account exactly once.");
  return order.map((id) => {
    const definition = byId.get(id)!;
    const account = caldermereAccounts.find((candidate) => candidate.id === id);
    const balance = caldermereBalances.find((candidate) => candidate.accountId === id);
    if (!account || !balance) throw new RangeError(`Pilot account ${id} is missing its legacy calibration data.`);
    return Object.freeze({ account, calibrationBalanceMinor: balance.ledgerBalanceMinor, purpose: definition[1], intentionalEmpty: definition[2] });
  });
}

type MutableGeneration = { events: CanonicalFinancialEvent[]; postings: CustomerAccountPosting[]; transfers: TransferRelationship[] };

function generateAllActivity(from: IsoDate, to: IsoDate, valuationInstant: string, seed: number, disabled: ReadonlySet<string>): MutableGeneration {
  const output: MutableGeneration = { events: [], postings: [], transfers: [] };
  for (const date of enumerateIsoDates(from, to)) {
    const working = isEnglandWalesWorkingDay(date);
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (working) {
      addExternal(output, seed, date, "customer-receipt", "account-uk-customer-receipts", "GBP", 1, primaryReceiptAmount(seed, date), 10, "counterparty-oakwell-motors", valuationInstant, disabled);
      if (hasSecondaryReceipt(seed, date)) addExternal(output, seed, date, "customer-receipt", "account-uk-customer-receipts", "GBP", 2, secondaryReceiptAmount(seed, date), 15, "counterparty-pennine-retail", valuationInstant, disabled);
      if (weekday === 2 || weekday === 4) addExternal(output, seed, date, "supplier-payment", "account-supplier-payments", "GBP", weekday, -supplierPaymentAmount(seed, date), 14, weekday === 2 ? "counterparty-apex-steel" : "counterparty-driftway-logistics", valuationInstant, disabled);
      if (weekday === 3) addExternal(output, seed, date, "operating-cost", "account-main-operating", "GBP", 1, -ruleLocalInteger(`${seed}|cost|${date}`, 4_000_000, 8_000_000), 13, "counterparty-harbour-consulting", valuationInstant, disabled);
      if (weekday === 5) addExternal(output, seed, date, "operating-receipt", "account-main-operating", "GBP", 1, ruleLocalInteger(`${seed}|operating-receipt|${date}`, 5_000_000, 7_000_000), 11, "counterparty-summit-infrastructure", valuationInstant, disabled);
      const receiptSweep = receiptTotal(seed, previousWorkingDate(date));
      if (receiptSweep > 0) addTransfer(output, seed, date, "receipt-sweep", "account-uk-customer-receipts", "account-main-operating", "GBP", "GBP", receiptSweep, 9, valuationInstant, disabled);
      if (weekday === 2 || weekday === 4) addTransfer(output, seed, date, "supplier-funding", "account-main-operating", "account-supplier-payments", "GBP", "GBP", supplierPaymentAmount(seed, date), 11, valuationInstant, disabled);
      if (date === lastEnglandWalesWorkingDay(Number(date.slice(0, 4)), Number(date.slice(5, 7)))) {
        const payroll = ruleLocalInteger(`${seed}|payroll|${date}`, 35_000_000, 42_000_000);
        addTransfer(output, seed, date, "payroll-reserve-replenishment", "account-main-operating", "account-working-capital-reserve", "GBP", "GBP", payroll, 7, valuationInstant, disabled);
        addTransfer(output, seed, date, "payroll-funding", "account-working-capital-reserve", "account-monthly-payroll", "GBP", "GBP", payroll, 8, valuationInstant, disabled);
        addExternal(output, seed, date, "payroll-principal", "account-monthly-payroll", "GBP", 1, -payroll, 15, undefined, valuationInstant, disabled);
        addExternal(output, seed, date, "reserve-interest", "account-working-capital-reserve", "GBP", 1, ruleLocalInteger(`${seed}|interest|${date}`, 8_000, 24_000), 16, undefined, valuationInstant, disabled, "interest");
      }
      if (weekday === 1) addExternal(output, seed, date, "usd-receipt", "account-usd-operating", "USD", 1, ruleLocalInteger(`${seed}|usd-in|${date}`, 1_500_000, 5_000_000), 16, "counterparty-westhaven-usa", valuationInstant, disabled);
      if (weekday === 4) addExternal(output, seed, date, "usd-supplier", "account-usd-operating", "USD", 1, -ruleLocalInteger(`${seed}|usd-out|${date}`, 1_200_000, 4_500_000), 17, "counterparty-north-coast-chemicals", valuationInstant, disabled);
      if (Number(date.slice(8, 10)) <= 7 && weekday === 3) addTransfer(output, seed, date, "monthly-fx-funding", "account-main-operating", "account-usd-operating", "GBP", "USD", 500_000, 12, valuationInstant, disabled);
      if (date === "2026-10-07") addExternal(output, seed, date, "calibration-era-plant-deposit", "account-main-operating", "GBP", 1, -350_000_000, 8, "counterparty-forge-equipment", valuationInstant, disabled);
    }
  }
  return output;
}

function primaryReceiptAmount(seed: number, date: IsoDate): number { return ruleLocalInteger(`${seed}|receipt|${date}`, 3_500_000, 7_500_000); }
function hasSecondaryReceipt(seed: number, date: IsoDate): boolean { return ruleLocalInteger(`${seed}|receipt-count|${date}`, 0, 3) === 3; }
function secondaryReceiptAmount(seed: number, date: IsoDate): number { return ruleLocalInteger(`${seed}|receipt-2|${date}`, 1_000_000, 4_000_000); }
function receiptTotal(seed: number, date: IsoDate): number { return isEnglandWalesWorkingDay(date) ? primaryReceiptAmount(seed, date) + (hasSecondaryReceipt(seed, date) ? secondaryReceiptAmount(seed, date) : 0) : 0; }
function supplierPaymentAmount(seed: number, date: IsoDate): number { return ruleLocalInteger(`${seed}|supplier|${date}`, 4_000_000, 10_000_000); }
function previousWorkingDate(date: IsoDate): IsoDate { let candidate = addIsoDays(date, -1); while (!isEnglandWalesWorkingDay(candidate)) candidate = addIsoDays(candidate, -1); return candidate; }

function addExternal(output: MutableGeneration, seed: number, date: IsoDate, rule: string, accountId: string, currency: CurrencyCode, occurrence: number, amountMinor: number, hour: number, counterpartyId: string | undefined, valuationInstant: string, disabled: ReadonlySet<string>, classification: CanonicalFinancialEvent["classification"] = amountMinor > 0 ? "external-receipt" : "external-payment"): string | undefined {
  if (disabled.has(rule)) return undefined;
  const bookedAt = londonBusinessInstant(date, hour, occurrence % 60);
  if (bookedAt > valuationInstant) return undefined;
  const occurrenceKey = `${rule}:slot-${occurrence}`;
  const eventId = canonicalEventIdentity({ generatorVersion: CALDERMERE_PILOT_GENERATOR_VERSION, seed, organisationId: CALDERMERE_BUSINESS_ID, scopeId: accountId, activityRuleId: rule, businessDate: date, occurrenceKey });
  const postingId = canonicalPostingIdentity(eventId, "external");
  output.events.push(Object.freeze({ id: eventId, organisationId: CALDERMERE_BUSINESS_ID, generatorVersion: CALDERMERE_PILOT_GENERATOR_VERSION, seed, classification, lifecycle: "booked", activityRuleId: rule, businessDate: date, occurrenceKey, postingIds: Object.freeze([postingId]), ...(counterpartyId ? { relatedCounterpartyId: counterpartyId } : {}) }));
  output.postings.push(Object.freeze({ id: postingId, eventId, accountId, currency, amountMinor, bookedAt, valueDate: date, status: "booked", classification: classification === "interest" ? "interest" : classification === "charge" ? "fee" : "principal", role: classification === "charge" ? "fee" : "external" }));
  return eventId;
}

function addTransfer(output: MutableGeneration, seed: number, date: IsoDate, rule: string, sourceAccountId: string, destinationAccountId: string, sourceCurrency: CurrencyCode, destinationCurrency: CurrencyCode, sourceAmountMinor: number, hour: number, valuationInstant: string, disabled: ReadonlySet<string>): void {
  if (disabled.has(rule)) return;
  const bookedAt = londonBusinessInstant(date, hour, 30);
  if (bookedAt > valuationInstant) return;
  const occurrenceKey = `${rule}:principal`;
  const scopeId = `${sourceAccountId}->${destinationAccountId}`;
  const eventId = canonicalEventIdentity({ generatorVersion: CALDERMERE_PILOT_GENERATOR_VERSION, seed, organisationId: CALDERMERE_BUSINESS_ID, scopeId, activityRuleId: rule, businessDate: date, occurrenceKey });
  const sourcePostingId = canonicalPostingIdentity(eventId, "source-principal");
  const destinationPostingId = canonicalPostingIdentity(eventId, "destination-principal");
  const relationshipId = canonicalRelationshipIdentity(eventId);
  const fx = sourceCurrency === destinationCurrency ? undefined : deterministicGbpUsdRate(date, seed);
  const destinationAmountMinor = fx ? convertMinorUnits(sourceAmountMinor, fx) : sourceAmountMinor;
  const feeEventId = fx ? addExternal(output, seed, date, `${rule}-fee`, sourceAccountId, sourceCurrency, 99, -500, hour, undefined, valuationInstant, disabled, "charge") : undefined;
  output.events.push(Object.freeze({ id: eventId, organisationId: CALDERMERE_BUSINESS_ID, generatorVersion: CALDERMERE_PILOT_GENERATOR_VERSION, seed, classification: fx ? "cross-currency-transfer" : "internal-transfer", lifecycle: "booked", activityRuleId: rule, businessDate: date, occurrenceKey, postingIds: Object.freeze([sourcePostingId, destinationPostingId]), relatedTransferId: relationshipId }));
  output.postings.push(
    Object.freeze({ id: sourcePostingId, eventId, accountId: sourceAccountId, currency: sourceCurrency, amountMinor: -sourceAmountMinor, bookedAt, valueDate: date, status: "booked", classification: "principal", role: "source" }),
    Object.freeze({ id: destinationPostingId, eventId, accountId: destinationAccountId, currency: destinationCurrency, amountMinor: destinationAmountMinor, bookedAt, valueDate: date, status: "booked", classification: "principal", role: "destination" }),
  );
  output.transfers.push(Object.freeze({ id: relationshipId, eventId, sourcePostingId, destinationPostingId, sourceAmountMinor, sourceCurrency, destinationAmountMinor, destinationCurrency, ...(fx ? { quoteConvention: fx.quoteConvention, rateNumerator: fx.numerator, rateDenominator: fx.denominator, rounding: fx.rounding } : {}), feeEventIds: Object.freeze(feeEventId ? [feeEventId] : []) }));
}
