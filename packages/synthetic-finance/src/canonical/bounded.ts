import type {
  Account, BalanceSnapshot, CardTransaction, Counterparty, CurrencyCode, ExpenseRecord, IsoDate,
  Payment, PaymentApproval, Transaction,
} from "../domain/index.js";
import { caldermereDataset } from "../datasets/caldermere/index.js";
import type { DemoTemporalContext } from "../temporal/index.js";
import type { FinanceDataset } from "../validation/index.js";
import {
  addIsoDays, addIsoMonths, adjustToNextWorkingDay, enumerateIsoDates, isEnglandWalesWorkingDay,
  londonBusinessInstant,
} from "./calendar.js";
import {
  canonicalEventIdentity, canonicalPostingIdentity, canonicalRelationshipIdentity,
  ruleLocalInteger,
} from "./identity.js";
import type {
  CanonicalFinancialEvent, CustomerAccountPosting, TransferRelationship,
} from "./types.js";
import type {
  AdministrativeActivity, BoundedAccountPosition, CaldermereBoundedSnapshot,
  CardSettlementRelationship, CashflowDailyPoint, ForecastMovement,
} from "./bounded-types.js";

export const BOUNDED_SNAPSHOT_GENERATOR_VERSION = "caldermere-bounded-snapshot-v1";
const ORGANISATION_ID = "business-caldermere";
const MAIN_OPERATING = "account-main-operating";
const CARD_SETTLEMENT_ACCOUNT = "account-expense-cards";
const EMPTY_ACCOUNTS = new Set(["account-historical-plant", "account-equipment-replacement"]);

const BOUNDED_COUNTERPARTIES = [
  { id: "counterparty-regional-innovation-grant", businessId: ORGANISATION_ID, name: "Regional Innovation Grant Programme", type: "organisation", roles: [] },
  { id: "counterparty-hmrc", businessId: ORGANISATION_ID, name: "HM Revenue & Customs", type: "organisation", roles: [] },
  { id: "counterparty-caldermere-payroll", businessId: ORGANISATION_ID, name: "Caldermere Payroll Clearing", type: "organisation", roles: [] },
] satisfies Counterparty[];

const obligationPartiesByBeneficiary = new Map(BOUNDED_COUNTERPARTIES.map((party) => [party.id.replace("counterparty-", "beneficiary-"), party.id]));
const snapshotBeneficiaries = caldermereDataset.beneficiaries.map((beneficiary) => {
  const counterpartyId = obligationPartiesByBeneficiary.get(beneficiary.id);
  return counterpartyId ? { ...beneficiary, counterpartyId } : beneficiary;
});
const beneficiaryByRecipient = new Map(snapshotBeneficiaries.map((beneficiary) => [
  `${beneficiary.currency}|${beneficiary.counterpartyId}`, beneficiary,
]));
const customers = caldermereDataset.counterparties.filter(({ roles }) => roles.includes("customer"));
const suppliers = caldermereDataset.counterparties.filter(({ roles }) => roles.includes("supplier"));
const paymentTemplates = caldermereDataset.payments.filter(({ currency, status }) => currency === "GBP" && status !== "completed");

type MutableGeneration = {
  events: CanonicalFinancialEvent[];
  postings: CustomerAccountPosting[];
  transfers: TransferRelationship[];
};

export function createCaldermereBoundedSnapshot(context: DemoTemporalContext): CaldermereBoundedSnapshot {
  const valuation = context.financialValuation;
  if (valuation.mode !== "context-reference") throw new RangeError("Bounded snapshots require context-reference financial valuation.");
  if (context.generatorVersion !== BOUNDED_SNAPSHOT_GENERATOR_VERSION) throw new RangeError(`Bounded snapshots require generator version ${BOUNDED_SNAPSHOT_GENERATOR_VERSION}.`);
  if (context.generationConfig.calendarVersion !== "england-wales-2019-2037-v1" || context.generationConfig.activityPolicyVersion !== "bounded-v1") throw new RangeError("Bounded snapshot calendar and activity policy versions must match the implemented contract.");
  const historyStart = addIsoDays(addIsoMonths(valuation.businessDate, -12), 1);
  const forecastEnd = addIsoDays(valuation.businessDate, 90);
  if (context.generationConfig.historyStart !== historyStart || context.generationConfig.historyEnd !== valuation.businessDate || context.generationConfig.forecastEnd !== forecastEnd) throw new RangeError("Bounded snapshot generation window must match the rolling 12-month and 90-day contract.");
  const state: MutableGeneration = { events: [], postings: [], transfers: [] };
  const activeAccounts = caldermereDataset.accounts.filter((account) => !EMPTY_ACCOUNTS.has(account.id));

  const workingDates = enumerateIsoDates(historyStart, valuation.businessDate).filter(isEnglandWalesWorkingDay);
  for (const account of activeAccounts) generatePurposeActivity(state, account, workingDates, valuation.instant, context.seed);
  generateLiquidityRelationships(state, historyStart, valuation.businessDate, valuation.instant, context.seed);
  generateTreasuryTransfers(state, historyStart, valuation.businessDate, valuation.instant, context.seed);

  const cardActivity = generateCardActivity(context.seed, historyStart, valuation.businessDate, valuation.instant);
  const { relationships: cardSettlements, fundedStatementMinor } = generateCardSettlements(state, cardActivity.transactions, historyStart, valuation.businessDate, valuation.instant, context.seed);
  state.events.sort(compareEvent);
  state.postings.sort(comparePosting);

  const positions = deriveBoundedPositions(state.postings, context.seed, fundedStatementMinor);
  const balances = positions.map((position) => projectBalance(position, valuation.instant));
  const paymentResult = generatePayments(state, valuation.businessDate, valuation.instant, context.seed);
  const eventById = new Map(state.events.map((event) => [event.id, event]));
  const transactions = state.postings.map((posting) => projectTransaction(posting, eventById, paymentResult.paymentByEvent));
  const finance = cloneFinanceDataset();
  finance.expenseCards = finance.expenseCards.map((card) => card.status === "active" ? { ...card, expiresAt: `${Number(valuation.businessDate.slice(0, 4)) + 3}-12-31`, validTo: `${Number(valuation.businessDate.slice(0, 4)) + 3}-12-31` } : card);
  finance.balances = balances;
  finance.transactions = transactions;
  finance.payments = paymentResult.payments;
  finance.paymentApprovals = paymentResult.approvals;
  finance.cardTransactions = cardActivity.transactions;
  finance.expenseRecords = cardActivity.records;
  finance.teamSpendingBudgets = finance.teamSpendingBudgets.map((budget) => ({ ...budget, effectiveFrom: `${valuation.businessDate.slice(0, 4)}-01-01` }));

  const cashflowHistory = deriveCashflowHistory(state.events, state.postings, positions, historyStart, valuation.businessDate);
  const cashflowForecast = deriveForecast(paymentResult.payments, valuation.businessDate, forecastEnd, context.seed);
  const administrativeActivity = generateAdministrativeActivity(finance.users.filter(({ status }) => status === "active").map(({ id }) => id), valuation.businessDate, valuation.instant);
  const indexes = buildIndexes(transactions, state.postings, state.events);

  return Object.freeze({
    generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION,
    seed: context.seed,
    referenceInstant: context.referenceInstant,
    businessDate: context.businessDate,
    historyStart,
    forecastEnd,
    finance,
    events: state.events,
    postings: state.postings,
    transfers: state.transfers,
    positions,
    cardSettlements,
    cashflowHistory,
    cashflowForecast,
    administrativeActivity,
    indexes,
  });
}

