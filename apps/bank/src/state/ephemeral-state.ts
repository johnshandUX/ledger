import { applySettingsCommand, type SettingsCommand, type WorkspaceSettings } from "./workspace-settings";
import type {
  Account,
  BalanceSnapshot,
  Beneficiary,
  DeepReadonly,
  FinanceDataset,
  Payment,
  PaymentApproval,
  Transaction,
  User,
} from "@johnshandux/ledger-synthetic-finance";
import {
  executeImmediatePayment,
  type ExecuteImmediatePaymentCommand,
  type ImmediatePaymentExecutionContext,
  type ImmediatePaymentExecutionResult,
} from "../finance/immediate-payment";

export type OverlayPatch<Entity extends { id: string }> = Readonly<
  Partial<Omit<Entity, "id">>
>;

export type EntityOverlay<Entity extends { id: string }> = Readonly<{
  created: Readonly<Record<string, DeepReadonly<Entity>>>;
  createdOrder: readonly Entity["id"][];
  updated: Readonly<Record<string, OverlayPatch<Entity>>>;
  tombstones: Readonly<Record<string, true>>;
}>;

export type FinanceOverlay = Readonly<{
  accounts: EntityOverlay<Account>;
  balances: EntityOverlay<BalanceSnapshot>;
  beneficiaries: EntityOverlay<Beneficiary>;
  payments: EntityOverlay<Payment>;
  paymentApprovals: EntityOverlay<PaymentApproval>;
  transactions: EntityOverlay<Transaction>;
  users: EntityOverlay<User>;
}>;

export type FinanceOverlayCollection = keyof FinanceOverlay;

type OverlayEntityMap = {
  accounts: Account;
  balances: BalanceSnapshot;
  beneficiaries: Beneficiary;
  payments: Payment;
  paymentApprovals: PaymentApproval;
  transactions: Transaction;
  users: User;
};

type OverlayChange<Entity extends { id: string }> =
  | Readonly<{ kind: "create"; record: DeepReadonly<Entity> }>
  | Readonly<{ kind: "update"; id: Entity["id"]; changes: OverlayPatch<Entity> }>
  | Readonly<{ kind: "tombstone"; id: Entity["id"] }>;

type BankOverlayCollection = Exclude<FinanceOverlayCollection, "transactions">;

export type FinanceOverlayDelta = {
  [Collection in BankOverlayCollection]: Readonly<{
    collection: Collection;
    change: OverlayChange<OverlayEntityMap[Collection]>;
  }>;
}[BankOverlayCollection];

export type BankEphemeralState = Readonly<{
  baseline: DeepReadonly<FinanceDataset>;
  settings?: WorkspaceSettings;
  overlay: FinanceOverlay;
  paymentExecutions?: ReadonlyMap<string, ReadonlyMap<string, ImmediatePaymentExecutionResult>>;
}>;

export type BankEphemeralAction =
  | Readonly<{ type: "apply-overlay-delta"; delta: FinanceOverlayDelta }>
  | Readonly<{ type: "apply-overlay-deltas"; deltas: readonly FinanceOverlayDelta[] }>
  | Readonly<{ type: "reset-overlay" }>;

export type BankStateAction = BankEphemeralAction | { type: "configure-workspace"; organisation: string; user: string; command: SettingsCommand } | Readonly<{
  type: "execute-immediate-payment";
  command: ExecuteImmediatePaymentCommand;
  context: ImmediatePaymentExecutionContext;
}>;

function createEntityOverlay<Entity extends { id: string }>(): EntityOverlay<Entity> {
  return { created: {}, createdOrder: [], updated: {}, tombstones: {} };
}

export function createInitialFinanceOverlay(): FinanceOverlay {
  return {
    accounts: createEntityOverlay<Account>(),
    balances: createEntityOverlay<BalanceSnapshot>(),
    beneficiaries: createEntityOverlay<Beneficiary>(),
    payments: createEntityOverlay<Payment>(),
    paymentApprovals: createEntityOverlay<PaymentApproval>(),
    transactions: createEntityOverlay<Transaction>(),
    users: createEntityOverlay<User>(),
  };
}

export function createBankEphemeralState(
  baseline: DeepReadonly<FinanceDataset>,
): BankEphemeralState {
  return { baseline, overlay: createInitialFinanceOverlay() };
}

export function bankEphemeralReducer(
  state: BankEphemeralState,
  action: BankStateAction,
): BankEphemeralState {
  if (action.type === "configure-workspace") return applySettingsCommand(state, action.organisation, action.user, action.command);

  if (action.type === "reset-overlay") {
    return { baseline: state.baseline, overlay: createInitialFinanceOverlay() };
  }

  if (action.type === "execute-immediate-payment") {
    const { organisationId } = action.context;
    const receipts = state.paymentExecutions?.get(organisationId);
    if (receipts?.get(action.command.id)?.ok) return state;

    const result = executeImmediatePayment(action.command, state, action.context);
    const nextReceipts = new Map(receipts).set(action.command.id, result);
    const paymentExecutions = new Map(state.paymentExecutions).set(organisationId, nextReceipts);
    if (!result.ok) return { ...state, paymentExecutions };
    return {
      ...state,
      paymentExecutions,
      overlay: {
        ...state.overlay,
        payments: applyOverlayChange(state.overlay.payments, { kind: "create", record: result.payment }),
        transactions: applyOverlayChange(state.overlay.transactions, { kind: "create", record: result.transaction }),
      },
    };
  }

  if (action.type === "apply-overlay-deltas") {
    return action.deltas.reduce(
      (current, delta) => bankEphemeralReducer(current, { type: "apply-overlay-delta", delta }),
      state,
    );
  }

  const collection = action.delta.collection;
  const current = state.overlay[collection] as EntityOverlay<{ id: string }>;
  const next = applyOverlayChange(current, action.delta.change as OverlayChange<{ id: string }>);

  return {
    ...state,
    overlay: { ...state.overlay, [collection]: next },
  };
}

function applyOverlayChange<Entity extends { id: string }>(
  overlay: EntityOverlay<Entity>,
  change: OverlayChange<Entity>,
): EntityOverlay<Entity> {
  if (change.kind === "create") {
    const id = change.record.id;
    return {
      created: { ...overlay.created, [id]: change.record },
      createdOrder: overlay.created[id]
        ? overlay.createdOrder
        : [...overlay.createdOrder, id],
      updated: withoutKey(overlay.updated, id),
      tombstones: withoutKey(overlay.tombstones, id),
    };
  }

  if (change.kind === "update") {
    const createdRecord = overlay.created[change.id];
    if (createdRecord) {
      return {
        ...overlay,
        created: {
          ...overlay.created,
          [change.id]: { ...createdRecord, ...change.changes },
        },
      };
    }

    return {
      ...overlay,
      updated: {
        ...overlay.updated,
        [change.id]: { ...overlay.updated[change.id], ...change.changes },
      },
    };
  }

  return {
    created: withoutKey(overlay.created, change.id),
    createdOrder: overlay.createdOrder.filter((id) => id !== change.id),
    updated: withoutKey(overlay.updated, change.id),
    tombstones: { ...overlay.tombstones, [change.id]: true },
  };
}

function withoutKey<Value>(
  record: Readonly<Record<string, Value>>,
  key: string,
): Readonly<Record<string, Value>> {
  if (!(key in record)) return record;
  const remaining: Record<string, Value> = { ...record };
  delete remaining[key];
  return remaining;
}
