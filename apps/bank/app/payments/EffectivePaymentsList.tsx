"use client";

import { useMemo } from "react";
import { calendarDateInTimeZone } from "@johnshandux/ledger-synthetic-finance";
import { useEffectiveAccounts, useEffectiveBeneficiaries, useEffectivePaymentApprovals, useEffectivePayments } from "../useBankEffectiveState";
import { useBankState, useDemoTemporalContext } from "../BankStateProvider";
import type { BankPayment } from "../../src/finance/payments";
import { PaymentsDataTable } from "./PaymentsDataTable";

export function EffectivePaymentsOverview() {
  const { businessDate } = useDemoTemporalContext();
  const payments = useEffectivePayments();
  const accounts = useEffectiveAccounts();
  const beneficiaries = useEffectiveBeneficiaries();
  const approvals = useEffectivePaymentApprovals();
  const { overlay: { transactions } } = useBankState();
  const rows = useMemo(() => {
    const accountById = new Map(accounts.map((account) => [account.id, account]));
    const beneficiaryById = new Map(beneficiaries.map((beneficiary) => [beneficiary.id, beneficiary]));
    const sessionOrder = new Map(transactions.createdOrder.map((id, index) => [transactions.created[id]?.paymentId, index]));
    return payments.flatMap((payment) => {
      const sourceAccount = accountById.get(payment.sourceAccountId);
      const beneficiary = beneficiaryById.get(payment.beneficiaryId);
      return sourceAccount && beneficiary
        ? [{ ...payment, sourceAccount, beneficiary, sessionOrder: sessionOrder.get(payment.id) } as BankPayment]
        : [];
    });
  }, [accounts, beneficiaries, payments, transactions]);
  const inProgress = payments.filter(({ status }) => ["scheduled", "processing"].includes(status));
  const outstandingApprovals = approvals.filter(({ status }) => status === "pending");
  const paymentsAwaitingApproval = new Set(outstandingApprovals.map(({ paymentId }) => paymentId)).size;
  const completedToday = payments.filter(({ status, completedAt }) =>
    status === "completed" && completedAt && calendarDateInTimeZone(completedAt) === businessDate,
  ).length;

  return <>
    <section className="payment-summary" aria-labelledby="payment-summary-heading">
      <h2 id="payment-summary-heading" className="visually-hidden">Payment summary</h2>
      <div className="payment-summary-primary">
        <strong className="payment-summary-value financial-value">{inProgress.length}</strong>
        <span>Payments in progress</span>
        <p>{inProgress.filter(({ status }) => status === "scheduled").length} scheduled · {inProgress.filter(({ status }) => status === "processing").length} processing</p>
      </div>
      <div className="payment-summary-approvals">
        <strong className="payment-summary-value financial-value">{outstandingApprovals.length}</strong>
        <span>Outstanding approvals</span>
        <p>Across {paymentsAwaitingApproval} payments</p>
      </div>
      <div className="payment-summary-secondary">
        <div>
          <strong className="payment-summary-value financial-value">{payments.filter(({ status }) => status === "failed").length}</strong>
          <span>Failed</span>
        </div>
        <div>
          <strong className="payment-summary-value financial-value">{completedToday}</strong>
          <span>Completed today</span>
        </div>
      </div>
    </section>
    <section className="payment-list" aria-labelledby="payment-list-heading"><h2 id="payment-list-heading" className="visually-hidden">Payments</h2><div className="accounts-heading"><span>{rows.length} payments</span></div><PaymentsDataTable payments={rows} /></section>
  </>;
}