function generatePurposeActivity(state: MutableGeneration, account: Account, workingDates: readonly IsoDate[], valuationInstant: string, seed: number): void {
  if (account.id === CARD_SETTLEMENT_ACCOUNT || account.accountType === "deposit") return;
  const profile = activityProfile(account);
  for (const date of workingDates) {
    const dayKey = `${seed}|${account.id}|${date}`;
    const slots = profile.baseSlots + (ruleLocalInteger(`${dayKey}|extra`, 0, 99) < profile.extraPercent ? 1 : 0);
    for (let slot = 0; slot < slots; slot += 1) {
      if (profile.sparseModulo > 1 && ruleLocalInteger(`${dayKey}|${slot}|sparse`, 0, profile.sparseModulo - 1) !== 0) continue;
      const receipt = profile.receiptBias > ruleLocalInteger(`${dayKey}|${slot}|direction`, 0, 99);
      const classification = receipt ? "external-receipt" : "external-payment";
      const amount = ruleLocalInteger(`${dayKey}|${slot}|amount`, profile.minimumMinor, profile.maximumMinor);
      const bookedAt = londonBusinessInstant(date, 8 + ruleLocalInteger(`${dayKey}|${slot}|hour`, 0, 9), ruleLocalInteger(`${dayKey}|${slot}|minute`, 0, 59));
      if (bookedAt > valuationInstant) continue;
      addExternalEvent(state, account, date, bookedAt, `${profile.ruleId}:slot-${slot}`, classification, receipt ? amount : -amount, seed);
    }
  }
}

function activityProfile(account: Account) {
  const id = account.id;
  if (id === "account-merchant-refunds") return { ruleId: "customer-refund", baseSlots: 1, extraPercent: 0, sparseModulo: 3, receiptBias: 0, minimumMinor: 1_000, maximumMinor: 250_000 };
  if (id.includes("receipt") && account.currency === "GBP") return { ruleId: "customer-receipts", baseSlots: 1, extraPercent: 75, sparseModulo: 1, receiptBias: 92, minimumMinor: 50_000, maximumMinor: 3_000_000 };
  if (id.includes("supplier") || id.includes("procurement")) return { ruleId: "supplier-expenditure", baseSlots: 1, extraPercent: 35, sparseModulo: 1, receiptBias: 8, minimumMinor: 25_000, maximumMinor: 4_500_000 };
  if (id.includes("payroll") || id.includes("tax") || id.includes("vat")) return { ruleId: "periodic-obligations", baseSlots: 1, extraPercent: 0, sparseModulo: 9, receiptBias: 0, minimumMinor: 250_000, maximumMinor: 12_000_000 };
  if (account.accountType === "restricted") return { ruleId: "restricted-project", baseSlots: 1, extraPercent: 0, sparseModulo: 22, receiptBias: 35, minimumMinor: 100_000, maximumMinor: 3_000_000 };
  if (account.currency !== "GBP") return { ruleId: "international-trade", baseSlots: 1, extraPercent: 25, sparseModulo: 2, receiptBias: id.includes("receipts") || id === "account-usd-export-settlement" ? 100 : 42, minimumMinor: 50_000, maximumMinor: 2_000_000 };
  if (id.includes("capital") || id.includes("insurance")) return { ruleId: "periodic-overhead", baseSlots: 1, extraPercent: 0, sparseModulo: 10, receiptBias: 0, minimumMinor: 100_000, maximumMinor: 9_000_000 };
  return { ruleId: "operating-activity", baseSlots: 1, extraPercent: 45, sparseModulo: 1, receiptBias: 48, minimumMinor: 2_500, maximumMinor: 1_200_000 };
}

