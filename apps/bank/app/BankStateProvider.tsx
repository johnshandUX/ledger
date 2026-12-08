"use client";

import {
  useCallback,
  createContext,
  useContext,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from "react";
import {
  captureDemoActionTimestamp,
  createDemoTemporalContext,
  type DeepReadonly,
  type DemoActionTimestamp,
  type DemoTemporalContext,
  type FinanceDataset,
} from "@johnshandux/ledger-synthetic-finance";
import {
  bankFinanceEnvironment,
  bankLegacyTestTemporalContext,
} from "../src/finance/environment";
import type { BankRuntimeData } from "../src/finance/runtime-data";
import {
  bankEphemeralReducer,
  createBankEphemeralState,
  type BankEphemeralAction,
  type BankEphemeralState,
} from "../src/state/ephemeral-state";
import { BankOrganisationProvider } from "./BankOrganisationProvider";

const BankStateContext = createContext<BankEphemeralState | undefined>(undefined);
const BankDispatchContext = createContext<Dispatch<BankEphemeralAction> | undefined>(
  undefined,
);
const DemoTemporalContextValue = createContext<DemoTemporalContext | undefined>(undefined);
const DemoActionTimestampContext = createContext<(() => DemoActionTimestamp) | undefined>(undefined);
const BankRuntimeDataContext = createContext<BankRuntimeData | undefined>(undefined);

type BankStateProviderProps = Readonly<{
  children: ReactNode;
  baseline?: DeepReadonly<FinanceDataset>;
  temporalContext?: DemoTemporalContext;
  runtimeData?: BankRuntimeData;
  actionTimeSource?: () => Date;
}>;

const systemActionTimeSource = () => new Date();
const browserTemporalContextKey = "__ledgerDemoTemporalContext";

function retainApplicationTemporalContext(candidate: DemoTemporalContext): DemoTemporalContext {
  if (typeof window === "undefined") return candidate;
  const applicationWindow = window as Window & {
    [browserTemporalContextKey]?: DemoTemporalContext;
  };
  const retained = applicationWindow[browserTemporalContextKey];
  if (!retained) {
    applicationWindow[browserTemporalContextKey] = candidate;
    return candidate;
  }
  if (
    Object.isFrozen(retained)
    && Object.isFrozen(retained.financialValuation)
    && Object.isFrozen(retained.generationConfig)
  ) return retained;
  const immutable = createDemoTemporalContext({
    referenceInstant: retained.referenceInstant,
    seed: retained.seed,
    generatorVersion: retained.generatorVersion,
    financialValuation: retained.financialValuation,
    generationConfig: retained.generationConfig,
  });
  applicationWindow[browserTemporalContextKey] = immutable;
  return immutable;
}

export function BankStateProvider({
  children,
  baseline = bankFinanceEnvironment,
  temporalContext = bankLegacyTestTemporalContext,
  runtimeData,
  actionTimeSource = systemActionTimeSource,
}: BankStateProviderProps) {
  const [state, dispatch] = useReducer(
    bankEphemeralReducer,
    baseline,
    createBankEphemeralState,
  );
  const initialTemporalContext = useRef(retainApplicationTemporalContext(temporalContext)).current;
  const initialActionTimeSource = useRef(actionTimeSource).current;
  const captureActionTimestamp = useCallback(
    () => captureDemoActionTimestamp(initialActionTimeSource()),
    [initialActionTimeSource],
  );

  return (
    <BankOrganisationProvider>
      <DemoTemporalContextValue value={initialTemporalContext}>
        <DemoActionTimestampContext value={captureActionTimestamp}>
          <BankRuntimeDataContext value={runtimeData}>
            <BankStateContext value={state}>
              <BankDispatchContext value={dispatch}>{children}</BankDispatchContext>
            </BankStateContext>
          </BankRuntimeDataContext>
        </DemoActionTimestampContext>
      </DemoTemporalContextValue>
    </BankOrganisationProvider>
  );
}

export function useBankState(): BankEphemeralState {
  const state = useContext(BankStateContext);
  if (!state) throw new Error("useBankState must be used within BankStateProvider.");
  return state;
}

export function useBankDispatch(): Dispatch<BankEphemeralAction> {
  const dispatch = useContext(BankDispatchContext);
  if (!dispatch) throw new Error("useBankDispatch must be used within BankStateProvider.");
  return dispatch;
}

export function useDemoTemporalContext(): DemoTemporalContext {
  const context = useContext(DemoTemporalContextValue);
  if (!context) throw new Error("useDemoTemporalContext must be used within BankStateProvider.");
  return context;
}

export function useCaptureActionTimestamp(): () => DemoActionTimestamp {
  const capture = useContext(DemoActionTimestampContext);
  if (!capture) throw new Error("useCaptureActionTimestamp must be used within BankStateProvider.");
  return capture;
}

export function useBankRuntimeData(): BankRuntimeData | undefined {
  return useContext(BankRuntimeDataContext);
}
