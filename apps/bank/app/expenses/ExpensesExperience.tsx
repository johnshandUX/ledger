"use client";

import { useMemo } from "react";
import type { FinanceDataset } from "@johnshandux/ledger-synthetic-finance";
import { useBankState, useDemoTemporalContext } from "../BankStateProvider";
import { createExpenseReportingPeriod, getExpensesOverviewModel } from "./expense-data";
import { ExpenseActivity, ExpenseAttention, ExpensesSummary, TeamSpendingList } from "./expenses";

export function ExpensesExperience() {
  const { baseline } = useBankState();
  const { businessDate } = useDemoTemporalContext();
  const model = useMemo(() => {
    const dataset = baseline as unknown as FinanceDataset;
    return getExpensesOverviewModel(dataset, createExpenseReportingPeriod(dataset, businessDate));
  }, [baseline, businessDate]);
  const periodLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Europe/London" }).format(new Date(`${businessDate}T12:00:00Z`));
  return <><ExpensesSummary summary={model.summary} /><ExpenseAttention summary={model.summary} /><TeamSpendingList teams={model.teams} periodLabel={periodLabel} /><ExpenseActivity items={model.recentTransactions} viewAllHref="/expenses/activity" /></>;
}
