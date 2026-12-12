import { PageHeader } from "@johnshandux/ledger-design-system";
import { SettingsAction } from "../workspace-settings/SettingsAction";
import { ProductShell } from "../ProductShell";
import { ExpensesExperience } from "./ExpensesExperience";
import "../accounts.css";
import "./expenses.css";

export default function ExpensesPage() {
  return <ProductShell activeRoute="expenses"><div className="page expenses-page">
    <PageHeader className="expenses-page-header" identity={<h1>Expenses</h1>}
      utilityActions={<SettingsAction href="/expenses/settings" label="Expenses settings" />} />
    <div className="expenses-content">
      <ExpensesExperience />
    </div>
  </div></ProductShell>;
}
