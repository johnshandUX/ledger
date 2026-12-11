import { describe, expect, it } from "vitest";
import {
  createCaldermereBoundedSnapshot,
  getEligibleCashAccounts,
  getEligibleCashPositionMinor,
  type FinanceDataset,
} from "@johnshandux/ledger-synthetic-finance";
import { initialReportConfiguration, type ReportConfiguration } from "../reporting/configuration";
import { generateOneOffReport } from "../reporting/operations";
import { queryTransactionsForReport, reportQueryFromConfiguration } from "../reporting/query";
import { createReportingState, reportingReducer } from "../reporting/state";
import { selectEffectiveAccounts, selectEffectiveBookedBalances, selectEffectivePayments, selectEffectiveTransactions, selectSessionTransactions } from "../state/effective-state";
import { bankEphemeralReducer, createBankEphemeralState, type BankEphemeralState } from "../state/ephemeral-state";
import { createCashflowChartData, type CashflowChartData } from "./cashflow";
import { BANK_BUSINESS_ID, createBankDemoTemporalContext } from "./environment";
import { MORGAN_BUSINESS_ID } from "./organisations";
import { PAYMENTS_V2_ACTING_USER_ID, submitPaymentInstruction } from "./payment-operations";
import { getBookedCalendarDate } from "./transactions";

const reference = "2030-06-30T23:30:00.000Z";
const context = createBankDemoTemporalContext(reference);
const snapshot = createCaldermereBoundedSnapshot(context);
const baseline = snapshot.finance;
const sourceAccountId = "account-main-operating";
const amountMinor = 12_345;
const initial = createBankEphemeralState(baseline);
const configuration: ReportConfiguration = {
  ...initialReportConfiguration,
  selectedAccountIds: [sourceAccountId],
  period: { kind: "custom", from: context.businessDate, to: context.businessDate },
  direction: "outgoing",
  filters: { minimumAmount: "123.45", maximumAmount: "123.45", currency: "GBP" },
};

function book(state: BankEphemeralState, id: string, organisationId = BANK_BUSINESS_ID, temporalContext = context) {
  return bankEphemeralReducer(state, {
    type: "execute-immediate-payment",
    command: { id, sourceAccountId, beneficiaryId: "beneficiary-apex-steel", amountMinor, currency: "GBP", reference: `REPORT-${id}` },
    context: { organisationId, temporalContext, actingUserId: PAYMENTS_V2_ACTING_USER_ID },
  });
}

function effectiveData({ baseline, overlay }: BankEphemeralState) {
  return {
    accounts: selectEffectiveAccounts({ baseline: baseline.accounts, overlay: overlay.accounts }),
    counterparties: baseline.counterparties,
    payments: selectEffectivePayments({ baseline: baseline.payments, overlay: overlay.payments }),
    transactions: selectEffectiveTransactions({ baseline: baseline.transactions, overlay: overlay.transactions }),
    sessionTransactionIds: overlay.transactions.createdOrder,
  };
}

function projectCashflow(state: BankEphemeralState) {
  const { accounts, payments } = effectiveData(state);
  const dataset = {
    ...state.baseline, accounts, payments, balances: selectEffectiveBookedBalances(state),
  } as unknown as FinanceDataset;
  const chart = createCashflowChartData(dataset, baseline, snapshot, selectSessionTransactions(state.overlay.transactions));
  expect(chart.historical.at(-1)?.closingBalanceMinor).toBe(getEligibleCashPositionMinor(dataset, BANK_BUSINESS_ID));
  return chart;
}

function lowest(chart: CashflowChartData) {
  return chart.forecast.reduce((minimum, day) => day.closingBalanceMinor < minimum.closingBalanceMinor ? day : minimum);
}

