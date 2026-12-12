import { BANK_BUSINESS_ID } from "../finance/environment";
import { getBankOrganisationAccess } from "../finance/organisations";
import { getPaymentSourceEligibility } from "../finance/payment-sources";
import { getLatestBalanceForAccount } from "../finance/accounts";
import { selectEffectiveAccountById, selectEffectiveBookedBalances, selectEffectiveUsers } from "./effective-state";
import type { BankEphemeralState } from "./ephemeral-state";

export const personalDefaults = {
  accountOrder: "default" as "default" | "source" | "account" | "account-descending",
  accountBalance: "available" as "available" | "current",
  showClosed: true,
  paymentAccount: "",
  reportPeriod: "last-month" as "last-month" | "last-three-complete-months",
  reportDelivery: "my-reports" as "my-reports" | "caldermere-finance-erp",
  estimatedMarkers: true,
};

type PersonalSettings = typeof personalDefaults;
export type ThresholdKind = "low" | "high";
type Thresholds = Partial<Record<ThresholdKind, number | null>>;
export type AccountConfiguration = { description?: string; thresholds?: Thresholds };
export type BusinessSettings = {
  accounts?: Readonly<Record<string, AccountConfiguration>>;
  defaults?: Readonly<Record<string, Thresholds>>;
  cashMinimum?: number | null;
};

export type WorkspaceSettings = {
  personal?: Readonly<Record<string, PersonalSettings>>;
  business?: BusinessSettings;
};

type PersonalChange = {
  [Key in keyof PersonalSettings]: { kind: Key; value: PersonalSettings[Key] }
}[keyof PersonalSettings];

export type SettingsCommand = PersonalChange
  | { kind: "nickname" | "description"; accountId: string; value: string }
  | { kind: "accountThreshold"; accountId: string; threshold: ThresholdKind; value: number | null | undefined }
  | { kind: "defaultThreshold"; currency: string; threshold: ThresholdKind; value: number | null }
  | { kind: "cashMinimum"; value: number | null };

export const personalKey = (organisation: string, user: string) => JSON.stringify([organisation, user]);

export function settingsPermission(state: BankEphemeralState, organisation: string, user: string, permission: string) {
  const membership = getBankOrganisationAccess(organisation, user)?.membership;
  const actor = selectEffectiveUsers({ baseline: state.baseline.users, overlay: state.overlay.users }).find(item => item.id === user);
  if (actor?.status !== "active" || !membership) return false;
  if (organisation !== BANK_BUSINESS_ID) return membership.role.permissionIds.includes(permission);
  return state.baseline.roles.some(role => role.businessId === organisation
    && actor.roleIds.includes(role.id) && role.permissionIds.includes(permission));
}

export function canConfigureBusiness(state: BankEphemeralState, organisation: string, user: string) {
  return organisation === BANK_BUSINESS_ID && settingsPermission(state, organisation, user, "permission-administration-manage");
}

export function canDefaultPaymentSource(state: BankEphemeralState, organisation: string, user: string) {
  return organisation === BANK_BUSINESS_ID && settingsPermission(state, organisation, user, "permission-payments-create");
}

export function resolveBalanceThreshold(settings: BusinessSettings | undefined, account: { id: string; currency: string }, kind: ThresholdKind) {
  const override = settings?.accounts?.[account.id]?.thresholds?.[kind];
  return override === undefined ? settings?.defaults?.[account.currency]?.[kind] ?? null : override;
}

export function monitoredBalance(settings: BusinessSettings | undefined, account: { id: string; currency: string; status: string }, available: number) {
  if (account.status === "closed") return [];
  const low = resolveBalanceThreshold(settings, account, "low");
  const high = resolveBalanceThreshold(settings, account, "high");
  return [
    ...(low !== null && available < low ? ["Below low balance threshold"] : []),
    ...(high !== null && available > high ? ["Above high balance threshold"] : []),
  ];
}

export function applySettingsCommand(state: BankEphemeralState, organisation: string, user: string, command: SettingsCommand): BankEphemeralState {
  const settings = state.settings ?? {};
  const key = personalKey(organisation, user);
  const personal = settings.personal?.[key] ?? personalDefaults;
  const business = settings.business ?? {};
  const saveBusiness = (next: BusinessSettings) => ({ ...state, settings: { ...settings, business: next } });
  const account = "accountId" in command ? selectEffectiveAccountById({ baseline: state.baseline.accounts, overlay: state.overlay.accounts }, command.accountId) : undefined;
  const canManage = canConfigureBusiness(state, organisation, user);
  const saveAccount = (changes: AccountConfiguration) => account && saveBusiness({
    ...business,
    accounts: { ...business.accounts, [account.id]: { ...business.accounts?.[account.id], ...changes } },
  }) || state;
  const validThreshold = (value: number | null | undefined) => value == null || Number.isSafeInteger(value);
  switch (command.kind) {
    case "nickname": {
      if (!canManage || !account || account.businessId !== organisation || command.value.trim().length > 80) return state;
      const original = state.baseline.accounts.find(item => item.id === account.id)?.name;
      const name = command.value.trim() || original;
      if (!name) return state;
      return { ...state, overlay: { ...state.overlay, accounts: {
        ...state.overlay.accounts,
        updated: { ...state.overlay.accounts.updated, [account.id]: { ...state.overlay.accounts.updated[account.id], name } },
      } } };
    }
    case "description":
      return canManage && account?.businessId === organisation && command.value.trim().length <= 240
        ? saveAccount({ description: command.value.trim() }) : state;
    case "accountThreshold":
      return canManage && account?.businessId === organisation && account.status !== "closed" && validThreshold(command.value)
        ? saveAccount({ thresholds: { ...business.accounts?.[account.id]?.thresholds, [command.threshold]: command.value } }) : state;
    case "defaultThreshold":
      return canManage && validThreshold(command.value) && state.baseline.accounts.some(item => item.businessId === organisation && item.currency === command.currency)
        ? saveBusiness({ ...business, defaults: { ...business.defaults, [command.currency]: { ...business.defaults?.[command.currency], [command.threshold]: command.value } } }) : state;
    case "cashMinimum":
      return canManage && validThreshold(command.value) ? saveBusiness({ ...business, cashMinimum: command.value }) : state;
    case "paymentAccount": {
      if (!canDefaultPaymentSource(state, organisation, user)) return state;
      if (command.value) {
        const source = selectEffectiveAccountById({ baseline: state.baseline.accounts, overlay: state.overlay.accounts }, command.value);
        if (!source || !getPaymentSourceEligibility(source).eligible || !getLatestBalanceForAccount(selectEffectiveBookedBalances(state), source.id)) return state;
      }
      break;
    }
  }
  if (!settingsPermission(state, organisation, user, "permission-accounts-view")) return state;
  return { ...state, settings: { ...settings, personal: {
    ...settings.personal, [key]: { ...personal, [command.kind]: command.value },
  } } };
}
