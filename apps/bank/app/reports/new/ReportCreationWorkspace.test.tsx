// @vitest-environment happy-dom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBankAccounts } from "../../../src/finance/accounts";
import { BANK_BUSINESS_ID } from "../../../src/finance/environment";
import { MORGAN_BUSINESS_ID } from "../../../src/finance/organisations";
import { BankStateProvider, useExecuteImmediatePayment } from "../../BankStateProvider";
import { useBankOrganisation } from "../../BankOrganisationProvider";
import { ReportingStateProvider, useReportingDispatch, useReportingState } from "../../ReportingStateProvider";
import { initialReportConfiguration } from "../../../src/reporting/configuration";
import { ReportCreationWorkspace } from "./ReportCreationWorkspace";

const push = vi.fn();
const actionTimeSource = vi.fn(() => new Date("2026-11-12T10:00:00Z"));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  push.mockClear();
  actionTimeSource.mockClear();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<BankStateProvider actionTimeSource={actionTimeSource}><ReportingStateProvider><ReportCreationWorkspace accounts={getBankAccounts()} today="2026-11-12" /></ReportingStateProvider></BankStateProvider>));
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; });

function button(name: string) { return [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent?.trim() === name)!; }
function change(input: HTMLInputElement | HTMLSelectElement, value: string) { const prototype = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(input, value); input.dispatchEvent(new Event("change", { bubbles: true })); input.dispatchEvent(new Event("input", { bubbles: true })); }

