import { PageHeader } from "@johnshandux/ledger-design-system";
import { SettingsAction } from "../workspace-settings/SettingsAction";
import { ProductShell } from "../ProductShell";
import { CashflowExperience } from "./CashflowExperience";
import "./cashflow.css";

export default function CashflowPage() {
  return (
    <ProductShell activeRoute="cashflow">
      <div className="cashflow-page">
        <PageHeader className="cashflow-page-header" identity={<h1>Cashflow</h1>}
          utilityActions={<SettingsAction href="/cashflow/settings" label="Cashflow settings" />} />
        <CashflowExperience />
      </div>
    </ProductShell>
  );
}
