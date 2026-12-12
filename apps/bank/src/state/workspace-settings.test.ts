import { describe, expect, it } from "vitest";
import { BANK_BUSINESS_ID, bankFinanceEnvironment } from "../finance/environment";
import { MORGAN_BUSINESS_ID } from "../finance/organisations";
import { BANK_DEMO_USER_ID } from "../finance/users";
import { selectEffectiveAccountById, selectEffectiveBookedBalances } from "./effective-state";
import { bankEphemeralReducer, createBankEphemeralState } from "./ephemeral-state";
import { canDefaultPaymentSource, monitoredBalance, personalKey, resolveBalanceThreshold, type SettingsCommand } from "./workspace-settings";

const account = bankFinanceEnvironment.accounts.find(item => item.businessId === BANK_BUSINESS_ID && item.status === "active" && item.currency === "GBP" && item.accountType === "current")!;
const foreign = bankFinanceEnvironment.accounts.find(item => item.businessId === BANK_BUSINESS_ID && item.currency !== "GBP")!;
const fresh = () => createBankEphemeralState(bankFinanceEnvironment);
const edit = (state: ReturnType<typeof fresh>, command: SettingsCommand, organisation = BANK_BUSINESS_ID) =>
  bankEphemeralReducer(state, { type: "configure-workspace", organisation, user: BANK_DEMO_USER_ID, command });
const key = personalKey(BANK_BUSINESS_ID, BANK_DEMO_USER_ID);

describe("workspace settings overlay", () => {
  it("keeps account identity, booked balances and transactions intact when shared details change", () => {
    const state = fresh();
    const snapshot = structuredClone(state.baseline);
    const named = edit(state, { kind: "nickname", accountId: account.id, value: "  Operations  " });
    const described = edit(named, { kind: "description", accountId: account.id, value: "Supplier settlements" });
    expect(selectEffectiveAccountById({ baseline: state.baseline.accounts, overlay: described.overlay.accounts }, account.id)).toEqual({ ...account, name: "Operations" });
    expect(described.settings?.business?.accounts?.[account.id]?.description).toBe("Supplier settlements");
    expect(selectEffectiveBookedBalances(described)).toEqual(selectEffectiveBookedBalances(state));
    expect(described.overlay.transactions).toBe(state.overlay.transactions);
    expect(described.overlay.payments).toBe(state.overlay.payments);
    expect(described.baseline).toEqual(snapshot);
    expect(bankEphemeralReducer(described, { type: "reset-overlay" })).toEqual(state);
  });

  it("isolates personal preferences and prevents the viewer editing shared settings", () => {
    const state = edit(fresh(), { kind: "showClosed", value: false });
    const other = edit(state, { kind: "estimatedMarkers", value: false }, MORGAN_BUSINESS_ID);
    expect(other.settings?.personal?.[key]?.estimatedMarkers).toBe(true);
    expect(other.settings?.personal?.[personalKey(MORGAN_BUSINESS_ID, BANK_DEMO_USER_ID)]?.showClosed).toBe(true);
    expect(edit(other, { kind: "nickname", accountId: account.id, value: "Other" }, MORGAN_BUSINESS_ID)).toBe(other);
  });

  it("checks effective roles and validates the default payment source", () => {
    const state = fresh();
    const viewer = bankEphemeralReducer(state, { type: "apply-overlay-delta", delta: { collection: "users", change: { kind: "update", id: BANK_DEMO_USER_ID, changes: { roleIds: ["role-viewer"] } } } });
    const operator = bankEphemeralReducer(viewer, { type: "apply-overlay-delta", delta: { collection: "users", change: { kind: "update", id: BANK_DEMO_USER_ID, changes: { roleIds: ["role-payment-operator"] } } } });
    expect(edit(viewer, { kind: "paymentAccount", value: account.id })).toBe(viewer);
    expect(canDefaultPaymentSource(operator, BANK_BUSINESS_ID, BANK_DEMO_USER_ID)).toBe(true);
    expect(edit(operator, { kind: "paymentAccount", value: foreign.id })).toBe(operator);
    expect(edit(operator, { kind: "paymentAccount", value: account.id }).settings?.personal?.[key]?.paymentAccount).toBe(account.id);
    expect(edit(operator, { kind: "description", accountId: account.id, value: "Denied" })).toBe(operator);
  });

  it("uses currency-specific inheritance and respects custom and disabled thresholds", () => {
    const state = edit(fresh(), { kind: "defaultThreshold", currency: "GBP", threshold: "low", value: 100_00 });
    const business = state.settings?.business;
    expect(monitoredBalance(business, account, 90_00)).toEqual(["Below low balance threshold"]);
    expect(resolveBalanceThreshold(business, foreign, "low")).toBeNull();
    const off = edit(state, { kind: "accountThreshold", accountId: account.id, threshold: "low", value: null });
    expect(monitoredBalance(off.settings?.business, account, 90_00)).toEqual([]);
    const custom = edit(off, { kind: "accountThreshold", accountId: account.id, threshold: "low", value: 80_00 });
    expect(resolveBalanceThreshold(custom.settings?.business, account, "low")).toBe(80_00);
    const inherited = edit(custom, { kind: "accountThreshold", accountId: account.id, threshold: "low", value: undefined });
    expect(resolveBalanceThreshold(inherited.settings?.business, account, "low")).toBe(100_00);
    expect(edit(state, { kind: "defaultThreshold", currency: "GBP", threshold: "low", value: Infinity })).toBe(state);
  });
});
