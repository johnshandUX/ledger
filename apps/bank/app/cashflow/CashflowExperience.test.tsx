// @vitest-environment happy-dom

import { act, useEffect, type Dispatch } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bankFinanceEnvironment } from "../../src/finance/environment";
import type { BankEphemeralAction } from "../../src/state/ephemeral-state";
import { BankStateProvider, useBankDispatch } from "../BankStateProvider";
import { createCashflowChartData } from "../../src/finance/cashflow";
import { CashflowExperience, createCashflowViewModel } from "./CashflowExperience";

let container: HTMLDivElement;
let root: Root;

function DispatchProbe({ capture }: { capture: (dispatch: Dispatch<BankEphemeralAction>) => void }) {
  const dispatch = useBankDispatch();
  useEffect(() => capture(dispatch), [capture, dispatch]);
  return null;
}

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("CashflowExperience", () => {
  it("recalculates from effective overlay payments", async () => {
    let dispatch: Dispatch<BankEphemeralAction> | undefined;
    await act(async () => root.render(
      <BankStateProvider>
        <DispatchProbe capture={(value) => { dispatch = value; }} />
        <CashflowExperience />
      </BankStateProvider>,
    ));

    await act(async () => dispatch!({
      type: "apply-overlay-delta",
      delta: {
        collection: "payments",
        change: {
          kind: "create",
          record: {
            id: "payment-cashflow-overlay",
            businessId: bankFinanceEnvironment.businesses[0]!.id,
            sourceAccountId: "account-main-operating",
            beneficiaryId: bankFinanceEnvironment.beneficiaries[0]!.id,
            amountMinor: 123_45,
            currency: "GBP",
            reference: "OVERLAY-CASHFLOW",
            status: "scheduled",
            createdByUserId: bankFinanceEnvironment.users[0]!.id,
            createdAt: "2026-10-07T09:00:00Z",
            scheduledFor: "2026-10-08",
          },
        },
      },
    }));

    expect(container.querySelector(".cashflow-upcoming")?.textContent).toContain("OVERLAY-CASHFLOW");
    expect(container.querySelector(".cashflow-upcoming")?.textContent).toContain("£123.45");
    const button = container.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    await act(async () => button.click());
    expect(container.textContent).toContain("OVERLAY-CASHFLOW");
    expect(container.textContent).toContain("£123.45");
  });

  it("applies balance overlays only at the valuation boundary", async () => {
    let dispatch: Dispatch<BankEphemeralAction> | undefined;
    await act(async () => root.render(
      <BankStateProvider>
        <DispatchProbe capture={(value) => { dispatch = value; }} />
        <CashflowExperience />
      </BankStateProvider>,
    ));
    const summary = () => container.querySelector(".cashflow-chart-summary")?.textContent ?? "";
    const initialStart = summary().match(/The period starts at ([^.]+\.[0-9]{2})/)?.[1];
    expect(initialStart).toBeTruthy();
    expect(summary()).toContain("current aggregate ledger cash position is £8,375,121.57");

    const balance = bankFinanceEnvironment.balances.find(({ id }) => id === "balance-main-operating")!;
    await act(async () => dispatch!({
      type: "apply-overlay-delta",
      delta: {
        collection: "balances",
        change: {
          kind: "update",
          id: balance.id,
          changes: { ledgerBalanceMinor: balance.ledgerBalanceMinor + 10_000 },
        },
      },
    }));

    expect(summary()).toContain(`The period starts at ${initialStart}`);
    expect(summary()).toContain("current aggregate ledger cash position is £8,375,221.57");
  });

  it("derives summary metrics and the low-point insight from the effective model", async () => {
    await act(async () => root.render(<BankStateProvider><CashflowExperience /></BankStateProvider>));
    const data = createCashflowChartData(bankFinanceEnvironment, bankFinanceEnvironment);
    const viewModel = createCashflowViewModel(data);
    expect(viewModel.projectedChangeMinor).toBe(viewModel.projectedPositionMinor - viewModel.currentPositionMinor);
    expect(viewModel.lowestPositionMinor).toBe(Math.min(...data.forecast.map(point => point.closingBalanceMinor)));
    expect(container.querySelector(".cashflow-metrics")?.textContent).toContain("£8.38m");
    expect(container.querySelector(".cashflow-insight")?.textContent).toContain("This deterministic forecast is illustrative");
  });

  it("selects and focuses the projected low point from the contextual insight", async () => {
    await act(async () => root.render(<BankStateProvider><CashflowExperience /></BankStateProvider>));
    expect(container.querySelector(".cashflow-tooltip")).toBeNull();
    const action = [...container.querySelectorAll("button")].find(button => button.textContent?.includes("Explore this period"))!;
    await act(async () => action.click());
    expect(container.querySelector(".cashflow-tooltip")?.textContent).toContain("Projected closing cash");
    expect(document.activeElement).toBe(container.querySelector("svg[role='img']"));
  });

  it("does not promise a recovery when an effective final-day payment creates the forecast low", async () => {
    let dispatch: Dispatch<BankEphemeralAction> | undefined;
    await act(async () => root.render(
      <BankStateProvider>
        <DispatchProbe capture={(value) => { dispatch = value; }} />
        <CashflowExperience />
      </BankStateProvider>,
    ));

    await act(async () => dispatch!({
      type: "apply-overlay-delta",
      delta: {
        collection: "payments",
        change: {
          kind: "create",
          record: {
            id: "payment-cashflow-final-day-low",
            businessId: bankFinanceEnvironment.businesses[0]!.id,
            sourceAccountId: "account-main-operating",
            beneficiaryId: bankFinanceEnvironment.beneficiaries[0]!.id,
            amountMinor: 100_000_000,
            currency: "GBP",
            reference: "FINAL-DAY-LOW",
            status: "scheduled",
            createdByUserId: bankFinanceEnvironment.users[0]!.id,
            createdAt: "2026-10-07T09:00:00Z",
            scheduledFor: "2026-11-06",
          },
        },
      },
    }));

    const headline = container.querySelector(".cashflow-insight h2")?.textContent ?? "";
    expect(headline).toContain("over the forecast period");
    expect(headline).not.toContain("before recovering");
  });

  it("connects an upcoming movement to chart inspection on the same date", async () => {
    await act(async () => root.render(<BankStateProvider><CashflowExperience /></BankStateProvider>));
    const movement = container.querySelector<HTMLButtonElement>(".cashflow-movement-list button")!;
    const expectedDate = movement.querySelector("time")!.dateTime;
    await act(async () => movement.click());
    expect(container.querySelector(".cashflow-tooltip")?.textContent).toContain(new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/London",
    }).format(new Date(`${expectedDate}T12:00:00Z`)));
    expect(document.activeElement).toBe(container.querySelector("svg[role='img']"));
  });
});
