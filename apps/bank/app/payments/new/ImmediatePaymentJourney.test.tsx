// @vitest-environment happy-dom

import { act, useEffect, type Dispatch } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bankFinanceEnvironment } from "../../../src/finance/environment";
import { MORGAN_BUSINESS_ID } from "../../../src/finance/organisations";
import type { BankEphemeralAction, BankEphemeralState, FinanceOverlayDelta } from "../../../src/state/ephemeral-state";
import { useBankOrganisation } from "../../BankOrganisationProvider";
import { BankStateProvider, useBankDispatch, useBankState } from "../../BankStateProvider";
import { PaymentsV2Entry } from "./PaymentsV2Entry";

const sourceId = "account-supplier-payments";
const beneficiaryId = "beneficiary-apex-steel";
const actorId = "user-amelia-hart";
const balance = bankFinanceEnvironment.balances.find(({ accountId }) => accountId === sourceId)!;
let container: HTMLDivElement;
let root: Root;
let dispatch: Dispatch<BankEphemeralAction>;
let switchOrganisation: (id: string) => void;
let state: BankEphemeralState;

function Journey() {
  const bankDispatch = useBankDispatch();
  const organisation = useBankOrganisation();
  const bankState = useBankState();
  useEffect(() => {
    dispatch = bankDispatch;
    switchOrganisation = organisation.switchActiveOrganisation;
    state = bankState;
  }, [bankDispatch, bankState, organisation]);
  return <PaymentsV2Entry requestedSourceAccountId={sourceId} sourceAccountRequested />;
}

beforeEach(async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<BankStateProvider><Journey /></BankStateProvider>));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  Reflect.deleteProperty(window, "__ledgerDemoTemporalContext");
});

function button(name: string) {
  const element = [...container.querySelectorAll("button")].find(item => item.textContent?.trim() === name);
  if (!element) throw new Error(`Button "${name}" was not found.`);
  return element;
}

async function click(name: string) {
  await act(async () => button(name).click());
}

async function change(id: string, value: string) {
  const input = container.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
  const prototype = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function update(delta: FinanceOverlayDelta) {
  await act(async () => dispatch({ type: "apply-overlay-delta", delta }));
}

async function review() {
  await change("payments-v2-amount", "123.45");
  await click("Continue to recipient");
  await change("payment-recipient", beneficiaryId);
  await change("payment-reference", "  TEST-INVOICE  ");
  await click("Review payment");
  expect(document.activeElement?.textContent).toBe("Review your payment");
}

describe("immediate payment customer journey", () => {
  it("preserves the preselected source, validates fields and confirms once after two clicks", async () => {
    await change("payments-v2-amount", "123.45");
    await click("Continue to recipient");
    await click("Review payment");
    expect(container.querySelector("#payment-recipient")?.getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector("#payment-reference")?.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement?.id).toBe("payment-recipient");

    await change("payment-recipient", beneficiaryId);
    await change("payment-reference", "  TEST-INVOICE  ");
    await click("Review payment");
    expect(container.querySelector("dl")?.textContent).toContain("Supplier Payments");
    expect(container.querySelector("dl")?.textContent).toContain("Apex Steelworks");
    expect(container.querySelector("dl")?.textContent).toContain("£123.45");
    expect(container.querySelector("dl")?.textContent).toContain("Immediate");
    await act(async () => {
      const confirm = button("Confirm payment");
      confirm.click();
      confirm.click();
    });

    expect(document.activeElement?.textContent).toBe("Payment completed");
    const [payment] = Object.values(state.overlay.payments.created);
    const [debit] = Object.values(state.overlay.transactions.created);
    expect(Object.keys(state.overlay.payments.created)).toHaveLength(1);
    expect(Object.keys(state.overlay.transactions.created)).toHaveLength(1);
    expect(payment).toMatchObject({ status: "completed", sourceAccountId: sourceId, reference: "TEST-INVOICE" });
    expect(debit).toMatchObject({ paymentId: payment?.id, amountMinor: 12_345, direction: "debit" });
    expect(container.querySelector('[href^="/payments/payment-immediate-"]')?.getAttribute("href")).toBe(`/payments/${payment?.id}`);
    expect(container.querySelector('[href="/payments"]')?.textContent).toBe("Back to Payments");
  });

  it("keeps the draft and command ID after a rejected confirmation so the amount can be corrected", async () => {
    await review();
    await update({ collection: "balances", change: { kind: "update", id: balance.id, changes: { availableBalanceMinor: 1000 } } });
    await click("Confirm payment");
    expect(document.activeElement?.textContent).toContain("higher than this account’s available balance");
    const [attemptId] = [...(state.paymentExecutions?.values() ?? [])][0]?.keys() ?? [];
    expect(Object.keys(state.overlay.transactions.created)).toHaveLength(0);

    await click("Back");
    expect(container.querySelector<HTMLInputElement>("#payment-reference")?.value).toBe("  TEST-INVOICE  ");
    expect(container.querySelector<HTMLSelectElement>("#payment-recipient")?.value).toBe(beneficiaryId);
    await click("Back");
    expect(document.activeElement?.id).toBe("payments-v2-amount");

    await change("payments-v2-amount", "10");
    await click("Continue to recipient");
    await click("Review payment");
    await click("Confirm payment");
    expect(container.querySelector("h1")?.textContent).toBe("Payment completed");
    expect(Object.keys(state.overlay.payments.created)).toEqual([`payment-immediate-${attemptId}`]);
    expect(Object.values(state.overlay.transactions.created)[0]?.amountMinor).toBe(1000);
  });

  it.each([
    [{ collection: "accounts", change: { kind: "update", id: sourceId, changes: { status: "restricted" } } }, "This account cannot be used"],
    [{ collection: "beneficiaries", change: { kind: "update", id: beneficiaryId, changes: { currency: "EUR" } } }, "Only GBP recipient destinations are supported"],
    [{ collection: "users", change: { kind: "update", id: actorId, changes: { status: "suspended" } } }, "The acting user is not active"],
  ] satisfies readonly (readonly [FinanceOverlayDelta, string])[])(
    "shows the current domain error after the instruction has been reviewed",
    async (delta, message) => {
      await review();
      await update(delta);
      await click("Confirm payment");
      expect(container.querySelector("h1")?.textContent).toBe("Review your payment");
      expect(container.querySelector('[role="alert"]')?.textContent).toContain(message);
      expect(Object.keys(state.overlay.payments.created)).toHaveLength(0);
      expect(Object.keys(state.overlay.transactions.created)).toHaveLength(0);
    },
  );

  it("removes the confirmation action when the organisation changes", async () => {
    await review();
    await act(async () => switchOrganisation(MORGAN_BUSINESS_ID));
    expect(container.textContent).toContain("Immediate payments are only available for Caldermere.");
    expect(container.textContent).not.toContain("Confirm payment");
    expect(container.textContent).not.toContain("TEST-INVOICE");
  });

  it("keeps the multiple-recipient branch outside the immediate journey", async () => {
    expect(button("Schedule").disabled).toBe(true);
    await act(async () => container.querySelector<HTMLInputElement>('input[value="multiple"]')!.click());
    expect(container.textContent).toContain("Choose Single to make an immediate payment");
    expect(container.textContent).not.toContain("Continue to recipient");
  });

  it("returns focus to source selection when a reviewed account is no longer eligible", async () => {
    await review();
    await update({ collection: "accounts", change: { kind: "update", id: sourceId, changes: { status: "restricted" } } });
    await click("Confirm payment");
    await click("Back");
    await click("Back");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Choose a source account");
  });
});
