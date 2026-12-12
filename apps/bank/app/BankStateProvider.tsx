"use client";

import {
  useCallback,
  createContext,
  useContext,
  useMemo,
  useReducer,
  useState,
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
  BANK_BUSINESS_ID,
  bankFinanceEnvironment,
  bankLegacyTestTemporalContext,
} from "../src/finance/environment";
import type { ExecuteImmediatePaymentCommand } from "../src/finance/immediate-payment";
import type { BankRuntimeData } from "../src/finance/runtime-data";
import {
  bankEphemeralReducer,
  createBankEphemeralState,
  createInitialFinanceOverlay,
  type BankEphemeralAction,
  type BankEphemeralState,
  type BankStateAction,
} from "../src/state/ephemeral-state";
import { personalDefaults, personalKey, type SettingsCommand } from "../src/state/workspace-settings";
import { BankOrganisationProvider, useBankOrganisation } from "./BankOrganisationProvider";

const BankStateContext = createContext<BankEphemeralState | undefined>(undefined);
const BankDispatchContext = createContext<Dispatch<BankStateAction> | undefined>(
  undefined,
);
const DemoTemporalContextValue = createContext<DemoTemporalContext | undefined>(undefined);
const DemoActionTimestampContext = createContext<(() => DemoActionTimestamp) | undefined>(undefined);
const BankRuntimeDataContext = createContext<BankRuntimeData | undefined>(undefined);
const baselineOnlyOverlay = createInitialFinanceOverlay();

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
  const [initialTemporalContext] = useState(() => retainApplicationTemporalContext(temporalContext));
  const [initialActionTimeSource] = useState(() => actionTimeSource);
  const captureActionTimestamp = useCallback(
    () => captureDemoActionTimestamp(initialActionTimeSource()),
    [initialActionTimeSource],
  );

  return (
    <BankOrganisationProvider>
      <DemoTemporalContextValue value={initialTemporalContext}>
        <DemoActionTimestampContext value={captureActionTimestamp}>
          <BankRuntimeDataContext value={runtimeData}>
            <OrganisationScopedBankState state={state}>
              <BankDispatchContext value={dispatch}>{children}</BankDispatchContext>
            </OrganisationScopedBankState>
          </BankRuntimeDataContext>
        </DemoActionTimestampContext>
      </DemoTemporalContextValue>
    </BankOrganisationProvider>
  );
}

function OrganisationScopedBankState({ state, children }: { state: BankEphemeralState; children: ReactNode }) {
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const { baseline, overlay, paymentExecutions, settings } = state;
  const key = personalKey(activeOrganisationId, activeMembership.userId);
  const personal = settings?.personal?.[key];
  const business = activeOrganisationId === BANK_BUSINESS_ID ? settings?.business : undefined;
  const visibleOverlay = activeOrganisationId === BANK_BUSINESS_ID ? overlay : baselineOnlyOverlay;
  const receipts = paymentExecutions?.get(activeOrganisationId);
  const visibleState = useMemo(() => ({
    baseline,
    overlay: visibleOverlay,
    settings: { personal: personal && { [key]: personal }, business },
    paymentExecutions: receipts && new Map([[activeOrganisationId, receipts]]),
  }), [activeOrganisationId, baseline, visibleOverlay, receipts, key, personal, business]);
  return <BankStateContext value={visibleState}>{children}</BankStateContext>;
}

export function useBankState(): BankEphemeralState {
  const state = useContext(BankStateContext);
  if (!state) throw new Error("useBankState must be used within BankStateProvider.");
  return state;
}

export function useBankDispatch(): Dispatch<BankEphemeralAction> {
  return useBankStateDispatch();
}

function useBankStateDispatch(): Dispatch<BankStateAction> {
  const dispatch = useContext(BankDispatchContext);
  if (!dispatch) throw new Error("useBankDispatch must be used within BankStateProvider.");
  return dispatch;
}

export function useExecuteImmediatePayment() {
  const dispatch = useBankStateDispatch();
  const temporalContext = useDemoTemporalContext();
  const { getActiveOrganisationAccess } = useBankOrganisation();
  return useCallback((command: ExecuteImmediatePaymentCommand) => {
    const { business, membership } = getActiveOrganisationAccess();
    dispatch({
      type: "execute-immediate-payment",
      command,
      context: { organisationId: business.id, actingUserId: membership.userId, temporalContext },
    });
  }, [dispatch, getActiveOrganisationAccess, temporalContext]);
}

export function useImmediatePaymentExecution(commandId: string) {
  const { activeOrganisationId } = useBankOrganisation();
  return useBankState().paymentExecutions?.get(activeOrganisationId)?.get(commandId);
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

export function usePersonalSettings() {
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  return useBankState().settings?.personal?.[personalKey(activeOrganisationId, activeMembership.userId)] ?? personalDefaults;
}

export function useConfigureWorkspace() {
  const dispatch = useBankStateDispatch();
  const { getActiveOrganisationAccess } = useBankOrganisation();
  return useCallback((command: SettingsCommand) => {
    const { business, membership } = getActiveOrganisationAccess();
    dispatch({ type: "configure-workspace", organisation: business.id, user: membership.userId, command });
  }, [dispatch, getActiveOrganisationAccess]);
}
