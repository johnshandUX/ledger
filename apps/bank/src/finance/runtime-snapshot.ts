import "server-only";

import {
  createCaldermereBoundedSnapshot,
  type DemoTemporalContext,
} from "@johnshandux/ledger-synthetic-finance";
import { createBankDemoTemporalContext } from "./environment";
import type { BankRuntimeSnapshot } from "./runtime-data";

export function resolveBankDemoTemporalContext(): DemoTemporalContext {
  const injected = process.env.LEDGER_DEMO_REFERENCE_INSTANT;
  if (injected && !Number.isFinite(Date.parse(injected))) {
    throw new Error("LEDGER_DEMO_REFERENCE_INSTANT must be an ISO-8601 instant.");
  }
  const referenceInstant = injected ?? new Date().toISOString();
  return createBankDemoTemporalContext(referenceInstant);
}

export function createBankRuntimeSnapshot(context: DemoTemporalContext): BankRuntimeSnapshot {
  const snapshot = createCaldermereBoundedSnapshot(context);
  return {
    baseline: snapshot.finance,
    runtimeData: {
      cashflowHistory: snapshot.cashflowHistory,
      cashflowForecast: snapshot.cashflowForecast.filter(movement => movement.classification !== "confirmed-commitment"),
    },
  };
}
