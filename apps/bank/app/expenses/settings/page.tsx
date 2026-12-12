import { SettingsShell } from "../../workspace-settings/SettingsShell";
import { SettingsEmptyState } from "@johnshandux/ledger-design-system";

export const metadata = { title: "Expenses settings · Ledger Bank" };

export default function Page() {
  return <SettingsShell route="expenses" title="Expenses settings" description="Manage how your business organises, controls and monitors spending."
    backHref="/expenses" backLabel="Back to Expenses"><SettingsEmptyState /></SettingsShell>;
}