function addExternalEvent(state: MutableGeneration, account: Account, date: IsoDate, bookedAt: string, occurrenceKey: string, classification: CanonicalFinancialEvent["classification"], amountMinor: number, seed: number): string {
  const activityRuleId = occurrenceKey.split(":")[0]!;
  const eventId = canonicalEventIdentity({ generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION, seed, organisationId: ORGANISATION_ID, scopeId: account.id, activityRuleId, businessDate: date, occurrenceKey });
  const postingId = canonicalPostingIdentity(eventId, "external");
  const relatedCounterpartyId = counterpartyFor(account, classification, `${seed}|${account.id}|${date}|${occurrenceKey}`);
  state.events.push({ id: eventId, organisationId: ORGANISATION_ID, generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION, seed, classification, lifecycle: "booked", activityRuleId, businessDate: date, occurrenceKey, postingIds: [postingId], ...(relatedCounterpartyId ? { relatedCounterpartyId } : {}) });
  state.postings.push({ id: postingId, eventId, accountId: account.id, currency: account.currency, amountMinor, bookedAt, valueDate: date, status: "booked", classification: classification === "interest" ? "interest" : "principal", role: "external" });
  return eventId;
}

function counterpartyFor(account: Account, classification: CanonicalFinancialEvent["classification"], key: string): string | undefined {
  if (classification !== "external-receipt" && classification !== "external-payment") return undefined;
  if (account.accountType === "restricted" && classification === "external-receipt") return "counterparty-regional-innovation-grant";
  if (classification === "external-payment") {
    if (account.id === "account-monthly-payroll") return "counterparty-caldermere-payroll";
    if (/payroll-tax|corporation-tax|vat/.test(account.id)) return "counterparty-hmrc";
    if (account.id.includes("capital")) return "counterparty-forge-equipment";
    if (account.id.includes("insurance")) return "counterparty-ember-energy";
    if (account.currency === "USD") return "counterparty-westhaven-usa";
    if (account.currency === "EUR") return "counterparty-valence-france";
  } else {
    if (account.currency === "USD") return "counterparty-westhaven-usa";
    if (account.currency === "EUR") return "counterparty-valence-france";
  }
  const customerRefund = classification === "external-payment" &&
    (account.id.includes("receipt") || account.id === "account-merchant-refunds");
  const candidates = classification === "external-receipt" || customerRefund ? customers : suppliers;
  return candidates[ruleLocalInteger(`${key}|counterparty`, 0, candidates.length - 1)]?.id;
}

function generateTreasuryTransfers(state: MutableGeneration, from: IsoDate, to: IsoDate, valuationInstant: string, seed: number): void {
  const months = monthStarts(from, to);
  for (const month of months) {
    const date = enumerateIsoDates(month, addIsoDays(addIsoMonths(month, 1), -1)).find(isEnglandWalesWorkingDay)!;
    if (date < from || date > to) continue;
    addSameCurrencyTransfer(state, MAIN_OPERATING, "account-working-capital-reserve", "GBP", date, valuationInstant, 2_000_000 + ruleLocalInteger(`${seed}|${date}|reserve`, 0, 3_000_000), seed, "monthly-liquidity");
    const monthNumber = Number(month.slice(5, 7));
    const instantAccess = "account-instant-access-reserve";
    const isDrawdown = monthNumber % 2 === 0;
    addSameCurrencyTransfer(state, isDrawdown ? instantAccess : MAIN_OPERATING, isDrawdown ? MAIN_OPERATING : instantAccess,
      "GBP", date, valuationInstant, ruleLocalInteger(`${seed}|${date}|instant-access`, 5_000_000, 12_000_000), seed, "instant-access-liquidity");
    if (monthNumber % 3 === 1) {
      const strategic = "account-strategic-liquidity";
      const isWithdrawal = monthNumber === 4 || monthNumber === 10;
      addSameCurrencyTransfer(state, isWithdrawal ? strategic : MAIN_OPERATING, isWithdrawal ? MAIN_OPERATING : strategic,
        "GBP", date, valuationInstant, ruleLocalInteger(`${seed}|${date}|strategic`, 25_000_000, 40_000_000), seed, "strategic-placement");
    }
    addCrossCurrencyTransfer(state, "account-main-operating", "account-usd-operating", date, valuationInstant, 500_000, seed);
  }
}

