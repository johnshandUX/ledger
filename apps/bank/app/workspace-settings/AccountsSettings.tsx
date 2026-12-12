"use client";

import { Alert, AlertDescription, Checkbox, SettingsRow, SettingsSection } from "@johnshandux/ledger-design-system";
import { canConfigureBusiness, settingsPermission } from "../../src/state/workspace-settings";
import { formatAccountType } from "../../src/presentation/accountDetail";
import { maskAccountNumber } from "../../src/presentation/payments";
import { useBankOrganisation } from "../BankOrganisationProvider";
import { useBankState, useConfigureWorkspace, usePersonalSettings } from "../BankStateProvider";
import { useEffectiveAccounts, useEffectiveAccountById } from "../useBankEffectiveState";
import { AccountTextField, businessGuidance, personalGuidance, PreferenceSelect, ThresholdForm } from "./SettingsForms";
import { SettingsShell } from "./SettingsShell";

const thresholdKinds = ["low", "high"] as const;
const thresholdLabel = { low: "Low balance", high: "High balance" } as const;

export function AccountsSettings() {
  const preferences = usePersonalSettings();
  const configure = useConfigureWorkspace();
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const state = useBankState();
  const accounts = useEffectiveAccounts();
  const currencies = [...new Set(accounts.filter(account => account.businessId === activeOrganisationId).map(account => account.currency))].sort();
  if (!settingsPermission(state, activeOrganisationId, activeMembership.userId, "permission-accounts-view")) return <Alert variant="warning"><AlertDescription>Accounts preferences are unavailable for this user.</AlertDescription></Alert>;
  const canManage = canConfigureBusiness(state, activeOrganisationId, activeMembership.userId);
  return <>
    <SettingsSection title="Display preferences" guidance={personalGuidance}>
      <SettingsRow descriptionId="account-order-help" label="Account ordering" description="Choose the order in which your accounts appear.">
        <PreferenceSelect descriptionId="account-order-help" label="Account ordering" value={preferences.accountOrder}
          options={[{ value: "default", label: "Default for this layout" }, { value: "source", label: "Workspace account order" }, { value: "account", label: "Account name, A to Z" }, { value: "account-descending", label: "Account name, Z to A" }]}
          onChange={value => configure({ kind: "accountOrder", value })} />
      </SettingsRow>
      <SettingsRow descriptionId="account-balance-help" label="Balance display" description="Choose which account balance is shown by default.">
        <PreferenceSelect descriptionId="account-balance-help" label="Balance display" value={preferences.accountBalance}
          options={[{ value: "available", label: "Available balance" }, { value: "current", label: "Current balance" }]}
          onChange={value => configure({ kind: "accountBalance", value })} />
      </SettingsRow>
      <SettingsRow label="Show closed accounts"><Checkbox label="Include closed accounts in your account list." checked={preferences.showClosed}
        onChange={event => configure({ kind: "showClosed", value: event.currentTarget.checked })} /></SettingsRow>
    </SettingsSection>
    <SettingsSection title="Balance monitoring" guidance={`${businessGuidance} Thresholds are shown in Accounts during this demo session.`}>
      {canManage ? currencies.flatMap(currency => thresholdKinds.map(threshold => {
        const value = state.settings?.business?.defaults?.[currency]?.[threshold] ?? null;
        const label = `${thresholdLabel[threshold]} monitoring (${currency})`;
        return <SettingsRow key={label} descriptionId={`${currency}-${threshold}-monitoring-help`} label={label} description="Set the default for accounts in this currency.">
          <ThresholdForm descriptionId={`${currency}-${threshold}-monitoring-help`} label={label} currency={currency} value={value}
            onSave={amount => configure({ kind: "defaultThreshold", currency, threshold, value: amount ?? null })} />
        </SettingsRow>;
      })) : <SettingsRow label="Workspace thresholds"><p>You need administration access to update these thresholds.</p></SettingsRow>}
    </SettingsSection>
  </>;
}

export function AccountSettings({ accountId }: { accountId: string }) {
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  return <AccountSettingsContent key={`${activeOrganisationId}:${activeMembership.userId}:${accountId}`} accountId={accountId} />;
}

function AccountSettingsContent({ accountId }: { accountId: string }) {
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const state = useBankState();
  const configure = useConfigureWorkspace();
  const account = useEffectiveAccountById(accountId);
  const visible = account && settingsPermission(state, activeOrganisationId, activeMembership.userId, "permission-accounts-view");
  const editable = visible && account.businessId === activeOrganisationId && canConfigureBusiness(state, activeOrganisationId, activeMembership.userId);
  const original = state.baseline.accounts.find(item => item.id === accountId)?.name;
  const nickname = account?.name === original ? "" : account?.name ?? "";
  const detail = state.settings?.business?.accounts?.[accountId];
  return <SettingsShell route="accounts" title="Account settings" description="Manage the settings and preferences for this account."
    backHref={visible ? `/accounts/${accountId}` : "/"} backLabel={visible ? "Back to account details" : "Back to Accounts"}
    context={visible && <p><strong>{account.name}</strong> · {formatAccountType(account.accountType)}{account.accountNumber && ` · ${maskAccountNumber(account.accountNumber)}`}</p>}>
    {!visible ? <Alert variant="warning"><AlertDescription>This account is unavailable in the current demo session.</AlertDescription></Alert> : <>
      <SettingsSection title="Account details" guidance={editable ? businessGuidance : "You can view these details. Administration access is needed to make changes."}>
        <SettingsRow descriptionId="account-nickname-help" label="Account nickname" description="Give this account a name that is recognisable to your business.">
          {editable ? <AccountTextField descriptionId="account-nickname-help" label="Account nickname" value={nickname} maxLength={80} confirmation="Account nickname updated."
            normalize={value => value === original ? "" : value}
            onSave={value => configure({ kind: "nickname", accountId, value })} /> : nickname || "None"}
        </SettingsRow>
        <SettingsRow descriptionId="account-description-help" label="Account description" description="Describe what this account is used for.">
          {editable ? <AccountTextField descriptionId="account-description-help" label="Account description" value={detail?.description ?? ""} maxLength={240} multiline confirmation="Account description updated."
            onSave={value => configure({ kind: "description", accountId, value })} /> : detail?.description || "None"}
        </SettingsRow>
        <SettingsRow label="Bank-issued account name">{original ?? account.name}</SettingsRow>
      </SettingsSection>
      {editable && account.status !== "closed" && <SettingsSection title="Balance monitoring" guidance={`${businessGuidance} Thresholds are shown in Accounts during this demo session.`}>
        {thresholdKinds.map(threshold => {
          const value = detail?.thresholds?.[threshold];
          const label = `${thresholdLabel[threshold]} threshold`;
          return <SettingsRow key={label} descriptionId={`${threshold}-threshold-help`} label={label} description="Monitor the available balance for this account.">
            <ThresholdForm descriptionId={`${threshold}-threshold-help`} label={label} currency={account.currency} value={value} allowInheritance
              inherited={state.settings?.business?.defaults?.[account.currency]?.[threshold] ?? null}
              onSave={amount => configure({ kind: "accountThreshold", accountId, threshold, value: amount })} />
          </SettingsRow>;
        })}
      </SettingsSection>}
    </>}
  </SettingsShell>;
}
