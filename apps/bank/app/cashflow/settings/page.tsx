import { SettingsShell } from "../../workspace-settings/SettingsShell";
import { CashflowPreferences } from "../../workspace-settings/WorkspacePreferences";

export const metadata = { title: "Cashflow settings · Ledger Bank" };

export default function Page() {
  return <SettingsShell route="cashflow" title="Cashflow settings" description="Manage how your cashflow information and forecasts are displayed."
    backHref="/cashflow" backLabel="Back to Cashflow"><CashflowPreferences /></SettingsShell>;
}
