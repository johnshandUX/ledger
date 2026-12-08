import { describe, expect, it } from "vitest";
import {
  addIsoDays,
  createCaldermereBoundedSnapshot,
  createDemoTemporalContext,
} from "@johnshandux/ledger-synthetic-finance";
import { initialReportConfiguration } from "../reporting/configuration";
import { generateOneOffReport } from "../reporting/operations";
import { bankEphemeralReducer, createBankEphemeralState } from "../state/ephemeral-state";
import { createCashflowChartData } from "../../app/cashflow/CashflowExperience";

describe("Bank bounded snapshot compatibility", () => {
  it("produces a reporting snapshot from the same generated transactions", () => {
    const context = createDemoTemporalContext({
      referenceInstant: "2026-11-27T12:00:00Z",
      seed: 1042,
      generatorVersion: "caldermere-bounded-snapshot-v1",
      financialValuation: { mode: "context-reference" },
      generationConfig: {
        historyStart: "2025-11-28",
        historyEnd: "2026-11-27",
        forecastEnd: "2027-02-25",
        calendarVersion: "england-wales-2019-2037-v1",
        activityPolicyVersion: "bounded-v1",
      },
    });
    const snapshot = createCaldermereBoundedSnapshot(context);
    const chart = createCashflowChartData(snapshot.finance, snapshot.finance, snapshot);
    expect(chart.valuationDate).toBe(context.businessDate);
    expect(chart.historical).toHaveLength(91);
    expect(chart.historical[0]?.date).toBe(addIsoDays(context.businessDate, -90));
    expect(chart.forecast).toHaveLength(30);
    expect(chart.historical.at(-1)?.closingBalanceMinor).toBe(snapshot.cashflowHistory.at(-1)?.closingBalanceMinor);
    expect(chart.forecast[0]?.openingBalanceMinor).toBe(chart.historical.at(-1)?.closingBalanceMinor);
    const commitment = chart.forecastSummary.movements.find(movement => movement.classification === "confirmed")!;
    const payment = snapshot.finance.payments.find(({ id }) => id === commitment.id)!;
    expect(commitment.amountMinor).toBe(-payment.amountMinor);
    expect(commitment.date).toBe(payment.scheduledFor);

    const overlayPayment = {
      ...snapshot.finance.payments[0]!,
      id: "payment-runtime-overlay",
      reference: "RUNTIME OVERLAY",
      status: "scheduled" as const,
      scheduledFor: chart.forecast[1]!.date,
      amountMinor: 12_345,
      currency: "GBP" as const,
    };
    const effectiveFinance = {
      ...snapshot.finance,
      payments: [...snapshot.finance.payments, overlayPayment],
    };
    const effectiveChart = createCashflowChartData(effectiveFinance, snapshot.finance, snapshot);
    const effectiveMovement = effectiveChart.forecastSummary.movements.find(({ id }) => id === overlayPayment.id);
    expect(effectiveMovement).toMatchObject({
      date: overlayPayment.scheduledFor,
      amountMinor: -overlayPayment.amountMinor,
      classification: "confirmed",
      direction: "outflow",
    });
    expect(effectiveChart.forecast[1]!.closingBalanceMinor).toBe(
      chart.forecast[1]!.closingBalanceMinor - overlayPayment.amountMinor,
    );
    let sequence = 0;
    const generated = generateOneOffReport(
      snapshot.finance,
      { ...initialReportConfiguration, selectedAccountIds: ["account-uk-customer-receipts"] },
      "business-caldermere",
      { now: new Date(context.referenceInstant), referenceDate: context.businessDate, nextId: (kind) => `${kind}-${++sequence}` },
    );
    const transactionIds = new Set(snapshot.finance.transactions.map(({ id }) => id));
    expect(generated.output.recordCount).toBeGreaterThan(0);
    expect(generated.output.rows.every(({ transactionId }) => transactionIds.has(transactionId))).toBe(true);
    expect(generated.output.serializedCsv).toContain("Transaction date");

    const initialState = createBankEphemeralState(snapshot.finance);
    const mutated = bankEphemeralReducer(initialState, { type: "apply-overlay-delta", delta: { collection: "payments", change: { kind: "update", id: snapshot.finance.payments[0]!.id, changes: { reference: "SESSION UPDATE" } } } });
    expect(mutated.baseline).toBe(snapshot.finance);
    expect(mutated.overlay.payments.updated[snapshot.finance.payments[0]!.id]?.reference).toBe("SESSION UPDATE");
    expect(bankEphemeralReducer(mutated, { type: "reset-overlay" }).overlay.payments.updated).toEqual({});
  });
});
