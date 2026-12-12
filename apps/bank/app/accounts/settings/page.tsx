import { SettingsShell } from "../../workspace-settings/SettingsShell";
import { AccountsSettings } from "../../workspace-settings/AccountsSettings";

export const metadata = { title: "Accounts settings · Ledger Bank" };

export default function Page() {
  return <SettingsShell route="accounts" title="Accounts settings" description="Manage how your accounts are organised, displayed and monitored."
    backHref="/" backLabel="Back to Accounts"><AccountsSettings /></SettingsShell>;
}