function generateLiquidityRelationships(state: MutableGeneration, from: IsoDate, to: IsoDate, valuationInstant: string, seed: number): void {
  const relationships = [
    ["account-uk-customer-receipts", "account-main-operating"], ["account-wholesale-receipts", "account-main-operating"],
    ["account-export-receipts-gbp", "account-main-operating"], ["account-usd-receipts", "account-usd-operating"],
    ["account-usd-export-settlement", "account-usd-operating"], ["account-eur-receipts", "account-eur-operating"],
  ] as const;
  const fundingAccounts = [
    ["account-main-operating", "account-supplier-payments", "GBP"], ["account-main-operating", "account-procurement-payments", "GBP"],
    ["account-main-operating", "account-capital-expenditure", "GBP"], ["account-main-operating", "account-monthly-payroll", "GBP"],
    ["account-main-operating", "account-payroll-tax-benefits", "GBP"], ["account-main-operating", "account-vat", "GBP"],
    ["account-main-operating", "account-corporation-tax", "GBP"], ["account-main-operating", "account-insurance-rates", "GBP"],
    [MAIN_OPERATING, "account-merchant-refunds", "GBP"],
    ["account-eur-operating", "account-eur-supplier-payments", "EUR"],
  ] as const;
  for (const month of monthStarts(from, to)) {
    const monthEnd = addIsoDays(addIsoMonths(month, 1), -1);
    const periodEnd = monthEnd > to ? to : monthEnd;
    const dates = enumerateIsoDates(month < from ? from : month, periodEnd).filter(isEnglandWalesWorkingDay);
    const date = dates.at(-1);
    const fundingDate = dates[0];
    if (!date) continue;
    for (const [source, destination] of relationships) {
      const account = caldermereDataset.accounts.find(({ id }) => id === source)!;
      const receipts = state.postings.filter((posting) => posting.accountId === source && posting.valueDate >= month && posting.valueDate <= periodEnd && posting.amountMinor > 0 && posting.role === "external").reduce((sum, posting) => sum + posting.amountMinor, 0);
      const amount = Math.floor(receipts * .98);
      if (amount > 0) addSameCurrencyTransfer(state, source, destination, account.currency, date, valuationInstant, amount, seed, `monthly-receipt-sweep-${source}`);
    }
    for (const [source, destination, currency] of fundingAccounts) {
      const expenditure = state.postings.filter((posting) => posting.accountId === destination && posting.valueDate >= month && posting.valueDate <= periodEnd && posting.amountMinor < 0 && posting.role === "external").reduce((sum, posting) => sum - posting.amountMinor, 0);
      const amount = Math.floor(expenditure * .98);
      if (amount > 0 && fundingDate) addSameCurrencyTransfer(state, source, destination, currency, fundingDate, valuationInstant, amount, seed, `monthly-operating-funding-${destination}`);
    }
  }
}

function addSameCurrencyTransfer(state: MutableGeneration, source: string, destination: string, currency: CurrencyCode, date: IsoDate, valuationInstant: string, amount: number, seed: number, rule: string, bookedAt = londonBusinessInstant(date, 11, 15)): void {
  if (bookedAt > valuationInstant) return;
  const eventId = canonicalEventIdentity({ generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION, seed, organisationId: ORGANISATION_ID, scopeId: `${source}>${destination}`, activityRuleId: rule, businessDate: date, occurrenceKey: "principal" });
  const sourcePostingId = canonicalPostingIdentity(eventId, "source");
  const destinationPostingId = canonicalPostingIdentity(eventId, "destination");
  const relationshipId = canonicalRelationshipIdentity(eventId);
  state.events.push({ id: eventId, organisationId: ORGANISATION_ID, generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION, seed, classification: "internal-transfer", lifecycle: "booked", activityRuleId: rule, businessDate: date, occurrenceKey: "principal", postingIds: [sourcePostingId, destinationPostingId], relatedTransferId: relationshipId });
  state.postings.push(
    { id: sourcePostingId, eventId, accountId: source, currency, amountMinor: -amount, bookedAt, valueDate: date, status: "booked", classification: "principal", role: "source" },
    { id: destinationPostingId, eventId, accountId: destination, currency, amountMinor: amount, bookedAt, valueDate: date, status: "booked", classification: "principal", role: "destination" },
  );
  state.transfers.push({ id: relationshipId, eventId, sourcePostingId, destinationPostingId, sourceAmountMinor: amount, sourceCurrency: currency, destinationAmountMinor: amount, destinationCurrency: currency, feeEventIds: [] });
}

function addCrossCurrencyTransfer(state: MutableGeneration, source: string, destination: string, date: IsoDate, valuationInstant: string, sourceAmount: number, seed: number): void {
  const bookedAt = londonBusinessInstant(date, 12, 0);
  if (bookedAt > valuationInstant) return;
  const rateNumerator = 1_220_000 + ruleLocalInteger(`${seed}|${date}|gbp-usd-rate`, 0, 160_000);
  const destinationAmount = Number((BigInt(sourceAmount) * BigInt(rateNumerator) + 500_000n) / 1_000_000n);
  const eventId = canonicalEventIdentity({ generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION, seed, organisationId: ORGANISATION_ID, scopeId: `${source}>${destination}`, activityRuleId: "monthly-gbp-usd", businessDate: date, occurrenceKey: "principal" });
  const sourcePostingId = canonicalPostingIdentity(eventId, "source");
  const destinationPostingId = canonicalPostingIdentity(eventId, "destination");
  const relationshipId = canonicalRelationshipIdentity(eventId);
  state.events.push({ id: eventId, organisationId: ORGANISATION_ID, generatorVersion: BOUNDED_SNAPSHOT_GENERATOR_VERSION, seed, classification: "cross-currency-transfer", lifecycle: "booked", activityRuleId: "monthly-gbp-usd", businessDate: date, occurrenceKey: "principal", postingIds: [sourcePostingId, destinationPostingId], relatedTransferId: relationshipId });
  state.postings.push(
    { id: sourcePostingId, eventId, accountId: source, currency: "GBP", amountMinor: -sourceAmount, bookedAt, valueDate: date, status: "booked", classification: "principal", role: "source" },
    { id: destinationPostingId, eventId, accountId: destination, currency: "USD", amountMinor: destinationAmount, bookedAt, valueDate: date, status: "booked", classification: "principal", role: "destination" },
  );
  state.transfers.push({ id: relationshipId, eventId, sourcePostingId, destinationPostingId, sourceAmountMinor: sourceAmount, sourceCurrency: "GBP", destinationAmountMinor: destinationAmount, destinationCurrency: "USD", quoteConvention: "destination-per-source", rateNumerator, rateDenominator: 1_000_000, rounding: "nearest-minor-unit-half-up", feeEventIds: [] });
}

