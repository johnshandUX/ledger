import { describe, expect, it } from "vitest";
import {
  calendarDateInTimeZone,
  createCaldermereBoundedSnapshot,
  getLiquidityPosition,
  type FinanceDataset,
} from "@johnshandux/ledger-synthetic-finance";
import { bankEphemeralReducer, createBankEphemeralState, type BankEphemeralState } from "../state/ephemeral-state";
import { selectEffectiveBookedBalances, selectEffectiveTransactions, selectSessionTransactions } from "../state/effective-state";
import { getLatestBalanceForAccount } from "./accounts";
import { BANK_BUSINESS_ID, createBankDemoTemporalContext } from "./environment";
import type { ExecuteImmediatePaymentCommand, ImmediatePaymentExecutionContext } from "./immediate-payment";
import { MORGAN_BUSINESS_ID } from "./organisations";
import { PAYMENTS_V2_ACTING_USER_ID } from "./payment-operations";

const temporalContext = createBankDemoTemporalContext("2030-06-30T23:30:00.000Z");
const baseline = createCaldermereBoundedSnapshot(temporalContext).finance;
const context: ImmediatePaymentExecutionContext = {
  organisationId: BANK_BUSINESS_ID,
  actingUserId: PAYMENTS_V2_ACTING_USER_ID,
  temporalContext,
};
const command: ExecuteImmediatePaymentCommand = {
  id: "invoice-42",
  sourceAccountId: "account-main-operating",
  beneficiaryId: "beneficiary-apex-steel",
  amountMinor: 12_345,
  currency: "GBP",
  reference: " INV-42 ",
};

function execute(
  state: BankEphemeralState,
  changes: Partial<ExecuteImmediatePaymentCommand> = {},
  scope: Partial<ImmediatePaymentExecutionContext> = {},
) {
  return bankEphemeralReducer(state, {
    type: "execute-immediate-payment",
    command: { ...command, ...changes },
    context: { ...context, ...scope },
  });
}

function startingBalance(state: BankEphemeralState) {
  return getLatestBalanceForAccount(selectEffectiveBookedBalances(state), command.sourceAccountId)!;
}

function liquidity(balances: ReturnType<typeof selectEffectiveBookedBalances>) {
  return getLiquidityPosition({ ...baseline, balances: [...balances] } as FinanceDataset, {
    businessId: BANK_BUSINESS_ID,
  }).byCurrency;
}

