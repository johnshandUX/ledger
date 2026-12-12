"use client";

import Link from "next/link";
import { Alert, AlertDescription, Checkbox, SettingsRow, SettingsSection } from "@johnshandux/ledger-design-system";
import { getLatestBalanceForAccount } from "../../src/finance/accounts";
import { getPaymentSourceEligibility } from "../../src/finance/payment-sources";
import { maskAccountNumber } from "../../src/presentation/payments";
import { canConfigureBusiness, canDefaultPaymentSource, settingsPermission } from "../../src/state/workspace-settings";
import { useBankOrganisation } from "../BankOrganisationProvider";
import { useBankState, useConfigureWorkspace, usePersonalSettings } from "../BankStateProvider";
import { useEffectiveAccounts, useEffectiveBalances } from "../useBankEffectiveState";
import { businessGuidance, personalGuidance, PreferenceSelect, ThresholdForm } from "./SettingsForms";

export function PaymentPreferences() {
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const state = useBankState();
  const accounts = useEffectiveAccounts();
  const balances = useEffectiveBalances();
  const configure = useConfigureWorkspace();
  const { paymentAccount } = usePersonalSettings();
  const eligibleAccounts = accounts.filter(account => getPaymentSourceEligibility(account).eligible && getLatestBalanceForAccount(balances, account.id));
  const canChoose = canDefaultPaymentSource(state, activeOrganisationId, activeMembership.userId) && (eligibleAccounts.length > 0 || Boolean(paymentAccount));
  const unavailable = Boolean(paymentAccount) && !eligibleAccounts.some(account => account.id === paymentAccount);
  return <SettingsSection title="Payment preferences" guidance={personalGuidance}>
    <SettingsRow descriptionId="payment-default-help" label="Default payment account" description="Choose the account selected by default when making a payment.">
      {canChoose ? <PreferenceSelect descriptionId="payment-default-help" label="Default payment account" value={paymentAccount}
        hint={unavailable ? "This account is no longer available for payments. Choose another account." : undefined}
        options={[{ value: "", label: "No preference" }, ...(unavailable ? [{ value: paymentAccount, label: "Unavailable account", disabled: true }] : []), ...eligibleAccounts.map(account => ({
          value: account.id, label: `${account.name} · ${maskAccountNumber(account.accountNumber ?? "")}`,
        }))]} onChange={value => configure({ kind: "paymentAccount", value })} />
        : <p>There are no payment accounts available to select.</p>}
    </SettingsRow>
  </SettingsSection>;
}

export function ReportPreferences() {
  const { reportPeriod, reportDelivery } = usePersonalSettings();
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const state = useBankState();
  const configure = useConfigureWorkspace();
  if (!settingsPermission(state, activeOrganisationId, activeMembership.userId, "permission-accounts-view")) return <Alert variant="warning"><AlertDescription>Report preferences are unavailable for this user.</AlertDescription></Alert>;
  return <>
    <SettingsSection title="Report preferences" guidance={personalGuidance}>
      <SettingsRow descriptionId="report-period-help" label="Default reporting period" description="Choose the period selected by default when creating a report.">
        <PreferenceSelect descriptionId="report-period-help" label="Default reporting period" value={reportPeriod} options={[
          { value: "last-month", label: "Last month" },
          { value: "last-three-complete-months", label: "Last three complete months" },
        ]} onChange={value => configure({ kind: "reportPeriod", value })} />
      </SettingsRow>
    </SettingsSection>
    <SettingsSection title="Report delivery" guidance={personalGuidance}>
      <SettingsRow descriptionId="report-delivery-help" label="Default delivery destination" description="Choose where new recurring reports are delivered by default.">
        <PreferenceSelect descriptionId="report-delivery-help" label="Default delivery destination" value={reportDelivery} options={[
          { value: "my-reports", label: "My reports" },
          { value: "caldermere-finance-erp", label: "Caldermere Finance ERP" },
        ]} onChange={value => configure({ kind: "reportDelivery", value })} />
      </SettingsRow>
      <SettingsRow label="Connected reporting" description="View connected reporting destinations and processes.">
        <Link className="ledger-link" href="/reports?tab=connected">Go to Connected reporting</Link>
      </SettingsRow>
    </SettingsSection>
  </>;
}

export function CashflowPreferences() {
  const { estimatedMarkers } = usePersonalSettings();
  const configure = useConfigureWorkspace();
  const state = useBankState();
  const { activeOrganisationId, activeMembership } = useBankOrganisation();
  const minimum = state.settings?.business?.cashMinimum ?? null;
  if (!settingsPermission(state, activeOrganisationId, activeMembership.userId, "permission-accounts-view")) return <Alert variant="warning"><AlertDescription>Cashflow preferences are unavailable for this user.</AlertDescription></Alert>;
  return <>
    <SettingsSection title="Display preferences" guidance={personalGuidance}>
      <SettingsRow descriptionId="estimated-markers-help" label="Estimated cash movements" description="Choose whether to show estimated movement markers. Projected balances still include estimates.">
        <Checkbox aria-describedby="estimated-markers-help" label="Show estimated movement markers" checked={estimatedMarkers} onChange={event => configure({ kind: "estimatedMarkers", value: event.currentTarget.checked })} />
      </SettingsRow>
    </SettingsSection>
    {canConfigureBusiness(state, activeOrganisationId, activeMembership.userId) && <SettingsSection title="Cash monitoring" guidance={`${businessGuidance} Monitoring appears in the forecast during this demo session.`}>
      <SettingsRow descriptionId="cash-threshold-help" label="Minimum cash threshold" description="Show when forecast cash falls below this amount.">
        <ThresholdForm key={activeOrganisationId} descriptionId="cash-threshold-help" label="Minimum cash threshold" currency="GBP" value={minimum}
          onSave={value => configure({ kind: "cashMinimum", value: value ?? null })} />
      </SettingsRow>
    </SettingsSection>}
  </>;
}