function deriveBoundedPositions(postings: readonly CustomerAccountPosting[], seed: number, fundedStatementMinor: number): BoundedAccountPosition[] {
  const legacyBalances = new Map(caldermereDataset.balances.map((balance) => [balance.accountId, balance.ledgerBalanceMinor]));
  return caldermereDataset.accounts.map((account) => {
    const values = postings.filter((posting) => posting.accountId === account.id).sort(comparePosting);
    const total = values.reduce((sum, posting) => sum + posting.amountMinor, 0);
    const base = legacyBalances.get(account.id) ?? 0;
    const controlled = EMPTY_ACCOUNTS.has(account.id) && account.status === "closed" ? 0 : Math.max(base + ruleLocalInteger(`${seed}|${account.id}|controlled-current`, -Math.max(1, Math.floor(base * .08)), Math.max(1, Math.floor(base * .08))), 0);
    // The controlled card position is the residual after payment of the statement.
    const statementFunding = account.id === CARD_SETTLEMENT_ACCOUNT ? fundedStatementMinor : 0;
    let opening = controlled + statementFunding - total;
    let cumulative = 0;
    let minimum = opening;
    for (const posting of values) { cumulative += posting.amountMinor; minimum = Math.min(minimum, opening + cumulative); }
    if (minimum < 0) opening += -minimum + Math.max(100_000, Math.floor(base * .02));
    const closing = opening + total;
    cumulative = 0;
    minimum = opening;
    for (const posting of values) { cumulative += posting.amountMinor; minimum = Math.min(minimum, opening + cumulative); }
    return { accountId: account.id, currency: account.currency, openingBookedBalanceMinor: opening, closingBookedBalanceMinor: closing, minimumIntermediateBalanceMinor: minimum, boundaryPolicy: "controlled-current" };
  });
}

function projectBalance(position: BoundedAccountPosition, asOf: string): BalanceSnapshot {
  const account = caldermereDataset.accounts.find(({ id }) => id === position.accountId)!;
  return { id: `balance-bounded-${position.accountId}`, accountId: position.accountId, asOf, ledgerBalanceMinor: position.closingBookedBalanceMinor, availableBalanceMinor: account.status === "restricted" ? 0 : position.closingBookedBalanceMinor, currency: account.currency };
}

function generatePayments(state: MutableGeneration, today: IsoDate, valuationInstant: string, seed: number): { payments: Payment[]; approvals: PaymentApproval[]; paymentByEvent: Map<string, string> } {
  const paymentByEvent = new Map<string, string>();
  const payments: Payment[] = [];
  const eventById = new Map(state.events.map((event) => [event.id, event]));
  const eventIndexById = new Map(state.events.map((event, index) => [event.id, index]));
  const paymentSources = caldermereDataset.accounts.filter(({ status, accountType, currency, sortCode, accountNumber }) => status === "active" && accountType === "current" && currency === "GBP" && Boolean(sortCode) && Boolean(accountNumber));
  const paymentSourceIds = new Set(paymentSources.map(({ id }) => id));
  const debits = state.postings.filter((posting) => paymentSourceIds.has(posting.accountId) && posting.amountMinor < 0 && posting.role === "external" && eventById.get(posting.eventId)?.classification === "external-payment" &&
    beneficiaryByRecipient.has(`${posting.currency}|${eventById.get(posting.eventId)?.relatedCounterpartyId}`)).slice(-1_120);
  for (const [index, posting] of debits.entries()) {
    const beneficiary = beneficiaryByRecipient.get(`${posting.currency}|${eventById.get(posting.eventId)!.relatedCounterpartyId}`)!;
    const id = `payment-${posting.eventId.slice(6)}`;
    const payment: Payment = { id, businessId: ORGANISATION_ID, sourceAccountId: posting.accountId, beneficiaryId: beneficiary.id, amountMinor: Math.abs(posting.amountMinor), currency: posting.currency, reference: `CAL-${posting.valueDate.replaceAll("-", "")}-${index}`, status: "completed", createdByUserId: "user-amelia-hart", createdAt: posting.bookedAt, completedAt: posting.bookedAt };
    payments.push(payment); paymentByEvent.set(posting.eventId, id);
    const eventIndex = eventIndexById.get(posting.eventId) ?? -1;
    if (eventIndex >= 0) state.events[eventIndex] = { ...state.events[eventIndex]!, relatedPaymentId: id };
  }
  for (const template of paymentTemplates) {
    const key = `${seed}|${today}|${template.id}`;
    const createdAt = londonBusinessInstant(addIsoDays(today, -ruleLocalInteger(`${key}|age`, 1, 5)), 9, 30);
    const outcomeAt = londonBusinessInstant(addIsoDays(createdAt.slice(0, 10), 1), 10, 0);
    const status = outcomeAt > valuationInstant && (template.status === "failed" || template.status === "cancelled")
      ? "processing"
      : template.status;
    payments.push({
      id: `payment-current-${seed}-${template.id}`,
      businessId: ORGANISATION_ID,
      sourceAccountId: template.sourceAccountId,
      beneficiaryId: template.beneficiaryId,
      amountMinor: Math.round(template.amountMinor * ruleLocalInteger(`${key}|amount`, 75, 125) / 100),
      currency: template.currency,
      reference: template.reference.replace(/-(?:SEP26|OCT)(?=-|$)/, `-${today.slice(0, 7).replace("-", "")}`),
      status,
      createdAt,
      createdByUserId: template.createdByUserId,
      ...(status === "scheduled" ? { scheduledFor: adjustToNextWorkingDay(addIsoDays(today, ruleLocalInteger(`${key}|due`, 2, 28))) } : {}),
      ...(status === "failed" ? { failedAt: outcomeAt } : {}),
      ...(status === "cancelled" ? { cancelledAt: outcomeAt } : {}),
    });
  }
  const approvals: PaymentApproval[] = payments.filter(({ status }) => status === "awaiting-approval").map((payment, index) => ({ id: `approval-${payment.id}`, paymentId: payment.id, approverUserId: index % 2 === 0 ? "user-daniel-okafor" : "user-priya-shah", status: "pending", createdAt: payment.createdAt }));
  return { payments, approvals, paymentByEvent };
}