describe("immediate GBP payment execution", () => {
  it("commits one completed payment and one debit, with exact balance and liquidity reconciliation", () => {
    const original = structuredClone(baseline);
    const initial = createBankEphemeralState(baseline);
    const state = execute(initial);
    const completed = Object.values(state.overlay.payments.created);
    const movements = selectSessionTransactions(state.overlay.transactions);

    expect(completed).toEqual([expect.objectContaining({
      id: "payment-immediate-invoice-42",
      status: "completed",
      reference: "INV-42",
      currency: "GBP",
      amountMinor: 12_345,
      sourceAccountId: command.sourceAccountId,
      beneficiaryId: command.beneficiaryId,
      createdByUserId: PAYMENTS_V2_ACTING_USER_ID,
    })]);
    expect(movements).toEqual([expect.objectContaining({
      id: "transaction-immediate-invoice-42",
      paymentId: completed[0]?.id,
      accountId: command.sourceAccountId,
      currency: "GBP",
      amountMinor: 12_345,
      direction: "debit",
      bookedAt: completed[0]?.completedAt,
      valueDate: "2030-07-01",
    })]);
    const effectiveTransactions = selectEffectiveTransactions({
      baseline: baseline.transactions, overlay: state.overlay.transactions,
    });
    expect(effectiveTransactions).toHaveLength(baseline.transactions.length + 1);
    expect(effectiveTransactions.at(-1)).toBe(movements[0]);
    expect(new Set(effectiveTransactions.map(({ id }) => id)).size).toBe(effectiveTransactions.length);

    const before = startingBalance(initial);
    const after = startingBalance(state);
    expect(after.ledgerBalanceMinor).toBe(before.ledgerBalanceMinor - 12_345);
    expect(after.availableBalanceMinor).toBe(before.availableBalanceMinor - 12_345);
    expect(state.overlay.balances).toBe(initial.overlay.balances);
    const effectiveBalances = selectEffectiveBookedBalances(state);
    for (const balance of effectiveBalances.filter(({ accountId }) => accountId !== command.sourceAccountId)) {
      expect(balance).toBe(baseline.balances.find(({ id }) => id === balance.id));
    }
    const beforeLiquidity = liquidity(baseline.balances);
    expect(liquidity(effectiveBalances)).toEqual(beforeLiquidity.map(position => position.currency === "GBP" ? {
      ...position,
      ledgerBalanceMinor: position.ledgerBalanceMinor - 12_345,
      availableBalanceMinor: position.availableBalanceMinor - 12_345,
    } : position));
    expect(state.baseline).toBe(baseline);
    expect(baseline).toEqual(original);
  });

  it("applies the debit once on top of a balance overlay and preserves the available-funds difference", () => {
    const initial = createBankEphemeralState(baseline);
    const balance = startingBalance(initial);
    const adjusted = bankEphemeralReducer(initial, {
      type: "apply-overlay-delta",
      delta: { collection: "balances", change: {
        kind: "update", id: balance.id,
        changes: { ledgerBalanceMinor: 100_000, availableBalanceMinor: 90_000 },
      } },
    });
    const state = execute(adjusted);
    expect(startingBalance(state)).toMatchObject({ ledgerBalanceMinor: 87_655, availableBalanceMinor: 77_655 });
    expect(state.overlay.balances).toBe(adjusted.overlay.balances);
    expect(startingBalance(adjusted)).toMatchObject({ ledgerBalanceMinor: 100_000, availableBalanceMinor: 90_000 });
  });

  it.each([
    [{ amountMinor: 0 }, "invalid-amount"],
    [{ amountMinor: -1 }, "invalid-amount"],
    [{ amountMinor: 1.5 }, "invalid-amount"],
    [{ amountMinor: Number.MAX_SAFE_INTEGER + 1 }, "invalid-amount"],
    [{ amountMinor: Number.MAX_SAFE_INTEGER }, "insufficient-available-funds"],
    [{ currency: "USD" as "GBP" }, "unsupported-currency"],
    [{ sourceAccountId: "account-usd-operating" }, "unsupported-currency"],
    [{ sourceAccountId: "missing" }, "account-not-found"],
    [{ beneficiaryId: "missing" }, "recipient-not-found"],
    [{ beneficiaryId: "beneficiary-valence-france" }, "unsupported-recipient-currency"],
    [{ reference: "  " }, "invalid-reference"],
    [{ id: "" }, "invalid-command-id"],
  ] as const)("rejects an invalid command %o without a financial write", (changes, code) => {
    const initial = createBankEphemeralState(baseline);
    const state = execute(initial, changes);
    expect(state.overlay).toBe(initial.overlay);
    expect(state.baseline).toBe(initial.baseline);
    const commandId = "id" in changes ? changes.id : command.id;
    expect(state.paymentExecutions?.get(BANK_BUSINESS_ID)?.get(commandId)).toMatchObject({
      ok: false, errors: expect.arrayContaining([expect.objectContaining({ code })]),
    });
  });

  it("rejects an internal or foreign-owned beneficiary without a partial write", () => {
    const initial = createBankEphemeralState(baseline);
    const account = baseline.accounts.find(({ id }) => id === command.sourceAccountId)!;
    for (const changes of [
      { accountNumber: account.accountNumber!, sortCode: account.sortCode!.replaceAll("-", "") },
      { businessId: MORGAN_BUSINESS_ID },
      { counterpartyId: "counterparty-missing" },
    ]) {
      const adjusted = bankEphemeralReducer(initial, {
        type: "apply-overlay-delta",
        delta: { collection: "beneficiaries", change: { kind: "update", id: command.beneficiaryId, changes } },
      });
      const state = execute(adjusted);
      expect(state.paymentExecutions?.get(BANK_BUSINESS_ID)?.get(command.id)?.ok).toBe(false);
      expect(state.overlay).toBe(adjusted.overlay);
    }
  });

  it("rejects a restricted source and a snapshot dated after the booking", () => {
    const initial = createBankEphemeralState(baseline);
    const restricted = bankEphemeralReducer(initial, {
      type: "apply-overlay-delta",
      delta: { collection: "accounts", change: {
        kind: "update", id: command.sourceAccountId, changes: { status: "restricted" },
      } },
    });
    const futureBalance = bankEphemeralReducer(initial, {
      type: "apply-overlay-delta",
      delta: { collection: "balances", change: {
        kind: "update", id: startingBalance(initial).id, changes: { asOf: "2030-07-02T00:00:00.000Z" },
      } },
    });
    for (const [before, code] of [[restricted, "account-not-eligible"], [futureBalance, "invalid-balance"]] as const) {
      const state = execute(before);
      expect(state.overlay).toBe(before.overlay);
      expect(state.paymentExecutions?.get(BANK_BUSINESS_ID)?.get(command.id)).toMatchObject({
        ok: false, errors: [expect.objectContaining({ code })],
      });
    }
  });

  it("allows a saved external beneficiary without a counterparty link", () => {
    const initial = bankEphemeralReducer(createBankEphemeralState(baseline), {
      type: "apply-overlay-delta",
      delta: { collection: "beneficiaries", change: {
        kind: "update", id: command.beneficiaryId, changes: { counterpartyId: undefined },
      } },
    });
    const state = execute(initial);
    expect(state.paymentExecutions?.get(BANK_BUSINESS_ID)?.get(command.id)?.ok).toBe(true);
    expect(selectSessionTransactions(state.overlay.transactions)[0]?.counterpartyId).toBeUndefined();
  });

  it("rejects Morgan's shared baseline, other actors and a disabled effective actor", () => {
    const initial = createBankEphemeralState(baseline);
    const inactive = bankEphemeralReducer(initial, {
      type: "apply-overlay-delta",
      delta: { collection: "users", change: { kind: "update", id: context.actingUserId, changes: { status: "suspended" } } },
    });
    const noPermission = bankEphemeralReducer(initial, {
      type: "apply-overlay-delta",
      delta: { collection: "users", change: { kind: "update", id: context.actingUserId, changes: { roleIds: [] } } },
    });
    for (const [before, scope, code] of [
      [initial, { organisationId: MORGAN_BUSINESS_ID }, "unsupported-organisation"],
      [initial, { actingUserId: "user-daniel-okafor" }, "independent-submission-not-authorised"],
      [inactive, {}, "actor-inactive"],
      [noPermission, {}, "payment-create-not-permitted"],
    ] satisfies readonly (readonly [BankEphemeralState, Partial<ImmediatePaymentExecutionContext>, string])[]) {
      const state = execute(before, {}, scope);
      expect(state.overlay).toBe(before.overlay);
      expect(state.paymentExecutions?.get(scope.organisationId ?? BANK_BUSINESS_ID)?.get(command.id)).toMatchObject({
        ok: false, errors: expect.arrayContaining([expect.objectContaining({ code })]),
      });
    }
  });

  it("rejects replays and permits two separately identified payments with the same details", () => {
    const first = execute(createBankEphemeralState(baseline));
    const replay = execute(first);
    expect(replay).toBe(first);
    expect(replay.paymentExecutions?.get(BANK_BUSINESS_ID)?.get(command.id)?.ok).toBe(true);
    const second = execute(replay, { id: "invoice-42-repeat" });
    expect(Object.keys(second.overlay.payments.created)).toEqual(["payment-immediate-invoice-42", "payment-immediate-invoice-42-repeat"]);
    expect(second.overlay.transactions.createdOrder).toEqual(["transaction-immediate-invoice-42", "transaction-immediate-invoice-42-repeat"]);
    expect(second.paymentExecutions?.get(BANK_BUSINESS_ID)?.size).toBe(2);
    expect(startingBalance(second).ledgerBalanceMinor).toBe(startingBalance(first).ledgerBalanceMinor - 12_345);
  });

  it("rejects a reserved transaction identifier without creating the payment", () => {
    const first = execute(createBankEphemeralState(baseline));
    const conflictingBaseline = { ...baseline, transactions: [
      ...baseline.transactions,
      { ...first.overlay.transactions.created["transaction-immediate-invoice-42"]!, paymentId: undefined },
    ] };
    const initial = createBankEphemeralState(conflictingBaseline);
    expect(execute(initial).overlay).toBe(initial.overlay);
  });

  it("revalidates distinct sequential commands against current funds", () => {
    const initial = createBankEphemeralState(baseline);
    const amountMinor = Math.floor(startingBalance(initial).availableBalanceMinor / 2) + 1;
    const first = execute(initial, { amountMinor });
    const second = execute(first, { id: "second", amountMinor });
    expect(first.paymentExecutions?.get(BANK_BUSINESS_ID)?.get(command.id)?.ok).toBe(true);
    expect(second.paymentExecutions?.get(BANK_BUSINESS_ID)?.get("second")).toMatchObject({
      ok: false, errors: [expect.objectContaining({ code: "insufficient-available-funds" })],
    });
    expect(second.overlay).toBe(first.overlay);
  });

  it.each(["2030-06-30T23:30:00.000Z", "2030-07-01T22:59:59.999Z"])(
    "books on the frozen future London day with deterministic order at %s",
    (instant) => {
      const temporalContext = createBankDemoTemporalContext(instant);
      const initial = createBankEphemeralState(createCaldermereBoundedSnapshot(temporalContext).finance);
      const first = execute(initial, {}, { temporalContext });
      const second = execute(first, { id: "second" }, { temporalContext });
      const [left, right] = selectSessionTransactions(second.overlay.transactions);
      expect(left?.valueDate).toBe("2030-07-01");
      expect(right?.valueDate).toBe("2030-07-01");
      expect(calendarDateInTimeZone(left!.bookedAt)).toBe(left!.valueDate);
      expect(calendarDateInTimeZone(right!.bookedAt)).toBe(right!.valueDate);
      expect(Date.parse(left!.bookedAt)).toBeGreaterThanOrEqual(Date.parse(instant));
      expect(Date.parse(right!.bookedAt)).toBeGreaterThanOrEqual(Date.parse(left!.bookedAt));
      expect([left!.id, right!.id]).toEqual(["transaction-immediate-invoice-42", "transaction-immediate-second"]);
      expect(execute(initial, {}, { temporalContext }).overlay).toEqual(first.overlay);
    },
  );
});
