import { ProductShell } from "../ProductShell";
import { ExpensesExperience } from "./ExpensesExperience";
import "../accounts.css";
import "./expenses.css";

export default function ExpensesPage() {
  return <ProductShell activeRoute="expenses"><div className="page expenses-page">
    <header className="expenses-page-header"><h1>Expenses</h1></header>
    <div className="expenses-content">
      <ExpensesExperience />
    </div>
  </div></ProductShell>;
}
