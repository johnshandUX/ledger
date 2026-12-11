// @vitest-environment happy-dom

import { act, useEffect, type Dispatch } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createCaldermereBoundedSnapshot, type Payment } from "@johnshandux/ledger-synthetic-finance";
import { bankFinanceEnvironment, BANK_BUSINESS_ID, createBankDemoTemporalContext } from "../src/finance/environment";
import type { ExecuteImmediatePaymentCommand } from "../src/finance/immediate-payment";
import { MORGAN_BUSINESS_ID } from "../src/finance/organisations";
import type { BankEphemeralAction } from "../src/state/ephemeral-state";
import {
  BankStateProvider,
  useBankDispatch,
  useBankState,
  useExecuteImmediatePayment,
  useImmediatePaymentExecution,
} from "./BankStateProvider";
import { useBankOrganisation } from "./BankOrganisationProvider";
import { useReportingQueryData } from "./reports/useReportingQueryData";
import { useEffectiveBalances, useEffectivePayments, useEffectiveSessionTransactions, useEffectiveTransactions } from "./useBankEffectiveState";

beforeAll(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
});

const mountedRoots: Root[] = [];

afterEach(async () => {
  await act(async () => {
    mountedRoots.splice(0).forEach((root) => root.unmount());
  });
  Reflect.deleteProperty(window, "__ledgerDemoTemporalContext");
});

const createdPayment: Payment = {
  ...bankFinanceEnvironment.payments[0]!,
  id: "payment-provider-test",
  reference: "EDS-PROVIDER-001",
};

type StateProbeProps = Readonly<{
  route: string;
  onDispatch?: (dispatch: Dispatch<BankEphemeralAction>) => void;
}>;

function StateProbe({ route, onDispatch }: StateProbeProps) {
  const state = useBankState();
  const dispatch = useBankDispatch();

  useEffect(() => onDispatch?.(dispatch), [dispatch, onDispatch]);

  return (
    <output data-route={route}>
      {state.baseline.businesses[0]?.id}:{Object.keys(state.overlay.payments.created).length}
    </output>
  );
}

type EffectivePaymentsProbeProps = Readonly<{
  onDispatch: (dispatch: Dispatch<BankEphemeralAction>) => void;
  onPayments: (payments: ReturnType<typeof useEffectivePayments>) => void;
}>;

function EffectivePaymentsProbe({
  onDispatch,
  onPayments,
}: EffectivePaymentsProbeProps) {
  const dispatch = useBankDispatch();
  const payments = useEffectivePayments();

  useEffect(() => onDispatch(dispatch), [dispatch, onDispatch]);
  useEffect(() => onPayments(payments), [onPayments, payments]);

  return <output>{payments.at(-1)?.id}</output>;
}

async function mountProvider(
  route: string,
  onDispatch?: StateProbeProps["onDispatch"],
) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  await act(async () => {
    root.render(
      <BankStateProvider>
        <StateProbe route={route} onDispatch={onDispatch} />
      </BankStateProvider>,
    );
  });

  return { container, root };
}

describe("BankStateProvider", () => {
  it("hydrates with the same deterministic baseline and empty overlay", async () => {
    const temporalContext = createBankDemoTemporalContext("2027-01-15T12:00:00Z");
    const serverHtml = renderToString(
      <BankStateProvider temporalContext={temporalContext}>
        <StateProbe route="accounts" />
      </BankStateProvider>,
    );
    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.append(container);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    let root: Root | undefined;
    await act(async () => {
      root = hydrateRoot(
        container,
        <BankStateProvider temporalContext={temporalContext}>
          <StateProbe route="accounts" />
        </BankStateProvider>,
      );
    });
    mountedRoots.push(root!);

    expect(container.textContent).toBe("business-caldermere:0");
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("retains overlay state when route content changes beneath the mounted provider", async () => {
    let dispatch: Dispatch<BankEphemeralAction> | undefined;
    const captureDispatch = (value: Dispatch<BankEphemeralAction>) => {
      dispatch = value;
    };
    const { container, root } = await mountProvider("accounts", captureDispatch);

    await act(async () => {
      dispatch?.({
        type: "apply-overlay-delta",
        delta: {
          collection: "payments",
          change: { kind: "create", record: createdPayment },
        },
      });
    });
    expect(container.textContent).toBe("business-caldermere:1");

    await act(async () => {
      root.render(
        <BankStateProvider>
          <StateProbe route="payments" onDispatch={captureDispatch} />
        </BankStateProvider>,
      );
    });

    expect(container.querySelector("output")?.dataset.route).toBe("payments");
    expect(container.textContent).toBe("business-caldermere:1");
  });

  it("isolates mutations between separately mounted application instances", async () => {
    let firstDispatch: Dispatch<BankEphemeralAction> | undefined;
    const first = await mountProvider("first", (value) => {
      firstDispatch = value;
    });

    await act(async () => {
      firstDispatch?.({
        type: "apply-overlay-delta",
        delta: {
          collection: "payments",
          change: { kind: "create", record: createdPayment },
        },
      });
    });
    const second = await mountProvider("second");

    expect(first.container.textContent).toBe("business-caldermere:1");
    expect(second.container.textContent).toBe("business-caldermere:0");
  });

  it("updates effective selector consumers and preserves results for unrelated overlays", async () => {
    let dispatch: Dispatch<BankEphemeralAction> | undefined;
    const paymentResults: ReturnType<typeof useEffectivePayments>[] = [];
    const captureDispatch = (value: Dispatch<BankEphemeralAction>) => {
      dispatch = value;
    };
    const capturePayments = (payments: ReturnType<typeof useEffectivePayments>) => {
      paymentResults.push(payments);
    };
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(
        <BankStateProvider>
          <EffectivePaymentsProbe
            onDispatch={captureDispatch}
            onPayments={capturePayments}
          />
        </BankStateProvider>,
      );
    });
    const baselineResult = paymentResults.at(-1)!;

    await act(async () => {
      dispatch?.({
        type: "apply-overlay-delta",
        delta: {
          collection: "payments",
          change: { kind: "create", record: createdPayment },
        },
      });
    });
    const withCreatedPayment = paymentResults.at(-1)!;
    expect(container.textContent).toBe(createdPayment.id);
    expect(withCreatedPayment).not.toBe(baselineResult);

    await act(async () => {
      dispatch?.({
        type: "apply-overlay-delta",
        delta: {
          collection: "users",
          change: {
            kind: "update",
            id: bankFinanceEnvironment.users[0]!.id,
            changes: { firstName: "Unrelated" },
          },
        },
      });
    });

    expect(paymentResults).toHaveLength(2);
    expect(paymentResults.at(-1)).toBe(withCreatedPayment);
  });
});

