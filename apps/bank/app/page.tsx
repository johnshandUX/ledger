import { PageHeader } from "@johnshandux/ledger-design-system";
import { SettingsAction } from "./workspace-settings/SettingsAction";
import Link from "next/link";
import "./accounts.css";
import { ProductShell } from "./ProductShell";
import { AccountsDataTable } from "./AccountsDataTable";
import { FinancialSummary } from "./FinancialSummary";

export default function Home() {
  return (
    <ProductShell activeRoute="accounts">
      <div className="page">
        <PageHeader className="accounts-page-header" identity={<h1>Accounts</h1>}
          utilityActions={<SettingsAction href="/accounts/settings" label="Accounts settings" />}
          primaryActions={<Link className="ledger-button ledger-button--primary" href="/payments/new">New payment</Link>} />

        <FinancialSummary />

        <section className="accounts-list">
          <AccountsDataTable />
        </section>
      </div>
    </ProductShell>
  );
}
