import { ProductShell } from "../ProductShell";
import { CashflowExperience } from "./CashflowExperience";
import "./cashflow.css";

export default function CashflowPage() {
  return (
    <ProductShell activeRoute="cashflow">
      <div className="cashflow-page">
        <header className="cashflow-page-header">
          <h1>Cashflow</h1>
        </header>
        <CashflowExperience />
      </div>
    </ProductShell>
  );
}