describe("ReportCreationWorkspace", () => {
  it("renders the truthful initial workspace and non-operational action", () => {
    expect(container.querySelector("h1")?.textContent).toBe("Create report");
    expect(container.textContent).toContain("Select at least one account to continue.");
    expect(button("Generate report").disabled).toBe(true);
    expect(container.textContent).not.toContain("Report created");
  });

  it("prepopulates an assisted configuration once and keeps every field manually editable", async () => {
    function Journey() {
      const [open, setOpen] = useState(false);
      const dispatch = useReportingDispatch();
      if (open) return <ReportCreationWorkspace accounts={getBankAccounts()} today="2026-11-12" />;
      return <button onClick={() => { dispatch({ type: "assisted-configuration-prepared", organisationId: "business-caldermere", configuration: { ...initialReportConfiguration, selectedAccountIds: ["account-main-operating"], period: { kind: "custom", from: "2026-09-01", to: "2026-09-30" }, direction: "outgoing", filters: { minimumAmount: "5000.01", maximumAmount: "", currency: "GBP" } } }); setOpen(true); }}>Open assisted report</button>;
    }
    await act(async () => root.render(<BankStateProvider><ReportingStateProvider><Journey /></ReportingStateProvider></BankStateProvider>));
    await act(async () => button("Open assisted report").click());
    expect(container.textContent).toContain("1 account selected");
    expect(container.querySelector<HTMLInputElement>("#direction-outgoing")?.checked).toBe(true);
    expect(container.querySelector<HTMLInputElement>("#report-from")?.value).toBe("2026-09-01");
    expect(container.querySelector<HTMLInputElement>("#minimum-amount")?.value).toBe("5000.01");
    expect(container.querySelector<HTMLSelectElement>("#report-currency")?.value).toBe("GBP");
    await act(async () => change(container.querySelector<HTMLInputElement>("#minimum-amount")!, "6000"));
    expect(container.querySelector<HTMLInputElement>("#minimum-amount")?.value).toBe("6000");
    expect(container.textContent).not.toContain("Report created");
  });

  it("updates the effective preview and isolates the handoff and generated output across organisation switches", async () => {
    const today = "2026-10-07";
    function Journey() {
      const [open, setOpen] = useState(false);
      const dispatch = useReportingDispatch();
      const execute = useExecuteImmediatePayment();
      const { switchActiveOrganisation } = useBankOrganisation();
      const { outputs } = useReportingState();
      return <>
        <button onClick={() => {
          dispatch({
            type: "assisted-configuration-prepared",
            organisationId: BANK_BUSINESS_ID,
            configuration: {
              ...initialReportConfiguration, selectedAccountIds: ["account-main-operating"],
              period: { kind: "custom", from: today, to: today }, direction: "outgoing",
              filters: { minimumAmount: "123.45", maximumAmount: "123.45", currency: "GBP" },
            },
          });
          switchActiveOrganisation(MORGAN_BUSINESS_ID);
          setOpen(true);
        }}>Open Morgan report</button>
        <button onClick={() => switchActiveOrganisation(BANK_BUSINESS_ID)}>Switch to Caldermere</button>
        <button onClick={() => switchActiveOrganisation(MORGAN_BUSINESS_ID)}>Switch to Morgan</button>
        <button onClick={() => execute({
          id: "effective-report-test", sourceAccountId: "account-main-operating", beneficiaryId: "beneficiary-apex-steel",
          amountMinor: 12_345, currency: "GBP", reference: "EFFECTIVE-PREVIEW",
        })}>Book payment</button>
        <output data-output-count={outputs.length}>{outputs[0]?.serializedCsv}</output>
        {open && <ReportCreationWorkspace today={today} />}
      </>;
    }
    await act(async () => root.render(<BankStateProvider actionTimeSource={actionTimeSource}><ReportingStateProvider><Journey /></ReportingStateProvider></BankStateProvider>));
    await act(async () => button("Open Morgan report").click());
    expect(button("Generate report").disabled).toBe(true);
    await act(async () => button("Switch to Caldermere").click());
    expect(container.querySelector(".report-preview-sample")?.textContent ?? "").not.toContain("EFFECTIVE-PREVIEW");
    await act(async () => button("Book payment").click());
    expect(container.querySelector(".report-preview-sample")?.textContent).toContain("EFFECTIVE-PREVIEW");
    expect(container.querySelector(".report-preview-placeholder")?.textContent).toContain("1 transaction");
    await act(async () => button("Generate report").click());
    const output = container.querySelector("output[data-output-count]")?.textContent;
    expect(output).toContain("EFFECTIVE-PREVIEW,Outgoing,123.45");
    expect(container.querySelector(".report-success")).not.toBeNull();
    await act(async () => button("Switch to Morgan").click());
    expect(container.querySelector(".report-success")).toBeNull();
    expect(container.querySelector(".report-preview-sample")).toBeNull();
    expect(container.querySelector("output[data-output-count]")?.textContent).toBe(output);
  });

  it("confirms account selection and discards cancelled draft changes", async () => {
    await act(async () => button("Select").click());
    const first = document.querySelector<HTMLInputElement>('.report-account-option input[type="checkbox"]')!;
    await act(async () => first.click());
    await act(async () => button("Cancel").click());
    expect(container.textContent).toContain("Select accounts");
    await act(async () => button("Select").click());
    await act(async () => document.querySelector<HTMLInputElement>('.report-account-option input[type="checkbox"]')!.click());
    await act(async () => button("Confirm selection").click());
    expect(container.textContent).toContain("1 account selected");
  });

  it("switches recurring mode, moving period, action label and schedule summary together", async () => {
    const recurring = container.querySelector<HTMLInputElement>("#recurring-report")!;
    await act(async () => recurring.click());
    expect(container.textContent).toContain("Previous calendar month");
    expect(button("Create schedule").disabled).toBe(true);
    const execution = [...container.querySelectorAll<HTMLSelectElement>("select")].find(select => select.labels?.[0]?.textContent === "Execution time")!;
    await act(async () => change(execution, "18:00"));
    expect(container.textContent).toContain("at 18:00 (Europe/London), covering the previous calendar month");
    expect(container.textContent).toContain("Enter a report name for this recurring report.");
    expect(container.textContent).toContain("Send to Caldermere Finance ERP");
    expect(container.textContent).not.toContain("illustrative only");
  });

  it("keeps desktop selections across pages and search, exposes mixed state, and clears every page", async () => {
    await act(async () => button("Select").click());
    const table = document.querySelector<HTMLElement>(".report-account-table")!;
    const selectAll = table.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
    await act(async () => selectAll.click());
    expect(document.body.textContent).toContain("10 of");
    await act(async () => table.querySelector<HTMLButtonElement>('button[aria-label="Next page"]')!.click());
    const nextPageRow = table.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!;
    await act(async () => nextPageRow.click());
    expect(table.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!.indeterminate).toBe(true);
    const search = table.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => change(search, "Operating"));
    expect(document.body.textContent).toContain("selected");
    await act(async () => button("Clear selection").click());
    expect(document.body.textContent).toContain("0 of");
  });

  it("updates direction and exposes custom-date and amount validation", async () => {
    const incoming = container.querySelector<HTMLInputElement>("#direction-incoming")!;
    await act(async () => incoming.click());
    expect(container.querySelector(".report-summary")?.textContent).toContain("Incoming");
    await act(async () => container.querySelector<HTMLInputElement>("#period-custom")!.click());
    expect(container.textContent).toContain("Enter a From date.");
    expect(container.textContent).toContain("Enter a To date.");
    await act(async () => button("Add filters").click());
    await act(async () => change(container.querySelector<HTMLInputElement>("#minimum-amount")!, "-1"));
    expect(container.textContent).toContain("zero or more");
  });

  it("applies mobile search to visible-set selection and exposes the mixed state", async () => {
    await act(async () => button("Select").click());
    const mobile = document.querySelector<HTMLElement>(".report-account-mobile-list")!;
    const search = mobile.querySelector<HTMLInputElement>('input[type="search"]')!;
    const firstAccountName = getBankAccounts().find(account => account.status !== "closed")!.name;
    await act(async () => change(search, firstAccountName));
    const selectShown = mobile.querySelector<HTMLInputElement>('.report-account-mobile-select-all input')!;
    await act(async () => selectShown.click());
    expect(selectShown.checked).toBe(true);
    await act(async () => change(search, ""));
    expect(selectShown.indeterminate).toBe(true);
  });

  it("generates one completed report from the live preview exactly once", async () => {
    await act(async () => button("Select").click());
    await act(async () => document.querySelector<HTMLInputElement>('.report-account-option input[type="checkbox"]')!.click());
    await act(async () => button("Confirm selection").click());
    const generate = button("Generate report");
    expect(generate.disabled).toBe(false);
    await act(async () => generate.click());
    expect(container.textContent).toContain("Report created");
    expect(container.textContent).toContain("Download CSV");
    expect(button("Generate report").disabled).toBe(true);
    expect(actionTimeSource).toHaveBeenCalledTimes(1);
  });

  it("creates an active monthly schedule when recurrence requirements are complete", async () => {
    await act(async () => button("Select").click());
    await act(async () => document.querySelector<HTMLInputElement>('.report-account-option input[type="checkbox"]')!.click());
    await act(async () => button("Confirm selection").click());
    await act(async () => container.querySelector<HTMLInputElement>("#recurring-report")!.click());
    await act(async () => change(container.querySelector<HTMLInputElement>("#report-name")!, "Monthly activity"));
    const create = button("Create schedule");
    expect(create.disabled).toBe(false);
    await act(async () => create.click());
    expect(push).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith("/reports");
  });

  it("routes an ERP schedule to Connected reporting without duplicate submission", async () => {
    await act(async () => button("Select").click());
    await act(async () => document.querySelector<HTMLInputElement>('.report-account-option input[type="checkbox"]')!.click());
    await act(async () => button("Confirm selection").click());
    await act(async () => container.querySelector<HTMLInputElement>("#recurring-report")!.click());
    await act(async () => change(container.querySelector<HTMLInputElement>("#report-name")!, "ERP monthly activity"));
    await act(async () => container.querySelector<HTMLInputElement>("#delivery-erp")!.click());
    const create = button("Create schedule");
    await act(async () => { create.click(); create.click(); });
    expect(push).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith("/reports?tab=connected");
  });
});