function projectTransaction(posting: CustomerAccountPosting, events: ReadonlyMap<string, CanonicalFinancialEvent>, paymentByEvent: ReadonlyMap<string, string>): Transaction {
  const event = events.get(posting.eventId)!;
  return { id: posting.id, accountId: posting.accountId, bookedAt: posting.bookedAt, valueDate: posting.valueDate, amountMinor: Math.abs(posting.amountMinor), currency: posting.currency, direction: posting.amountMinor >= 0 ? "credit" : "debit", description: describeMovement(event, posting), ...(event.relatedCounterpartyId ? { counterpartyId: event.relatedCounterpartyId } : {}), ...(paymentByEvent.get(event.id) ? { paymentId: paymentByEvent.get(event.id)! } : {}) };
}

function describeMovement(event: CanonicalFinancialEvent, posting: CustomerAccountPosting): string {
  if (event.activityRuleId.startsWith("monthly-receipt-sweep")) return "Monthly receipts sweep transfer";
  if (event.activityRuleId.startsWith("monthly-operating-funding")) return "Operating account funding transfer";
  if (event.activityRuleId.startsWith("card-statement-funding:")) return "Corporate card settlement funding transfer";
  if (event.activityRuleId === "instant-access-liquidity") return "Instant access reserve transfer";
  if (event.activityRuleId === "monthly-liquidity") return "Working capital reserve transfer";
  if (event.activityRuleId === "strategic-placement") return "Strategic liquidity transfer";
  if (event.activityRuleId === "restricted-project") return posting.amountMinor > 0 ? "Regional innovation grant receipt" : "Grant-funded project supplier payment";
  if (event.activityRuleId === "customer-refund") return "Customer refund payment";
  if (event.classification === "card-settlement") return "Monthly corporate card settlement";
  if (event.classification === "external-receipt") {
    if (event.activityRuleId === "supplier-expenditure") return "Supplier credit note";
    if (posting.currency !== "GBP" || posting.accountId.includes("export")) return "Export invoice receipt";
    if (posting.accountId.includes("wholesale")) return "Wholesale invoice receipt";
    return "Customer invoice receipt";
  }
  if (event.classification === "external-payment") {
    if (event.relatedCounterpartyId === "counterparty-hmrc") return posting.accountId.includes("vat") ? "VAT remittance" : "HMRC remittance";
    if (event.relatedCounterpartyId === "counterparty-caldermere-payroll") return "Payroll clearing payment";
    if (posting.currency !== "GBP") return "International supplier invoice";
    if (posting.accountId.includes("capital")) return "Equipment invoice payment";
    if (posting.accountId.includes("insurance")) return "Industrial energy invoice";
    if (posting.accountId.includes("receipt")) return "Customer credit note payment";
    return "Supplier invoice payment";
  }
  return event.classification.replaceAll("-", " ");
}

function generateCardActivity(seed: number, from: IsoDate, to: IsoDate, valuationInstant: string): { transactions: CardTransaction[]; records: ExpenseRecord[] } {
  const totalLimitCardIds = new Set(caldermereDataset.cardSpendingLimits.filter(({ type }) => type === "total").map(({ cardId }) => cardId));
  const cards = caldermereDataset.expenseCards.filter(({ status, id }) => status === "active" && !totalLimitCardIds.has(id));
  const holders = new Map(caldermereDataset.expenseCardholders.map((holder) => [holder.id, holder]));
  const merchants = caldermereDataset.merchants;
  const dates = enumerateIsoDates(from, to);
  const transactions: CardTransaction[] = [];
  const records: ExpenseRecord[] = [];
  for (const date of dates) {
    const workingDay = isEnglandWalesWorkingDay(date);
    const slots = ruleLocalInteger(`${seed}|${date}|card-count`, workingDay ? 4 : 1, workingDay ? 10 : 5);
    for (let slot = 0; slot < slots; slot += 1) {
      const key = `${seed}|${date}|${slot}`;
      const transactedAt = londonBusinessInstant(date, ruleLocalInteger(`${key}|card-hour`, 8, 15), ruleLocalInteger(`${key}|card-minute`, 0, 59));
      if (transactedAt > valuationInstant) continue;
      const eligibleCards = cards.filter((card) => card.issuedAt <= date && (!card.activatedAt || card.activatedAt <= date) && (!card.validFrom || card.validFrom <= date));
      if (eligibleCards.length === 0) continue;
      const card = eligibleCards[ruleLocalInteger(`${key}|card`, 0, eligibleCards.length - 1)]!;
      const holder = holders.get(card.cardholderId)!;
      const merchant = merchants[ruleLocalInteger(`${key}|merchant`, 0, merchants.length - 1)]!;
      const settlementAt = londonBusinessInstant(date, 16, 30);
      const status = ruleLocalInteger(`${key}|decline`, 1, 150) === 1
        ? "declined"
        : settlementAt <= valuationInstant ? "settled" : "pending";
      const id = `card-txn-${date}-${slot}-${ruleLocalInteger(`${key}|card-id`, 0, 9999)}`;
      const type = ruleLocalInteger(`${key}|refund`, 1, 47) === 1 ? "refund" : "purchase";
      transactions.push({
        id, cardId: card.id, cardholderId: card.cardholderId, spendingTeamId: holder.primaryTeamId,
        merchantId: merchant.id, amountMinor: ruleLocalInteger(`${key}|card-amount`, 500, 25_000),
        currency: "GBP", transactedAt, ...(status === "settled" ? { settledAt: settlementAt } : {}),
        status, type, category: merchant.category,
      });
      const receiptAt = londonBusinessInstant(addIsoDays(date, ruleLocalInteger(`${key}|receipt-delay`, 0, 3)), 18);
      const reviewAt = londonBusinessInstant(addIsoDays(date, ruleLocalInteger(`${key}|review-delay`, 1, 7)), 19);
      const reconciliationAt = londonBusinessInstant(addIsoDays(reviewAt.slice(0, 10), 1), 10);
      const attached = status !== "declined" && receiptAt <= valuationInstant && ruleLocalInteger(`${key}|missing-receipt`, 1, 9) !== 1;
      const reviewed = status === "settled" && reviewAt <= valuationInstant;
      const reconciled = reviewed && reconciliationAt <= valuationInstant;
      records.push({
        id: `expense-${id}`, cardTransactionId: id, category: merchant.category,
        receiptStatus: attached ? "attached" : "missing",
        reviewStatus: reviewed ? "reviewed" : "pending_review",
        reconciliationStatus: reconciled ? "reconciled" : "unreconciled",
        ...(attached ? { receiptAttachedAt: receiptAt } : {}),
        ...(reviewed ? { reviewedAt: reviewAt } : {}),
        ...(reconciled ? { reconciledAt: reconciliationAt } : {}),
      });
    }
  }
  return { transactions, records };
}

