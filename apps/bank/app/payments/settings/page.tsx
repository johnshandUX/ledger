import { SettingsShell } from "../../workspace-settings/SettingsShell";
import { PaymentPreferences } from "../../workspace-settings/WorkspacePreferences";

export const metadata = { title: "Payments settings · Ledger Bank" };

export default function Page() {
  return <SettingsShell route="payments" title="Payments settings" description="Manage your payment preferences, defaults and controls."
    backHref="/payments" backLabel="Back to Payments"><PaymentPreferences /></SettingsShell>;
}
