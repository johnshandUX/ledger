"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { FinanceDataset } from "@johnshandux/ledger-synthetic-finance";
import { useBankState, useDemoTemporalContext } from "../../../BankStateProvider";
import { createExpenseReportingPeriod, getExpenseTeamModel } from "../../expense-data";
import { ExpenseActivity, TeamCardholders, TeamCards, TeamFinancialSummary } from "../../expenses";

export function ExpenseTeamExperience({ teamId }: { teamId: string }) {
  const { baseline } = useBankState();
  const { businessDate } = useDemoTemporalContext();
  const model = useMemo(() => {
    const dataset = baseline as unknown as FinanceDataset;
    return getExpenseTeamModel(dataset, createExpenseReportingPeriod(dataset, businessDate), teamId);
  }, [baseline, businessDate, teamId]);
  if (!model) return <section className="state-panel"><h1>Team unavailable</h1><p>This expense team is not available in the current demo session.</p></section>;
  return <><nav className="breadcrumb" aria-label="Breadcrumb"><ol><li><Link className="ledger-link" href="/expenses">Expenses</Link></li><li aria-current="page">{model.team.name}</li></ol></nav><header className="expenses-page-header"><h1>{model.team.name}</h1></header><div className="expenses-content"><TeamFinancialSummary model={model} /><TeamCardholders model={model} /><TeamCards model={model} /><ExpenseActivity heading="Recent spending" includeTeam={false} items={model.recentTransactions} /></div></>;
}