describe("payment loop downstream projections", () => {
  it("applies one or two eligible debits to the valuation day and shifts the forecast without changing future movements", () => {
    const original = structuredClone(snapshot);
    const first = book(initial, "first");
    const second = book(first, "second");
    expect(book(second, "first")).toBe(second);
    expect(selectSessionTransactions(second.overlay.transactions)).toHaveLength(2);
    const before = projectCashflow(initial);
    expect(before.forecastSummary.confirmedOutflowsMinor).toBeGreaterThan(0);
    expect(before.forecastSummary.estimatedOutflowsMinor).toBeGreaterThan(0);
    for (const [state, paymentCount] of [[first, 1], [second, 2]] as const) {
      const after = projectCashflow(state);
      const debit = amountMinor * paymentCount;
      const bookingDay = after.historical.at(-1)!;
      const baselineDay = snapshot.cashflowHistory.at(-1)!;
      expect(bookingDay.date).toBe("2030-07-01");
      expect(after.historical.slice(0, -1)).toEqual(before.historical.slice(0, -1));
      expect(bookingDay.closingBalanceMinor).toBe(baselineDay.closingBalanceMinor - debit);
      expect(bookingDay.movements).toEqual([
        ...(baselineDay.externalInflowMinor ? [expect.objectContaining({ direction: "inflow", amountMinor: baselineDay.externalInflowMinor, classification: "actual" })] : []),
        expect.objectContaining({ direction: "outflow", amountMinor: -baselineDay.externalOutflowMinor - debit, classification: "actual" }),
      ]);
      expect(after.forecast[0]?.openingBalanceMinor).toBe(bookingDay.closingBalanceMinor);
      expect(after.forecastSummary).toEqual(before.forecastSummary);
      expect(after.forecast).toEqual(before.forecast.map(day => ({
        ...day,
        openingBalanceMinor: day.openingBalanceMinor - debit,
        closingBalanceMinor: day.closingBalanceMinor - debit,
        lowerIllustrativeMinor: day.lowerIllustrativeMinor - debit,
        upperIllustrativeMinor: day.upperIllustrativeMinor - debit,
      })));
      expect(lowest(after).date).toBe(lowest(before).date);
      expect(lowest(after).closingBalanceMinor).toBe(lowest(before).closingBalanceMinor - debit);
    }
    expect(snapshot).toEqual(original);
  });

  it("excludes a booked debit when its account falls outside the effective cash scope", () => {
    const restrictSource = (state: BankEphemeralState) => bankEphemeralReducer(state, {
      type: "apply-overlay-delta",
      delta: { collection: "accounts", change: { kind: "update", id: sourceAccountId, changes: { status: "restricted" } } },
    });
    const withoutDebit = restrictSource(initial);
    const withDebit = restrictSource(book(initial, "then-restricted"));
    const accounts = effectiveData(withDebit).accounts;
    expect(getEligibleCashAccounts({ ...baseline, accounts: [...accounts] }, BANK_BUSINESS_ID).map(({ id }) => id)).not.toContain(sourceAccountId);
    expect(selectSessionTransactions(withDebit.overlay.transactions)).toHaveLength(1);
    expect(projectCashflow(withDebit)).toEqual(projectCashflow(withoutDebit));
  });

  it("keeps processing and scheduled instructions unbooked and denies execution under the alternate organisation", () => {
    for (const execution of [{ kind: "immediate" }, { kind: "scheduled", date: "2030-07-02" }] as const) {
      const submitted = submitPaymentInstruction({
        id: `instruction-${execution.kind}`, sourceAccountId, businessId: BANK_BUSINESS_ID,
        actingUserId: PAYMENTS_V2_ACTING_USER_ID, currency: "GBP", amountMinor, reference: "INSTRUCTION",
        recipient: { kind: "existing", beneficiaryId: "beneficiary-apex-steel" }, execution,
      }, {
        baseline, accounts: baseline.accounts, balances: baseline.balances,
        beneficiaries: baseline.beneficiaries, payments: baseline.payments, users: baseline.users,
      }, reference);
      expect(submitted).toMatchObject({ ok: true, payment: { status: execution.kind === "immediate" ? "processing" : "scheduled" } });
      if (!submitted.ok) throw new Error("Instruction should be valid");
      const state = bankEphemeralReducer(initial, { type: "apply-overlay-deltas", deltas: submitted.deltas });
      expect(projectCashflow(state).historical).toEqual(projectCashflow(initial).historical);
    }
    const rejected = book(initial, "morgan", MORGAN_BUSINESS_ID);
    expect(rejected.overlay).toBe(initial.overlay);
    expect(projectCashflow(rejected)).toEqual(projectCashflow(initial));
  });

  it("uses the same London-date rows for preview and export while retaining each prior report snapshot", () => {
    const query = reportQueryFromConfiguration(configuration, BANK_BUSINESS_ID, { from: context.businessDate, to: context.businessDate });
    let sequence = 0;
    const report = (state: BankEphemeralState) => generateOneOffReport(effectiveData(state), configuration, BANK_BUSINESS_ID, {
      now: new Date("2030-07-02T08:00:00.000Z"), referenceDate: context.businessDate,
      nextId: kind => `${kind}-${++sequence}`,
    });
    const baselineReport = report(initial);
    const retained = structuredClone(baselineReport.output);
    const first = book(initial, "first");
    const firstReport = report(first);
    const retainedFirst = structuredClone(firstReport.output);
    const second = book(book(first, "second"), "second");
    const outputs = [baselineReport, firstReport, report(second)];
    const states = [initial, first, second];
    const reportHistory = outputs.reduce((state, output) => reportingReducer(state, { type: "report-generated", ...output }), createReportingState());
    const baselineCount = outputs[0]!.output.recordCount;
    for (const [index, state] of states.entries()) {
      const output = outputs[index]!.output;
      const preview = queryTransactionsForReport(effectiveData(state), query);
      expect(output.rows).toEqual(preview.rows);
      expect(output.recordCount).toBe(baselineCount + index);
      expect(output.serializedCsv.split("\r\n").filter(line => line.includes(",REPORT-"))).toHaveLength(index);
      if (index > 0) expect(preview.coverage.observedRangesByAccount[sourceAccountId]?.to).toBe("2030-07-01");
    }
    const editedDataset = effectiveData(second);
    const [firstRow, secondRow] = outputs[2]!.output.rows;
    expect(firstRow).toMatchObject({ transactionId: "transaction-immediate-second", transactionDate: "2030-07-01", bookedAt: expect.stringMatching(/^2030-06-30T23:30:/), paymentReference: "REPORT-second", direction: "debit", currency: "GBP", amountMinor });
    expect(secondRow?.transactionId).toBe("transaction-immediate-first");
    expect(outputs[2]!.output.serializedCsv).toContain("2030-07-01,Main Operating Account,90000001,GBP,Apex Steelworks,Apex Steelworks Ltd,REPORT-second,Outgoing,123.45");
    for (const alternate of [
      { direction: "incoming" as const },
      { currency: "EUR" },
      { selectedAccountIds: ["account-supplier-payments"] },
      { period: { from: "2030-06-30", to: "2030-06-30" } },
      { minimumAmountMinor: amountMinor + 1, maximumAmountMinor: undefined },
      { maximumAmountMinor: amountMinor - 1, minimumAmountMinor: undefined },
    ]) {
      expect(queryTransactionsForReport(editedDataset, { ...query, ...alternate }).rows.some(row => row.paymentReference?.startsWith("REPORT-"))).toBe(false);
    }
    expect(reportHistory.outputs.at(-1)).toEqual(retained);
    expect(reportHistory.outputs[1]).toEqual(retainedFirst);
    expect(createReportingState().outputs).toEqual([]);
    const other = createBankEphemeralState(baseline);
    expect(queryTransactionsForReport(effectiveData(other), query).rows).toEqual(outputs[0]!.output.rows);
  });

  it.each([
    ["2030-03-31T00:59:59.000Z", "2030-03-31"],
    ["2030-03-31T01:00:00.000Z", "2030-03-31"],
    ["2030-10-27T00:30:00.000Z", "2030-10-27"],
    ["2030-10-27T01:30:00.000Z", "2030-10-27"],
    ["2030-12-31T23:59:59.999Z", "2030-12-31"],
    ["2031-01-01T00:00:00.000Z", "2031-01-01"],
  ])("aligns booking, completion and report dates at %s", (instant, businessDate) => {
    const temporalContext = createBankDemoTemporalContext(instant);
    const boundary = createCaldermereBoundedSnapshot(temporalContext);
    const base = createBankEphemeralState(boundary.finance);
    const first = book(base, "z-first", BANK_BUSINESS_ID, temporalContext);
    const second = book(first, "a-second", BANK_BUSINESS_ID, temporalContext);
    const transactions = selectSessionTransactions(second.overlay.transactions);
    expect(transactions.map(transaction => getBookedCalendarDate(transaction.bookedAt))).toEqual([businessDate, businessDate]);
    expect(transactions.map(({ valueDate }) => valueDate)).toEqual([businessDate, businessDate]);
    expect(Object.values(second.overlay.payments.created).map(({ completedAt }) => completedAt)).toEqual(transactions.map(({ bookedAt }) => bookedAt));
    const dataset = { ...boundary.finance, balances: [...selectEffectiveBookedBalances(second)] };
    const chart = createCashflowChartData(dataset, boundary.finance, boundary, transactions);
    expect(chart.historical.at(-1)?.date).toBe(businessDate);
    expect(chart.historical.at(-1)?.closingBalanceMinor).toBe(boundary.cashflowHistory.at(-1)!.closingBalanceMinor - 2 * amountMinor);
    const rows = queryTransactionsForReport(effectiveData(second), reportQueryFromConfiguration(configuration, BANK_BUSINESS_ID, {
      from: businessDate, to: businessDate,
    })).rows.filter(row => row.paymentReference?.startsWith("REPORT-"));
    expect(rows.map(({ transactionId, transactionDate }) => [transactionId, transactionDate])).toEqual([
      ["transaction-immediate-a-second", businessDate], ["transaction-immediate-z-first", businessDate],
    ]);
  });
});
