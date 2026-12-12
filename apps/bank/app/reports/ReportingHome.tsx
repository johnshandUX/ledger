import { PageHeader } from "@johnshandux/ledger-design-system";
import { SettingsAction } from "../workspace-settings/SettingsAction";
import { Suspense } from "react";
import { ReportRequestInput } from "./ReportRequestInput";
import { ReportingHeaderAction } from "./ReportingHeaderAction";
import { ReportingWorkspace } from "./ReportingWorkspace";

export function ReportingHome() {
  return <div className="page reporting-page">
    <PageHeader className="reporting-page-header"
      identity={<h1>Reporting</h1>}
      utilityActions={<SettingsAction href="/reports/settings" label="Reports settings" />}
      primaryActions={<ReportingHeaderAction />} />
    <div className="reporting-content"><ReportRequestInput /><Suspense fallback={null}><ReportingWorkspace /></Suspense></div>
  </div>;
}
