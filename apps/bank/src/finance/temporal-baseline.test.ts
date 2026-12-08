import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createCashPositionHistory,
  createCashflowForecast,
  getExpenseOrganisationSummary,
} from "@johnshandux/ledger-synthetic-finance";
import {
  BANK_BUSINESS_ID,
  BANK_FINANCE_AS_OF,
  bankFinanceEnvironment,
  createBankDemoTemporalContext,
} from "./environment";

const hash = (value: unknown) => createHash("sha256")
  .update(JSON.stringify(value))
  .digest("hex");

describe("Phase 1 legacy financial compatibility", () => {
  it("keeps the generated financial collections byte-for-byte stable", () => {
    expect(BANK_FINANCE_AS_OF).toBe("2026-10-07T09:00:00Z");
    expect(bankFinanceEnvironment.accounts).toHaveLength(30);
    expect(bankFinanceEnvironment.balances).toHaveLength(30);
    expect(bankFinanceEnvironment.transactions).toHaveLength(1_200);
    expect(bankFinanceEnvironment.payments).toHaveLength(200);
    expect(bankFinanceEnvironment.cardTransactions).toHaveLength(300);
    expect(bankFinanceEnvironment.expenseRecords).toHaveLength(271);
    expect(hash(bankFinanceEnvironment.accounts)).toBe("4ce252793417455f04617b121606df885949f90010ae6152501cdaf0c7594b09");
    expect(hash(bankFinanceEnvironment.balances)).toBe("b0b87a65acd2ff8f9a1e82a4e28df6a21fce805156af663aa78ddf3bffc35272");
    expect(hash(bankFinanceEnvironment.transactions)).toBe("e6e4d02ad8c3f96616ef6202cab1588e84966b345ba2677cdcce132035faa105");
    expect(hash(bankFinanceEnvironment.payments)).toBe("6073e9c49d8fa6d26d0fdc64a3928b5d52771d15f264590ab00ff53a7d313f07");
  });

  it("preserves payment statuses and scheduled dates", () => {
    const statusCounts = Object.fromEntries(
      [...bankFinanceEnvironment.payments.reduce((counts, payment) => {
        counts.set(payment.status, (counts.get(payment.status) ?? 0) + 1);
        return counts;
      }, new Map<string, number>())],
    );
    expect(statusCounts).toEqual({
      "awaiting-approval": 4,
      scheduled: 5,
      processing: 3,
      failed: 2,
      completed: 170,
      cancelled: 13,
      draft: 3,
    });
    expect(bankFinanceEnvironment.payments
      .filter(({ status }) => status === "scheduled")
      .map(({ id, scheduledFor }) => [id, scheduledFor]))
      .toEqual([
        ["payment-scheduled-01", "2026-10-08"],
        ["payment-scheduled-02", "2026-10-09"],
        ["payment-scheduled-03", "2026-10-30"],
        ["payment-scheduled-04", "2026-10-22"],
        ["payment-scheduled-05", "2026-10-12"],
      ]);
  });

  it("preserves expense and Cashflow results", () => {
    expect(getExpenseOrganisationSummary(bankFinanceEnvironment, {
      businessId: BANK_BUSINESS_ID,
      from: "2026-10-01",
      to: "2026-10-31",
      currency: "GBP",
    })).toEqual({
      currency: "GBP",
      settledSpendingMinor: 4_047_650,
      pendingSpendingMinor: 403_000,
      activeCardCount: 29,
      physicalCardCount: 8,
      virtualCardCount: 25,
      cardholderCount: 28,
      totalMonthlyTeamBudgetsMinor: 6_000_000,
      attention: { missingReceipts: 16, pendingReview: 45, unreconciled: 59, automaticallyMatched: 40 },
    });
    const history = createCashPositionHistory(bankFinanceEnvironment, BANK_BUSINESS_ID);
    const forecast = createCashflowForecast(bankFinanceEnvironment, BANK_BUSINESS_ID, history);
    expect([history.length, history[0]?.date, history.at(-1)?.date, history.at(-1)?.closingBalanceMinor])
      .toEqual([91, "2026-07-09", "2026-10-07", 837_512_157]);
    expect([forecast.days.length, forecast.days[0]?.date, forecast.days.at(-1)?.date, forecast.days.at(-1)?.closingProjectedCashPositionMinor])
      .toEqual([30, "2026-10-08", "2026-11-06", 841_531_390]);
  });

  it("uses the live application reference for the active financial valuation", () => {
    const context = createBankDemoTemporalContext("2030-06-01T11:00:00Z");
    expect(context.referenceInstant).toBe("2030-06-01T11:00:00.000Z");
    expect(context.businessDate).toBe("2030-06-01");
    expect(context.financialValuation).toEqual({
      mode: "context-reference",
      instant: "2030-06-01T11:00:00.000Z",
      businessDate: "2030-06-01",
    });
  });
});