function generateCardSettlements(state: MutableGeneration, cardTransactions: readonly CardTransaction[], from: IsoDate, to: IsoDate, valuationInstant: string, seed: number): { relationships: CardSettlementRelationship[]; fundedStatementMinor: number } {
  const relationships: CardSettlementRelationship[] = [];
  let fundedStatementMinor = 0;
  for (const month of monthStarts(from, to)) {
    const monthEnd = addIsoDays(addIsoMonths(month, 1), -1);
    if (monthEnd > to) continue;
    const periodTo = monthEnd;
    const included = cardTransactions.filter((transaction) => transaction.status === "settled" && transaction.transactedAt.slice(0, 10) >= month && transaction.transactedAt.slice(0, 10) <= periodTo);
    if (included.length === 0) continue;
    const net = included.reduce((sum, transaction) => sum + (transaction.type === "refund" ? -transaction.amountMinor : transaction.amountMinor), 0);
    const date = adjustToNextWorkingDay(periodTo);
    const bookedAt = londonBusinessInstant(date, 17, 0);
    // The card batch settles by 16:30. Fund the known statement net before paying the issuer.
    const fundingAt = londonBusinessInstant(date, 16, 45);
    if (net > 0 && fundingAt <= valuationInstant) {
      addSameCurrencyTransfer(state, MAIN_OPERATING, CARD_SETTLEMENT_ACCOUNT, "GBP", date,
        valuationInstant, net, seed, `card-statement-funding:${month}`, fundingAt);
      if (bookedAt > valuationInstant) fundedStatementMinor += net;
    }
    if (bookedAt > valuationInstant) continue;
    const account = caldermereDataset.accounts.find(({ id }) => id === CARD_SETTLEMENT_ACCOUNT)!;
    const eventId = addExternalEvent(state, account, date, bookedAt, `monthly-card-settlement:${month}`, "card-settlement", -net, seed);
    const relationshipId = `card-settlement-${month}`;
    const eventIndex = state.events.findIndex(({ id }) => id === eventId);
    state.events[eventIndex] = { ...state.events[eventIndex]!, relatedCardSettlementId: relationshipId };
    relationships.push({ id: relationshipId, settlementEventId: eventId, fundingAccountId: account.id, periodFrom: month, periodTo, currency: "GBP", includedCardTransactionIds: included.map(({ id }) => id), netAmountMinor: net });
  }
  return { relationships, fundedStatementMinor };
}

function deriveCashflowHistory(events: readonly CanonicalFinancialEvent[], postings: readonly CustomerAccountPosting[], positions: readonly BoundedAccountPosition[], from: IsoDate, to: IsoDate): CashflowDailyPoint[] {
  const eligible = new Set(caldermereDataset.accounts.filter(({ currency, status, accountType }) => currency === "GBP" && status === "active" && accountType !== "restricted").map(({ id }) => id));
  let balance = positions.filter(({ accountId }) => eligible.has(accountId)).reduce((sum, item) => sum + item.openingBookedBalanceMinor, 0);
  const eventById = new Map(events.map((event) => [event.id, event]));
  const postingById = new Map(postings.map((posting) => [posting.id, posting]));
  const postingsByDate = new Map<IsoDate, CustomerAccountPosting[]>();
  for (const posting of postings) if (eligible.has(posting.accountId)) (postingsByDate.get(posting.valueDate) ?? (postingsByDate.set(posting.valueDate, []), postingsByDate.get(posting.valueDate)!)).push(posting);
  return enumerateIsoDates(from, to).map((date) => {
    let externalIn = 0, externalOut = 0;
    const daily = postingsByDate.get(date) ?? [];
    for (const posting of daily) {
      balance += posting.amountMinor;
      const event = eventById.get(posting.eventId)!;
      const internalEligible = (event.classification === "internal-transfer") && event.postingIds.every((id) => { const leg = postingById.get(id); return leg ? eligible.has(leg.accountId) : false; });
      if (!internalEligible) posting.amountMinor >= 0 ? externalIn += posting.amountMinor : externalOut += -posting.amountMinor;
    }
    return { date, closingBalanceMinor: balance, externalInflowMinor: externalIn, externalOutflowMinor: externalOut };
  });
}

