import { SettingsShell } from "../../workspace-settings/SettingsShell";
import { ReportPreferences } from "../../workspace-settings/WorkspacePreferences";

export const metadata = { title: "Reports settings · Ledger Bank" };

export default function Page() {
  return <SettingsShell route="reports" title="Reports settings" description="Manage your reporting preferences and default configurations."
    backHref="/reports" backLabel="Back to Reports"><ReportPreferences /></SettingsShell>;
}
