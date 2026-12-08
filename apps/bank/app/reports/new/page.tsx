import "../../accounts.css";
import { ProductShell } from "../../ProductShell";
import { ReportCreationWorkspace } from "./ReportCreationWorkspace";
import "./report-create.css";

export default function NewReportPage() {
  return <ProductShell activeRoute="reports"><ReportCreationWorkspace /></ProductShell>;
}
