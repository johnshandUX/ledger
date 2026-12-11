"use client";

import { useMemo } from "react";
import type { ReportingQueryData } from "../../src/reporting/query";
import { useBankState } from "../BankStateProvider";
import { useEffectiveAccounts, useEffectivePayments, useEffectiveTransactions } from "../useBankEffectiveState";

export function useReportingQueryData(): ReportingQueryData {
  const { baseline: { counterparties }, overlay } = useBankState();
  const accounts = useEffectiveAccounts();
  const payments = useEffectivePayments();
  const transactions = useEffectiveTransactions();
  const sessionTransactionIds = overlay.transactions.createdOrder;
  return useMemo(() => ({
    accounts, counterparties, payments, transactions, sessionTransactionIds,
  }), [accounts, counterparties, payments, transactions, sessionTransactionIds]);
}
