"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Badge, Button, PageHeader } from "@johnshandux/ledger-design-system";

import { getLatestBalanceForAccount } from "../../../src/finance/accounts";
import { BANK_BUSINESS_ID } from "../../../src/finance/environment";
import { projectAccountTransactions, type BankTransaction } from "../../../src/finance/transactions";
import { getPaymentSourceEligibility } from "../../../src/finance/payment-sources";
import { formatAccountType, formatUpdatedAt } from "../../../src/presentation/accountDetail";
import { formatMinorCurrencyAmount } from "../../../src/presentation/money";
import { useEffectiveAccountById, useEffectiveBalances, useEffectivePayments, useEffectiveTransactions } from "../../useBankEffectiveState";
import { monitoredBalance } from "../../../src/state/workspace-settings";
import { useBankState } from "../../BankStateProvider";
import { useBankOrganisation } from "../../BankOrganisationProvider";
import { SettingsAction } from "../../workspace-settings/SettingsAction";
import { TransactionHistory } from "./TransactionHistory";

type AccountDetailsExperienceProps = Readonly<{
  accountId: string;
  transactions?: readonly BankTransaction[];
  initialSearchParams?: Record<string, string | string[] | undefined>;
}>;

export function AccountDetailsExperience({
  accountId,
  transactions,
  initialSearchParams = {},
}: AccountDetailsExperienceProps) {
  const account = useEffectiveAccountById(accountId);
  const { activeOrganisationId } = useBankOrganisation();
  const { baseline, overlay, settings } = useBankState();
  const payments = useEffectivePayments();
  const effectiveTransactions = useEffectiveTransactions();
  const sessionTransactionIds = overlay.transactions.createdOrder;
  const balances = useEffectiveBalances();
  const balance = getLatestBalanceForAccount(balances, accountId);
  const projectedTransactions = useMemo(() => transactions ?? projectAccountTransactions(
    accountId, effectiveTransactions, baseline.counterparties, payments, sessionTransactionIds,
  ), [accountId, baseline.counterparties, effectiveTransactions, payments, sessionTransactionIds, transactions]);

  if (!account || !balance) {
    return (
      <>
        <nav className="breadcrumb" aria-label="Breadcrumb"><ol><li><Link className="ledger-link" href="/">Accounts</Link></li><li aria-current="page">Account unavailable</li></ol></nav>
        <section className="state-panel account-unavailable">
          <h1>Account unavailable</h1>
          <p>This account is no longer available in the current demo session.</p>
        </section>
      </>
    );
  }

  const eligibility = getPaymentSourceEligibility(account);
  const paymentUnavailable = activeOrganisationId !== BANK_BUSINESS_ID
    ? "Immediate payments are only available for Caldermere."
    : eligibility.eligible ? undefined : eligibility.reason;
  const paymentExplanationId = `payment-eligibility-${account.id}`;

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb"><ol><li><Link className="ledger-link" href="/">Accounts</Link></li><li aria-current="page">{account.name}</li></ol></nav>

      <PageHeader className="account-header"
        identity={<>
          <p className="eyebrow">Account details</p>
          <h1>{account.name}</h1>
          {settings?.business?.accounts?.[accountId]?.description && <p className="account-description">{settings.business.accounts[accountId].description}</p>}
        </>}
        utilityActions={<SettingsAction href={`/accounts/${account.id}/settings`} label="Account settings" />}
        primaryActions={<div className="account-payment-action">
            {!paymentUnavailable ? (
              <Link
                className="ledger-button ledger-button--primary account-payment-link"
                href={`/payments/new?sourceAccountId=${encodeURIComponent(account.id)}`}
              >
                Make a payment
              </Link>
            ) : (
              <>
                <Button type="button" className="account-payment-button" disabled aria-describedby={paymentExplanationId}>
                  Make a payment
                </Button>
                <p id={paymentExplanationId}>{paymentUnavailable}</p>
              </>
            )}
        </div>} />

      <dl className="account-identity-details">
        <div><dt>Account type</dt><dd>{formatAccountType(account.accountType)}</dd></div>
        <div><dt>Currency</dt><dd>{account.currency}</dd></div>
        {account.sortCode && <div><dt>Sort code</dt><dd className="account-identifier">{account.sortCode}</dd></div>}
        {account.accountNumber && <div><dt>Account number</dt><dd className="account-identifier">{account.accountNumber}</dd></div>}
        {account.status !== "active" && <div><dt>Status</dt><dd className="account-status">{account.status}</dd></div>}
      </dl>

      <section className="balance-summary" aria-labelledby="balances-heading">
        <h2 id="balances-heading" className="visually-hidden">Financial position</h2>
        <div className="primary-balance"><span>Available balance</span><strong className="financial-value">{formatMinorCurrencyAmount(balance.availableBalanceMinor, account.currency)}</strong></div>
        <div className="secondary-balance"><span>Current balance</span><strong className="financial-value">{formatMinorCurrencyAmount(balance.ledgerBalanceMinor, account.currency)}</strong></div>
        <p>Updated {formatUpdatedAt(balance.asOf)}</p>
        {monitoredBalance(settings?.business, account, balance.availableBalanceMinor).map(status => <div key={status}><Badge variant="warning">{status}</Badge></div>)}
      </section>

      <section className="transactions" aria-labelledby="transactions-heading">
        <div className="section-heading"><h2 id="transactions-heading">Transaction history</h2></div>
        <TransactionHistory key={account.id} transactions={projectedTransactions} initialSearchParams={initialSearchParams} />
      </section>
    </>
  );
}