const paymentCommand: ExecuteImmediatePaymentCommand = {
  id: "provider-booking",
  sourceAccountId: "account-main-operating",
  beneficiaryId: "beneficiary-apex-steel",
  amountMinor: 12_345,
  currency: "GBP",
  reference: "PROVIDER-TEST",
};

function ExecutionProbe({ connect }: {
  connect: (execute: (command: ExecuteImmediatePaymentCommand) => void, selectOrganisation: (id: string) => void) => void;
}) {
  const execute = useExecuteImmediatePayment();
  const { switchActiveOrganisation } = useBankOrganisation();
  const receipt = useImmediatePaymentExecution(paymentCommand.id);
  const payment = useEffectivePayments().find(({ id }) => id === "payment-immediate-provider-booking");
  const debit = useEffectiveTransactions().find(({ id }) => id === "transaction-immediate-provider-booking");
  const balance = useEffectiveBalances().find(({ accountId }) => accountId === paymentCommand.sourceAccountId);
  const cashflowSessionCount = useEffectiveSessionTransactions().length;
  const reporting = useReportingQueryData();
  const reportDebitCount = reporting.transactions.filter(transaction => transaction.paymentId === "payment-immediate-provider-booking").length;
  useEffect(() => connect(execute, switchActiveOrganisation), [connect, execute, switchActiveOrganisation]);

  return <output
    data-result={receipt?.ok === true ? "completed" : receipt?.errors[0]?.code}
    data-payment={payment?.status}
    data-booking={debit?.valueDate}
    data-balance={balance?.availableBalanceMinor}
    data-cashflow-session-count={cashflowSessionCount}
    data-report-debit-count={reportDebitCount}
  />;
}

it("books once across batched clicks, isolates providers and hides Caldermere activity from Morgan", async () => {
  const temporalContext = createBankDemoTemporalContext("2030-06-30T23:30:00.000Z");
  const baseline = createCaldermereBoundedSnapshot(temporalContext).finance;
  const initialFunds = baseline.balances.find(({ accountId }) => accountId === paymentCommand.sourceAccountId)!
    .availableBalanceMinor;
  let execute!: (command: ExecuteImmediatePaymentCommand) => void;
  let switchOrganisation!: (id: string) => void;
  const first = document.createElement("div");
  const second = document.createElement("div");
  const firstRoot = createRoot(first);
  const secondRoot = createRoot(second);
  mountedRoots.push(firstRoot, secondRoot);

  await act(async () => {
    firstRoot.render(<BankStateProvider
      baseline={baseline}
      temporalContext={temporalContext}
      actionTimeSource={() => new Date("2030-07-03T12:00:00Z")}
    >
      <ExecutionProbe connect={(command, selectOrganisation) => {
        execute = command;
        switchOrganisation = selectOrganisation;
      }} />
    </BankStateProvider>);
    secondRoot.render(<BankStateProvider baseline={baseline} temporalContext={temporalContext}>
      <ExecutionProbe connect={() => {}} />
    </BankStateProvider>);
  });
  const firstOutput = first.querySelector("output")!;
  const secondOutput = second.querySelector("output")!;

  await act(async () => {
    execute(paymentCommand);
    execute(paymentCommand);
  });
  expect(firstOutput.dataset).toMatchObject({
    result: "completed", payment: "completed", booking: "2030-07-01",
    balance: String(initialFunds - paymentCommand.amountMinor),
    cashflowSessionCount: "1", reportDebitCount: "1",
  });
  expect(secondOutput.dataset).toEqual({ balance: String(initialFunds), cashflowSessionCount: "0", reportDebitCount: "0" });

  await act(async () => {
    switchOrganisation(MORGAN_BUSINESS_ID);
    execute(paymentCommand);
  });
  expect(firstOutput.dataset).toEqual({
    result: "unsupported-organisation", balance: String(initialFunds), cashflowSessionCount: "0", reportDebitCount: "0",
  });

  await act(async () => switchOrganisation(BANK_BUSINESS_ID));
  expect(firstOutput.dataset).toMatchObject({
    result: "completed", payment: "completed", booking: "2030-07-01",
    balance: String(initialFunds - paymentCommand.amountMinor),
    cashflowSessionCount: "1", reportDebitCount: "1",
  });
});
