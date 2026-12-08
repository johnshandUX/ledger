import { ProductShell } from "../../../ProductShell";
import { ExpenseTeamExperience } from "./ExpenseTeamExperience";
import "../../../accounts.css";
import "../../expenses.css";

export default async function ExpenseTeamPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  if (!caldermereDataset.expenseTeams.some(team => team.id === teamId)) notFound();
  return <ProductShell activeRoute="expenses"><div className="page expenses-page expenses-team-page">
    <ExpenseTeamExperience teamId={teamId} />
  </div></ProductShell>;
}
import { notFound } from "next/navigation";
import { caldermereDataset } from "@johnshandux/ledger-synthetic-finance";
