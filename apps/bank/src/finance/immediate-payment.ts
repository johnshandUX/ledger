import {
  calendarDateInTimeZone,
  type Account,
  type Beneficiary,
  type Counterparty,
  type DemoTemporalContext,
  type Payment,
  type Transaction,
} from "@johnshandux/ledger-synthetic-finance";
import {
  selectEffectiveAccounts,
  selectEffectiveBeneficiaries,
  selectEffectiveBookedBalances,
  selectEffectivePayments,
  selectEffectiveUsers,
} from "../state/effective-state";
import type { BankEphemeralState } from "../state/ephemeral-state";
import { getLatestBalanceForAccount } from "./accounts";
import { BANK_BUSINESS_ID } from "./environment";
import { getBankOrganisationAccess } from "./organisations";
import { validatePaymentInstruction, type PaymentOperationError } from "./payment-operations";
import { getPaymentSourceEligibility } from "./payment-sources";

export type ExecuteImmediatePaymentCommand = Readonly<{
  id: string;
  sourceAccountId: string;
  beneficiaryId: string;
  amountMinor: number;
  currency: "GBP";
  reference: string;
}>;

export type ImmediatePaymentExecutionContext = Readonly<{
  organisationId: string;
  actingUserId: string;
  temporalContext: DemoTemporalContext;
}>;

type ExecutionError = PaymentOperationError | Readonly<{
  code: "unsupported-organisation" | "invalid-command-id" | "invalid-balance" | "invalid-external-beneficiary";
  message: string;
}>;

export type ImmediatePaymentExecutionResult =
  | Readonly<{ ok: true; payment: Readonly<Payment>; transaction: Readonly<Transaction> }>
  | Readonly<{ ok: false; errors: readonly ExecutionError[] }>;

export function executeImmediatePayment(
  command: ExecuteImmediatePaymentCommand,
  state: BankEphemeralState,
  { organisationId, actingUserId, temporalContext }: ImmediatePaymentExecutionContext,
): ImmediatePaymentExecutionResult {
  const { baseline, overlay } = state;
  const access = getBankOrganisationAccess(organisationId, actingUserId);
  if (organisationId !== BANK_BUSINESS_ID
    || !baseline.businesses.some(({ id }) => id === BANK_BUSINESS_ID)) {
    return rejected("unsupported-organisation", "Immediate payments are only available for Caldermere.");
  }
  if (access?.financialDataSourceBusinessId !== BANK_BUSINESS_ID) {
    return rejected("independent-submission-not-authorised", "The acting user is not authorised for this organisation.");
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(command.id)) {
    return rejected("invalid-command-id", "A stable payment execution identifier is required.");
  }
  const paymentId = `payment-immediate-${command.id}`;
  const transactionId = `transaction-immediate-${command.id}`;
  if (baseline.payments.some(({ id }) => id === paymentId)
    || overlay.payments.created[paymentId] || overlay.payments.tombstones[paymentId]
    || overlay.transactions.created[transactionId]
    || baseline.transactions.some(({ id, paymentId: linkedId }) => id === transactionId || linkedId === paymentId)) {
    return rejected("duplicate-payment-id", "This payment has already been executed or its identifier is in use.");
  }

  const accounts = selectEffectiveAccounts({ baseline: baseline.accounts, overlay: overlay.accounts });
  const balances = selectEffectiveBookedBalances(state);
  const previousId = overlay.transactions.createdOrder.at(-1);
  const bookedAt = bookingInstant(temporalContext, previousId ? overlay.transactions.created[previousId]?.bookedAt : undefined);
  const validation = validatePaymentInstruction({
    id: paymentId,
    businessId: organisationId,
    actingUserId,
    sourceAccountId: command.sourceAccountId,
    amountMinor: command.amountMinor,
    currency: command.currency,
    reference: command.reference,
    execution: { kind: "immediate" },
    recipient: { kind: "existing", beneficiaryId: command.beneficiaryId },
  }, {
    baseline,
    accounts,
    balances,
    beneficiaries: selectEffectiveBeneficiaries({ baseline: baseline.beneficiaries, overlay: overlay.beneficiaries }),
    payments: selectEffectivePayments({ baseline: baseline.payments, overlay: overlay.payments }),
    users: selectEffectiveUsers({ baseline: baseline.users, overlay: overlay.users }),
  }, bookedAt);
  if (!validation.ok) return validation;

  const account = accounts.find(({ id }) => id === command.sourceAccountId)!;
  if (!getPaymentSourceEligibility(account).eligible) {
    return rejected("account-not-eligible", "This account cannot be used for the payment.");
  }
  const { beneficiary } = validation;
  if (!isExternalGbpBeneficiary(beneficiary, [...baseline.accounts, ...accounts], baseline.counterparties)) {
    return rejected("invalid-external-beneficiary", "Choose a valid external GBP beneficiary.");
  }
  const balance = getLatestBalanceForAccount(balances, account.id);
  if (!balance || !Number.isSafeInteger(balance.ledgerBalanceMinor)
    || !Number.isSafeInteger(balance.availableBalanceMinor)
    || !(Date.parse(balance.asOf) <= Date.parse(bookedAt))
    || !Number.isSafeInteger(balance.ledgerBalanceMinor - command.amountMinor)) {
    return rejected("invalid-balance", "This account balance cannot be used for the payment.");
  }

  const payment: Payment = {
    id: paymentId,
    businessId: organisationId,
    sourceAccountId: account.id,
    beneficiaryId: beneficiary.id,
    amountMinor: command.amountMinor,
    currency: "GBP",
    reference: command.reference.trim(),
    status: "completed",
    createdByUserId: actingUserId,
    createdAt: bookedAt,
    completedAt: bookedAt,
  };
  const transaction: Transaction = {
    id: transactionId,
    accountId: account.id,
    bookedAt,
    valueDate: temporalContext.businessDate,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    direction: "debit",
    description: beneficiary.name,
    paymentId: payment.id,
    ...(beneficiary.counterpartyId ? { counterpartyId: beneficiary.counterpartyId } : {}),
  };
  return { ok: true, payment, transaction };
}

export function isExternalGbpBeneficiary(
  beneficiary: Readonly<Beneficiary>,
  accounts: readonly Pick<Account, "accountNumber" | "sortCode">[],
  counterparties: readonly Pick<Counterparty, "id" | "businessId">[],
): boolean {
  const accountNumber = beneficiary.accountNumber.replace(/\s/g, "");
  const sortCode = beneficiary.sortCode?.replace(/[-\s]/g, "");
  return beneficiary.businessId === BANK_BUSINESS_ID && beneficiary.currency === "GBP"
    && /^\d{8}$/.test(accountNumber) && Boolean(sortCode && /^\d{6}$/.test(sortCode))
    && (!beneficiary.counterpartyId || counterparties.some(counterparty =>
      counterparty.id === beneficiary.counterpartyId && counterparty.businessId === beneficiary.businessId))
    && !accounts.some(destination => destination.accountNumber?.replace(/\s/g, "") === accountNumber
      && destination.sortCode?.replace(/[-\s]/g, "") === sortCode);
}

function rejected(code: ExecutionError["code"], message: string): ImmediatePaymentExecutionResult {
  return { ok: false, errors: [{ code, message }] };
}

function bookingInstant(context: DemoTemporalContext, previous?: string): string {
  const anchor = previous ?? context.referenceInstant;
  const ordered = new Date(Date.parse(anchor) + 1);
  // At the end of the frozen day, retain millisecond precision and use overlay creation order for ties.
  return calendarDateInTimeZone(ordered) === context.businessDate ? ordered.toISOString() : anchor;
}
