import { describe, expect, it } from "vitest";
import { createDemoTemporalContext, calendarDateInTimeZone } from "../temporal/index.js";
import { createCaldermereBoundedSnapshot } from "./bounded.js";
import { validateCaldermereBoundedSnapshot } from "./bounded-validation.js";
import { addIsoDays, addIsoMonths } from "./calendar.js";

function context(referenceInstant: string, seed = 1042) {
  const date = calendarDateInTimeZone(referenceInstant);
  const historyStart = addIsoDays(addIsoMonths(date, -12), 1);
  const forecastEnd = addIsoDays(date, 90);
  return createDemoTemporalContext({
    referenceInstant,
    seed,
    generatorVersion: "caldermere-bounded-snapshot-v1",
    financialValuation: { mode: "context-reference" },
    generationConfig: {
      historyStart,
      historyEnd: date,
      forecastEnd,
      calendarVersion: "england-wales-2019-2037-v1",
      activityPolicyVersion: "bounded-v1",
    },
  });
}

describe("bounded full-estate snapshot", () => {
  it("covers all 30 accounts with exactly the two approved empty histories", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    const covered = new Set(snapshot.finance.transactions.map(({ accountId }) => accountId));
    expect(snapshot.finance.accounts).toHaveLength(30);
    expect(covered).toHaveLength(28);
    expect(covered.has("account-historical-plant")).toBe(false);
    expect(covered.has("account-equipment-replacement")).toBe(false);
    expect(snapshot.finance.payments.length).toBeGreaterThanOrEqual(1_000);
    expect(snapshot.finance.cardTransactions.length).toBeGreaterThanOrEqual(2_000);
    expect(snapshot.finance.transactions.filter(({ direction }) => direction === "credit").every(({ counterpartyId, description }) => description.includes("transfer") || description.includes("interest") || Boolean(counterpartyId))).toBe(true);
    expect(validateCaldermereBoundedSnapshot(snapshot)).toEqual({ valid: true, issues: [] });
  });

  it("reconciles every controlled boundary and every intermediate balance", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    for (const position of snapshot.positions) {
      const movement = snapshot.postings.filter(({ accountId }) => accountId === position.accountId).reduce((sum, { amountMinor }) => sum + amountMinor, 0);
      expect(position.openingBookedBalanceMinor + movement).toBe(position.closingBookedBalanceMinor);
      expect(position.minimumIntermediateBalanceMinor).toBeGreaterThanOrEqual(0);
    }
  });

  it("links completed payments to matching booked debit postings and does not book outstanding payments", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    const events = new Map(snapshot.events.map((item) => [item.id, item]));
    const postings = new Map(snapshot.postings.map((item) => [item.eventId, item]));
    const transactions = new Map(snapshot.finance.transactions.map((item) => [item.id, item]));
    const beneficiaries = new Map(snapshot.finance.beneficiaries.map((item) => [item.id, item]));
    const accounts = new Map(snapshot.finance.accounts.map((item) => [item.id, item]));
    const mismatches = snapshot.finance.payments.filter((payment) => {
      const eventId = snapshot.indexes.eventIdByPaymentId[payment.id];
      if (payment.status !== "completed") return eventId !== undefined;
      const event = events.get(eventId!);
      const posting = postings.get(eventId!);
      const transaction = posting && transactions.get(posting.id);
      const beneficiary = beneficiaries.get(payment.beneficiaryId);
      const source = accounts.get(payment.sourceAccountId);
      return !event?.relatedCounterpartyId || !posting || !transaction ||
        posting.accountId !== payment.sourceAccountId || posting.currency !== payment.currency ||
        posting.amountMinor !== -payment.amountMinor || payment.completedAt !== posting.bookedAt ||
        transaction.counterpartyId !== event.relatedCounterpartyId || beneficiary?.counterpartyId !== event.relatedCounterpartyId ||
        source?.status !== "active" || source.accountType !== "current" || source.currency !== "GBP" ||
        !source.sortCode || !source.accountNumber;
    });
    expect(snapshot.finance.payments.some(({ status }) => status === "completed")).toBe(true);
    expect(mismatches).toEqual([]);
    const awaiting = snapshot.finance.payments.filter(({ status }) => status === "awaiting-approval");
    expect(awaiting.length).toBeGreaterThan(0);
    expect(awaiting.every((payment) => snapshot.finance.paymentApprovals.some((approval) => approval.paymentId === payment.id && approval.status === "pending"))).toBe(true);
  });

  it("rejects incompatible declared generator policy versions", () => {
    const incompatible = { ...context("2026-11-27T12:00:00Z"), generatorVersion: "another-version" };
    expect(() => createCaldermereBoundedSnapshot(incompatible)).toThrow(/generator version/);
  });

  it("rejects a deliberately mismatched completed-payment projection", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    const completedIndex = snapshot.finance.payments.findIndex(({ status }) => status === "completed");
    const payments = snapshot.finance.payments.map((payment, index) => index === completedIndex ? { ...payment, amountMinor: payment.amountMinor + 1 } : payment);
    const malformed = { ...snapshot, finance: { ...snapshot.finance, payments } };
    const validation = validateCaldermereBoundedSnapshot(malformed);
    expect(validation.valid).toBe(false);
    expect(validation.issues.some((issue) => issue.includes("does not reconcile"))).toBe(true);
  });

  it("retires the out-of-purpose Expense Cards invoice and keeps a canonical supplier payment pair", () => {
    const { finance } = createCaldermereBoundedSnapshot(context("2026-12-07T12:00:00Z"));
    expect(finance.payments.some(({ id }) => id === "payment-04xp60m19d3wr")).toBe(false);
    expect(finance.transactions.some(({ id }) => id === "posting-17catzhodqgr9")).toBe(false);
    const payment = finance.payments.find(({ id }) => id === "payment-2bsm3y68fxd7r");
    expect(payment).toMatchObject({ sourceAccountId: "account-supplier-payments", amountMinor: 951_269, beneficiaryId: "beneficiary-north-coast-chemicals" });
    expect(finance.transactions.find(({ id }) => id === "posting-0h8jakddzbt97")).toMatchObject({
      paymentId: payment!.id, counterpartyId: "counterparty-north-coast-chemicals", amountMinor: 951_269, direction: "debit",
    });
  });

  it.each(["2026-12-08T12:00:00Z", "2028-12-08T12:00:00Z"])("keeps settlement and reserve histories purpose-specific at %s", (instant) => {
    const snapshot = createCaldermereBoundedSnapshot(context(instant));
    const events = new Map(snapshot.events.map(event => [event.id, event]));
    const postings = new Map(snapshot.postings.map(posting => [posting.id, posting]));
    const transfers = new Map(snapshot.transfers.map(transfer => [transfer.id, transfer]));
    const cardAccount = "account-expense-cards";
    const cardHistory = snapshot.postings.filter(posting => posting.accountId === cardAccount);
    const funding = cardHistory.filter(posting => posting.role === "destination");
    expect(funding.length).toBeGreaterThanOrEqual(10);
    expect(cardHistory.length).toBe(funding.length + snapshot.cardSettlements.length);
    for (const posting of cardHistory) {
      const event = events.get(posting.eventId)!;
      if (event.classification === "card-settlement") {
        const settlement = snapshot.cardSettlements.find(item => item.settlementEventId === event.id)!;
        expect(posting.amountMinor).toBe(-settlement.netAmountMinor);
        const payment = funding.find(item => events.get(item.eventId)?.activityRuleId === `card-statement-funding:${settlement.periodFrom}`);
        expect(payment?.amountMinor).toBe(settlement.netAmountMinor);
        expect(payment!.bookedAt < posting.bookedAt).toBe(true);
      } else {
        expect(event.classification).toBe("internal-transfer");
        const relationship = transfers.get(event.relatedTransferId!)!;
        expect(relationship.destinationPostingId).toBe(posting.id);
        expect(postings.get(relationship.sourcePostingId)).toMatchObject({
          accountId: "account-main-operating", amountMinor: -posting.amountMinor, eventId: event.id, bookedAt: posting.bookedAt,
        });
      }
    }

    for (const reserve of ["account-instant-access-reserve", "account-working-capital-reserve", "account-strategic-liquidity"]) {
      const history = snapshot.postings.filter(posting => posting.accountId === reserve);
      expect(history.length).toBeGreaterThanOrEqual(3);
      expect(history.some(posting => posting.role === "destination")).toBe(true);
      if (reserve !== "account-working-capital-reserve") expect(history.some(posting => posting.role === "source")).toBe(true);
      for (const posting of history) {
        const event = events.get(posting.eventId)!;
        expect(event.classification).toBe("internal-transfer");
        const relationship = transfers.get(event.relatedTransferId!)!;
        const paired = posting.role === "source" ? relationship.destinationPostingId : relationship.sourcePostingId;
        expect(postings.get(paired)).toMatchObject({ accountId: "account-main-operating", amountMinor: -posting.amountMinor, eventId: event.id });
      }
    }
    expect(validateCaldermereBoundedSnapshot(snapshot)).toEqual({ valid: true, issues: [] });
  });

  it("uses purpose-specific external movements on specialist accounts", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-12-08T12:00:00Z"));
    const movements = snapshot.finance.transactions;
    const outgoingOnly = ["account-monthly-payroll", "account-payroll-tax-benefits", "account-vat", "account-corporation-tax",
      "account-capital-expenditure", "account-insurance-rates", "account-merchant-refunds"];
    const incomingOnly = ["account-usd-receipts", "account-usd-export-settlement", "account-eur-receipts"];
    for (const [accounts, direction] of [[outgoingOnly, "debit"], [incomingOnly, "credit"]] as const) {
      for (const account of accounts) {
        const external = movements.filter(item => item.accountId === account && item.counterpartyId);
        expect(external.length).toBeGreaterThan(0);
        expect(external.every(item => item.direction === direction)).toBe(true);
      }
    }
    expect(movements.filter(item => item.accountId === "account-merchant-refunds" && item.direction === "debit")
      .every(item => item.description === "Customer refund payment")).toBe(true);
    expect(movements.filter(item => item.accountId === "account-restricted-project" && item.direction === "credit")
      .every(item => item.counterpartyId === "counterparty-regional-innovation-grant")).toBe(true);
  });

  it("varies card volume and amounts while retaining supported payment states", () => {
    const { finance } = createCaldermereBoundedSnapshot(context("2026-12-07T12:00:00Z"));
    const counts = new Map<string, number>();
    for (const card of finance.cardTransactions) {
      const date = card.transactedAt.slice(0, 10);
      counts.set(date, (counts.get(date) ?? 0) + 1);
    }
    expect(new Set(counts.values()).size).toBeGreaterThan(5);
    const outstanding = finance.payments.filter(({ status }) => status !== "completed");
    expect(new Set(outstanding.map(({ status }) => status)).size).toBe(6);
    expect(new Set(outstanding.map(({ amountMinor }) => amountMinor)).size).toBe(outstanding.length);
  });

  it.each(["mismatched beneficiary", "missing beneficiary counterparty", "missing transaction counterparty"])("rejects a %s", (defect) => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-12-07T12:00:00Z"));
    const payment = snapshot.finance.payments.find(({ status }) => status === "completed")!;
    const beneficiary = snapshot.finance.beneficiaries.find(({ id }) => id === payment.beneficiaryId)!;
    const replacement = snapshot.finance.beneficiaries.find(({ counterpartyId, currency }) =>
      counterpartyId && counterpartyId !== beneficiary.counterpartyId && currency === payment.currency)!;
    const finance = {
      ...snapshot.finance,
      payments: snapshot.finance.payments.map((item) => item.id === payment.id && defect === "mismatched beneficiary" ? { ...item, beneficiaryId: replacement.id } : item),
      beneficiaries: snapshot.finance.beneficiaries.map((item) => item.id === beneficiary.id && defect === "missing beneficiary counterparty" ? { ...item, counterpartyId: undefined } : item),
      transactions: snapshot.finance.transactions.map((item) => item.paymentId === payment.id && defect === "missing transaction counterparty" ? { ...item, counterpartyId: undefined } : item),
    };
    expect(validateCaldermereBoundedSnapshot({ ...snapshot, finance }).issues).toContain(
      `Completed payment ${payment.id} has a missing or inconsistent recipient relationship.`,
    );
  });

  it.each([
    ["12:00:00", false],
    ["16:59:59", false],
    ["17:00:00", true],
    ["17:00:01", true],
  ])("books leap-day aggregate settlement only from its inclusive cutoff at %s", (time, expected) => {
    const snapshot = createCaldermereBoundedSnapshot(context(`2028-02-29T${time}Z`));
    const settlement = snapshot.cardSettlements.find(({ periodTo }) => periodTo === "2028-02-29");
    expect(Boolean(settlement)).toBe(expected);
    const booked = snapshot.postings.find(({ eventId }) => eventId === settlement?.settlementEventId);
    expect(booked?.amountMinor).toBe(settlement && -settlement.netAmountMinor);
    const eligible = new Set(snapshot.finance.accounts.filter(({ currency, status, accountType }) =>
      currency === "GBP" && status === "active" && accountType !== "restricted").map(({ id }) => id));
    expect(snapshot.cashflowHistory.at(-1)?.closingBalanceMinor).toBe(snapshot.positions
      .filter(({ accountId }) => eligible.has(accountId)).reduce((total, position) => total + position.closingBookedBalanceMinor, 0));
    expect(validateCaldermereBoundedSnapshot(snapshot)).toEqual({ valid: true, issues: [] });
  });

  it("holds booked card statement funding until payout and reduces Cashflow by exactly the settlement", () => {
    const funded = createCaldermereBoundedSnapshot(context("2028-02-29T16:59:59Z"));
    const paid = createCaldermereBoundedSnapshot(context("2028-02-29T17:00:00Z"));
    const settlement = paid.cardSettlements.find(item => item.periodTo === "2028-02-29")!;
    const cardPosition = (snapshot: typeof funded) => snapshot.positions.find(item => item.accountId === "account-expense-cards")!;
    expect(cardPosition(funded).openingBookedBalanceMinor).toBe(cardPosition(paid).openingBookedBalanceMinor);
    expect(cardPosition(funded).closingBookedBalanceMinor - cardPosition(paid).closingBookedBalanceMinor).toBe(settlement.netAmountMinor);
    expect(funded.cashflowHistory.at(-1)!.closingBalanceMinor - paid.cashflowHistory.at(-1)!.closingBalanceMinor).toBe(settlement.netAmountMinor);
  });

  it("pairs internal transfers and reconciles exact-rational cross-currency legs", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    for (const relationship of snapshot.transfers) {
      const source = snapshot.postings.find(({ id }) => id === relationship.sourcePostingId)!;
      const destination = snapshot.postings.find(({ id }) => id === relationship.destinationPostingId)!;
      expect(source.amountMinor).toBe(-relationship.sourceAmountMinor);
      expect(destination.amountMinor).toBe(relationship.destinationAmountMinor);
      if (relationship.rateNumerator && relationship.rateDenominator) {
        const expected = Number((BigInt(relationship.sourceAmountMinor) * BigInt(relationship.rateNumerator) + BigInt(relationship.rateDenominator / 2)) / BigInt(relationship.rateDenominator));
        expect(relationship.destinationAmountMinor).toBe(expected);
      } else expect(source.amountMinor + destination.amountMinor).toBe(0);
    }
  });

  it("settles each settled card transaction at most once without double-counting expense records", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    const included = snapshot.cardSettlements.flatMap(({ includedCardTransactionIds }) => includedCardTransactionIds);
    expect(new Set(included).size).toBe(included.length);
    for (const settlement of snapshot.cardSettlements) {
      const posting = snapshot.postings.find(({ eventId }) => eventId === settlement.settlementEventId)!;
      expect(posting.amountMinor).toBe(-settlement.netAmountMinor);
      const includedTransactions = settlement.includedCardTransactionIds.map((id) => snapshot.finance.cardTransactions.find((transaction) => transaction.id === id)!);
      expect(includedTransactions.reduce((sum, transaction) => sum + (transaction.type === "refund" ? -transaction.amountMinor : transaction.amountMinor), 0)).toBe(settlement.netAmountMinor);
    }
    expect(snapshot.finance.expenseRecords).toHaveLength(snapshot.finance.cardTransactions.length);
  });

  it("rejects a card settlement whose net does not match its included transactions", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    const malformed = { ...snapshot, cardSettlements: snapshot.cardSettlements.map((settlement, index) => index === 0 ? { ...settlement, netAmountMinor: settlement.netAmountMinor + 1 } : settlement) };
    expect(validateCaldermereBoundedSnapshot(malformed).issues.some((issue) => issue.includes("net amount"))).toBe(true);
  });

  it("joins historical cashflow to eligible current balances and keeps commitments distinct", () => {
    const snapshot = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    const eligible = new Set(snapshot.finance.accounts.filter(({ currency, status, accountType }) => currency === "GBP" && status === "active" && accountType !== "restricted").map(({ id }) => id));
    const expected = snapshot.positions.filter(({ accountId }) => eligible.has(accountId)).reduce((sum, { closingBookedBalanceMinor }) => sum + closingBookedBalanceMinor, 0);
    expect(snapshot.cashflowHistory.at(-1)?.closingBalanceMinor).toBe(expected);
    expect(snapshot.cashflowForecast.some(({ classification }) => classification === "confirmed-commitment")).toBe(true);
    expect(snapshot.cashflowForecast.some(({ classification }) => classification === "estimated-receipt")).toBe(true);
  });

  it("is reproducible and bounded across distant reference dates", () => {
    const present = createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"));
    expect(createCaldermereBoundedSnapshot(context("2026-11-27T12:00:00Z"))).toEqual(present);
    const future = createCaldermereBoundedSnapshot(context("2034-11-27T12:00:00Z"));
    expect(future.finance.transactions.length / present.finance.transactions.length).toBeGreaterThan(.9);
    expect(future.finance.transactions.length / present.finance.transactions.length).toBeLessThan(1.1);
    expect(future.historyStart).toBe("2033-11-28");
    expect(future.finance.transactions.every(({ bookedAt }) => bookedAt <= future.referenceInstant)).toBe(true);
  });

  it.each([
    "2026-12-07T12:00:00Z",
    "2028-02-29T12:00:00Z",
    "2029-03-25T00:59:59Z",
    "2029-03-25T01:00:00Z",
    "2029-07-01T22:59:59Z",
    "2029-07-01T23:00:00Z",
    "2029-10-28T00:59:59Z",
    "2029-10-28T01:00:00Z",
    "2037-12-31T12:00:00Z",
    "2082-12-07T12:00:00Z",
    "2029-03-25T12:00:00Z",
    "2029-10-28T12:00:00Z",
    "2030-12-31T12:00:00Z",
    "2031-01-04T12:00:00Z",
  ])("remains fresh and reconciled at %s", (instant) => {
    const snapshot = createCaldermereBoundedSnapshot(context(instant));
    expect(validateCaldermereBoundedSnapshot(snapshot)).toEqual({ valid: true, issues: [] });
    expect(snapshot.cashflowHistory.length).toBeGreaterThanOrEqual(365);
    expect(snapshot.cashflowHistory.length).toBeLessThanOrEqual(366);
    expect(snapshot.administrativeActivity.every(({ occurredAt }) => occurredAt <= snapshot.referenceInstant)).toBe(true);
    expect(snapshot.finance.payments.some(({ status }) => status === "scheduled")).toBe(true);
    expect(snapshot.positions.every(({ minimumIntermediateBalanceMinor }) => minimumIntermediateBalanceMinor >= 0)).toBe(true);
  });
});
