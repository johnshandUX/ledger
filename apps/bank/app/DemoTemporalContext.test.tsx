// @vitest-environment happy-dom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createBankDemoTemporalContext } from "../src/finance/environment";
import {
  BankStateProvider,
  useCaptureActionTimestamp,
  useDemoTemporalContext,
} from "./BankStateProvider";
import type { DemoTemporalContext } from "@johnshandux/ledger-synthetic-finance";

beforeAll(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

const roots: Root[] = [];
beforeEach(() => {
  delete (window as Window & { __ledgerDemoTemporalContext?: unknown })
    .__ledgerDemoTemporalContext;
});
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((root) => root.unmount()));
});

function Probe() {
  const temporal = useDemoTemporalContext();
  const captureActionTimestamp = useCaptureActionTimestamp();
  const [action, setAction] = useState("");
  return <><output>{temporal.referenceInstant}|{temporal.financialValuation.instant}</output><button onClick={() => setAction(captureActionTimestamp().instant)}>Capture</button><span data-action-timestamp>{action}</span></>;
}

async function mount(
  temporalContext = createBankDemoTemporalContext("2027-01-01T00:00:00Z"),
  actionTimeSource?: () => Date,
) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => root.render(<BankStateProvider temporalContext={temporalContext} actionTimeSource={actionTimeSource}><Probe /></BankStateProvider>));
  return { container, root };
}

describe("Bank temporal context", () => {
  it("normalizes the serialized bootstrap value into a deeply frozen context", async () => {
    const serialized = JSON.parse(JSON.stringify(
      createBankDemoTemporalContext("2027-03-28T00:30:00Z"),
    )) as DemoTemporalContext;
    (window as Window & { __ledgerDemoTemporalContext?: DemoTemporalContext })
      .__ledgerDemoTemporalContext = serialized;
    let observed: DemoTemporalContext | undefined;
    function FreezeProbe() {
      observed = useDemoTemporalContext();
      return null;
    }
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => root.render(
      <BankStateProvider temporalContext={serialized}><FreezeProbe /></BankStateProvider>,
    ));
    expect(Object.isFrozen(observed)).toBe(true);
    expect(Object.isFrozen(observed?.financialValuation)).toBe(true);
    expect(Object.isFrozen(observed?.generationConfig)).toBe(true);
    expect((window as Window & { __ledgerDemoTemporalContext?: DemoTemporalContext }).__ledgerDemoTemporalContext).toBe(observed);
  });

  it("retains one context across rerenders and route-content changes", async () => {
    const first = createBankDemoTemporalContext("2027-01-01T00:00:00Z");
    const second = createBankDemoTemporalContext("2027-01-02T00:00:00Z");
    const { container, root } = await mount(first);
    await act(async () => root.render(<BankStateProvider temporalContext={second}><Probe /></BankStateProvider>));
    expect(container.querySelector("output")?.textContent).toContain("2027-01-01T00:00:00.000Z");
  });

  it("isolates temporal values between application instances", async () => {
    const first = await mount(createBankDemoTemporalContext("2027-01-01T00:00:00Z"));
    delete (window as Window & { __ledgerDemoTemporalContext?: unknown })
      .__ledgerDemoTemporalContext;
    const second = await mount(createBankDemoTemporalContext("2027-01-02T00:00:00Z"));
    expect(first.container.querySelector("output")?.textContent).not.toBe(second.container.querySelector("output")?.textContent);
  });

  it("captures one explicitly injected instant per action without advancing baseline time", async () => {
    const source = vi.fn(() => new Date("2027-01-02T00:30:00Z"));
    const { container } = await mount(createBankDemoTemporalContext("2027-01-01T10:00:00Z"), source);
    await act(async () => container.querySelector("button")?.click());
    expect(source).toHaveBeenCalledTimes(1);
    expect(container.querySelector("[data-action-timestamp]")?.textContent).toBe("2027-01-02T00:30:00.000Z");
    expect(container.querySelector("output")?.textContent).toContain("2027-01-01T10:00:00.000Z");
    expect(container.querySelector("output")?.textContent).toContain("2027-01-01T10:00:00.000Z");
  });
});
