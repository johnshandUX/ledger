"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Alert, AlertDescription } from "@johnshandux/ledger-design-system";
import { getLatestBalanceForAccount } from "../../../src/finance/accounts";
import { BANK_BUSINESS_ID } from "../../../src/finance/environment";
import { isExternalGbpBeneficiary } from "../../../src/finance/immediate-payment";
import { getPaymentSourceEligibility } from "../../../src/finance/payment-sources";
import { maskAccountNumber } from "../../../src/presentation/payments";
import { useEffectiveAccounts, useEffectiveBalances, useEffectiveBeneficiaries } from "../../useBankEffectiveState";
import { canDefaultPaymentSource } from "../../../src/state/workspace-settings";
import { useBankState, useDemoTemporalContext, usePersonalSettings } from "../../BankStateProvider";
import { useBankOrganisation } from "../../BankOrganisationProvider";
import { PaymentsV2Prototype } from "../../dev/payments-v2/PaymentsV2Prototype";
import type { PrototypeAccount, PrototypeRecipient } from "../../dev/payments-v2/prototype-model";
import { ImmediatePaymentJourney, type PaymentRecipientDraft } from "./ImmediatePaymentJourney";

type PaymentsV2EntryProps = Readonly<{
  requestedSourceAccountId?: string;
  sourceAccountRequested: boolean;
}>;

export function PaymentsV2Entry(props: PaymentsV2EntryProps) {
  const { activeOrganisationId } = useBankOrganisation();
  if (activeOrganisationId === BANK_BUSINESS_ID) return <CaldermerePaymentEntry {...props} />;
  return <div className="page payments-v2-prototype-page">
    <section className="payments-v2-entry" aria-labelledby="payments-v2-unavailable">
      <header className="payments-v2-entry-heading"><h1 id="payments-v2-unavailable">Make a payment</h1></header>
      <Alert variant="warning"><AlertDescription>Immediate payments are only available for Caldermere.</AlertDescription></Alert>
      <div><Link className="ledger-link" href="/payments">Back to Payments</Link></div>
    </section>
  </div>;
}

function CaldermerePaymentEntry({
  requestedSourceAccountId,
  sourceAccountRequested,
}: PaymentsV2EntryProps) {
  const [draft, setDraft] = useState<PaymentRecipientDraft>({ recipientId: "", reference: "" });
  const commandId = useRef<string>(undefined);
  const state = useBankState();
  const { baseline } = state;
  const { activeMembership, activeOrganisationId } = useBankOrganisation();
  const { paymentAccount } = usePersonalSettings();
  const { businessDate: referenceDate } = useDemoTemporalContext();
  const effectiveAccounts = useEffectiveAccounts();
  const effectiveBalances = useEffectiveBalances();
  const effectiveBeneficiaries = useEffectiveBeneficiaries();
  const knownAccounts = [...baseline.accounts, ...effectiveAccounts];
  const resolvedRecipients: readonly PrototypeRecipient[] = effectiveBeneficiaries
    .filter(recipient => isExternalGbpBeneficiary(recipient, knownAccounts, baseline.counterparties))
    .map(recipient => ({ ...recipient, maskedIdentifier: maskAccountNumber(recipient.accountNumber), currency: "GBP" }));

  const accounts: PrototypeAccount[] = effectiveAccounts.flatMap((account) => {
    if (!getPaymentSourceEligibility(account).eligible || !account.accountNumber) return [];
    const balance = getLatestBalanceForAccount(effectiveBalances, account.id);
    if (!balance) return [];
    return [{
      id: account.id,
      name: account.name,
      maskedIdentifier: maskAccountNumber(account.accountNumber),
      currency: "GBP" as const,
      availableBalanceMinor: balance.availableBalanceMinor,
    }];
  });

  const requestedAccount = sourceAccountRequested
    ? effectiveAccounts.find(({ id }) => id === requestedSourceAccountId)
    : undefined;
  const requestedEligibility = requestedAccount
    ? getPaymentSourceEligibility(requestedAccount)
    : undefined;
  const requestedBalance = requestedAccount
    ? getLatestBalanceForAccount(effectiveBalances, requestedAccount.id)
    : undefined;
  const defaultAvailable = canDefaultPaymentSource(state, activeOrganisationId, activeMembership.userId)
    && accounts.some(account => account.id === paymentAccount);
  const sourceAccountSelectionError = !sourceAccountRequested
    ? paymentAccount && !defaultAvailable ? "Your default account is no longer available for payments. Choose another account." : undefined
    : !requestedAccount
      ? "The selected source account is unavailable. Choose an eligible account to continue."
      : requestedEligibility && !requestedEligibility.eligible
        ? `${requestedEligibility.reason} Choose an eligible account to continue.`
        : !requestedBalance
          ? "The selected account balance is unavailable. Choose another eligible account to continue."
          : undefined;
  const initialSourceAccountId = sourceAccountSelectionError
    ? undefined
    : sourceAccountRequested ? requestedSourceAccountId : defaultAvailable ? paymentAccount : undefined;

  return (
    <PaymentsV2Prototype
      accounts={accounts}
      referenceDate={referenceDate}
      initialSourceAccountId={initialSourceAccountId}
      requireSourceAccountSelection={Boolean(sourceAccountSelectionError)}
      sourceAccountSelectionError={sourceAccountSelectionError}
      renderImmediatePayment={(account, amountMinor, onBack) => <ImmediatePaymentJourney
        account={account}
        amountMinor={amountMinor}
        recipients={resolvedRecipients}
        draft={draft}
        onDraftChange={setDraft}
        getCommandId={() => {
          commandId.current ??= Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, "0")).join("");
          return commandId.current;
        }}
        onBack={onBack}
      />}
    />
  );
}