function deriveForecast(payments: readonly Payment[], today: IsoDate, forecastEnd: IsoDate, seed: number): ForecastMovement[] {
  const confirmed = payments.filter((payment) => payment.status === "scheduled" && payment.scheduledFor && payment.scheduledFor > today && payment.scheduledFor <= forecastEnd).map((payment) => ({ id: `forecast-${payment.id}`, date: payment.scheduledFor!, amountMinor: -payment.amountMinor, currency: "GBP" as const, classification: "confirmed-commitment" as const, relatedPaymentId: payment.id }));
  const estimates: ForecastMovement[] = [];
  for (let offset = 7; offset <= 90; offset += 7) {
    const date = addIsoDays(today, offset);
    estimates.push({ id: `forecast-receipt-${date}`, date, amountMinor: ruleLocalInteger(`${seed}|${date}|forecast-in`, 500_000, 4_000_000), currency: "GBP", classification: "estimated-receipt" });
    estimates.push({ id: `forecast-cost-${date}`, date, amountMinor: -ruleLocalInteger(`${seed}|${date}|forecast-out`, 250_000, 2_500_000), currency: "GBP", classification: "estimated-expenditure" });
  }
  return [...confirmed, ...estimates].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

function generateAdministrativeActivity(userIds: readonly string[], today: IsoDate, valuationInstant: string): AdministrativeActivity[] {
  const values: AdministrativeActivity[] = userIds.slice(0, 10).map((userId, index) => {
    const date = addIsoDays(today, -(index % 5));
    const hour = 8 + (index % 4);
    const loginAt = londonBusinessInstant(date, hour, 15);
    const occurredAt = loginAt <= valuationInstant ? loginAt : londonBusinessInstant(addIsoDays(date, -1), hour, 15);
    return { id: `admin-login-${userId}`, userId, kind: "login", occurredAt, status: "completed", description: "Signed in to Ledger Bank" };
  });
  values.push({ id: `admin-invitation-${today}`, kind: "invitation", occurredAt: londonBusinessInstant(addIsoDays(today, -2), 11, 0), status: "outstanding", description: "Invitation awaiting acceptance" });
  return values;
}

function buildIndexes(transactions: readonly Transaction[], postings: readonly CustomerAccountPosting[], events: readonly CanonicalFinancialEvent[]) {
  const transactionIdsByAccount: Record<string, string[]> = {}, postingIdsByAccount: Record<string, string[]> = {}, eventIdByPaymentId: Record<string, string> = {};
  for (const transaction of transactions) (transactionIdsByAccount[transaction.accountId] ??= []).push(transaction.id);
  for (const posting of postings) (postingIdsByAccount[posting.accountId] ??= []).push(posting.id);
  for (const event of events) if (event.relatedPaymentId) eventIdByPaymentId[event.relatedPaymentId] = event.id;
  return { transactionIdsByAccount, postingIdsByAccount, eventIdByPaymentId };
}

function cloneFinanceDataset(): FinanceDataset {
  return {
    businesses: caldermereDataset.businesses.map((item) => ({ ...item, legalEntityIds: [...item.legalEntityIds] })),
    legalEntities: caldermereDataset.legalEntities.map((item) => ({ ...item })),
    users: caldermereDataset.users.map((item) => ({ ...item, roleIds: [...item.roleIds], additionalAccessIds: [...item.additionalAccessIds] })),
    roles: caldermereDataset.roles.map((item) => ({ ...item, permissionIds: [...item.permissionIds] })),
    permissions: caldermereDataset.permissions.map((item) => ({ ...item })),
    accounts: caldermereDataset.accounts.map((item) => ({ ...item })), balances: [], transactions: [],
    counterparties: [...caldermereDataset.counterparties, ...BOUNDED_COUNTERPARTIES].map((item) => ({ ...item, roles: [...item.roles] })),
    beneficiaries: snapshotBeneficiaries.map((item) => ({ ...item })), payments: [], paymentApprovals: [],
    invoices: caldermereDataset.invoices.map((item) => ({ ...item })),
    expenseTeams: caldermereDataset.expenseTeams.map((item) => ({ ...item })),
    teamSpendingBudgets: caldermereDataset.teamSpendingBudgets.map((item) => ({ ...item })),
    expenseCardholders: caldermereDataset.expenseCardholders.map((item) => ({ ...item })),
    expenseCards: caldermereDataset.expenseCards.map((item) => ({ ...item })),
    cardSpendingLimits: caldermereDataset.cardSpendingLimits.map((item) => ({ ...item })),
    merchants: caldermereDataset.merchants.map((item) => ({ ...item })), cardTransactions: [], expenseRecords: [],
  };
}
function monthStarts(from: IsoDate, to: IsoDate): IsoDate[] { const values: IsoDate[] = []; let cursor = `${from.slice(0, 7)}-01`; while (cursor <= to) { values.push(cursor); cursor = addIsoMonths(cursor, 1); } return values; }
function compareEvent(a: CanonicalFinancialEvent, b: CanonicalFinancialEvent) { return a.businessDate.localeCompare(b.businessDate) || a.id.localeCompare(b.id); }
function comparePosting(a: CustomerAccountPosting, b: CustomerAccountPosting) { return a.bookedAt.localeCompare(b.bookedAt) || a.id.localeCompare(b.id); }
