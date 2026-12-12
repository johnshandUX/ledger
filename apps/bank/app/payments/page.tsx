import { PageHeader } from "@johnshandux/ledger-design-system";
import { SettingsAction } from "../workspace-settings/SettingsAction";
import "../accounts.css";
import "./payments.css";
import Link from "next/link";
import { ProductShell } from "../ProductShell";
import { EffectivePaymentsOverview } from "./EffectivePaymentsList";

export default function PaymentsPage() {
  return <ProductShell activeRoute="payments"><div className="page payments-page">
    <PageHeader className="payments-page-header" identity={<h1>Payments</h1>}
      utilityActions={<SettingsAction href="/payments/settings" label="Payments settings" />}
      primaryActions={<Link className="ledger-button ledger-button--primary payments-new-link" href="/payments/new">New payment</Link>} />
    <EffectivePaymentsOverview />
  </div></ProductShell>;
}
