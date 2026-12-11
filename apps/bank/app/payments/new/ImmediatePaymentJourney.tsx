"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, AlertDescription, Button, Card, CardBody, Input, Select } from "@johnshandux/ledger-design-system";
import type { ImmediatePaymentExecutionResult } from "../../../src/finance/immediate-payment";
import { formatMinorCurrencyAmount } from "../../../src/presentation/money";
import { useExecuteImmediatePayment, useImmediatePaymentExecution } from "../../BankStateProvider";
import type { PrototypeAccount, PrototypeRecipient } from "../../dev/payments-v2/prototype-model";

export type PaymentRecipientDraft = Readonly<{ recipientId: string; reference: string }>;

type ImmediatePaymentJourneyProps = Readonly<{
  account: PrototypeAccount;
  amountMinor: number;
  recipients: readonly PrototypeRecipient[];
  draft: PaymentRecipientDraft;
  onDraftChange: (draft: PaymentRecipientDraft) => void;
  getCommandId: () => string;
  onBack: () => void;
}>;

export function ImmediatePaymentJourney({
  account, amountMinor, recipients, draft, onDraftChange, getCommandId, onBack,
}: ImmediatePaymentJourneyProps) {
  const [review, setReview] = useState<{ recipient: PrototypeRecipient; reference: string; commandId: string }>();
  const [validateDraft, setValidateDraft] = useState(false);
  const [attempt, setAttempt] = useState<{ previous?: ImmediatePaymentExecutionResult }>();
  const heading = useRef<HTMLHeadingElement>(null);
  const failure = useRef<HTMLDivElement>(null);
  const dispatchPending = useRef(false);
  const execute = useExecuteImmediatePayment();
  const receipt = useImmediatePaymentExecution(review?.commandId ?? "");
  const pending = Boolean(attempt && receipt === attempt.previous);
  const result = attempt && !pending ? receipt : undefined;
  const errors = result?.ok === false ? result.errors : undefined;
  const completed = result?.ok === true ? result.payment : undefined;
  const stage = completed ? "completed" : review ? "review" : "recipient";
  const recipient = recipients.find(({ id }) => id === draft.recipientId);
  const recipientError = validateDraft && !recipient ? "Choose a saved GBP recipient." : undefined;
  const referenceError = validateDraft && !draft.reference.trim() ? "Enter a payment reference." : undefined;

  useEffect(() => { heading.current?.focus(); }, [stage]);
  useEffect(() => {
    if (!result) return;
    dispatchPending.current = false;
    if (!result.ok) failure.current?.focus();
  }, [result]);

  function reviewPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidateDraft(true);
    const reference = draft.reference.trim();
    if (!recipient || !reference) {
      document.getElementById(recipient ? "payment-reference" : "payment-recipient")?.focus();
      return;
    }
    setReview({ recipient, reference, commandId: getCommandId() });
  }

  function confirmPayment() {
    if (!review || dispatchPending.current || pending || completed) return;
    dispatchPending.current = true;
    setAttempt({ previous: receipt });
    execute({
      id: review.commandId,
      sourceAccountId: account.id,
      beneficiaryId: review.recipient.id,
      amountMinor,
      currency: account.currency,
      reference: review.reference,
    });
  }

  return <div className="page payments-v2-prototype-page">
    <section className="payments-v2-entry" aria-labelledby="payment-journey-heading">
      <header className="payments-v2-entry-heading">
        <p>New payment</p>
        <h1 id="payment-journey-heading" ref={heading} tabIndex={-1}>
          {completed ? "Payment completed" : review ? "Review your payment" : "Choose a recipient"}
        </h1>
      </header>
      {review ? <>
        {completed && <Alert variant="success"><AlertDescription>Your payment has been sent.</AlertDescription></Alert>}
        {errors && <div tabIndex={-1} ref={failure}>
          <Alert variant="error" role="alert">
            <AlertDescription>{errors.map(error => error.message).join(" ")}</AlertDescription>
          </Alert>
        </div>}
        <Card>
          <CardBody>
            <dl className="payments-v2-instruction">
              <div><dt>From account</dt><dd>{account.name} <span className="financial-value">{account.maskedIdentifier}</span></dd></div>
              <div><dt>Recipient</dt><dd>{review.recipient.name}
                <span>{review.recipient.accountName !== review.recipient.name && <>{review.recipient.accountName} · </>}
                  <span className="financial-value"><span className="payments-v2-destination-id">{review.recipient.sortCode}</span>
                    {" · "}<span className="payments-v2-destination-id">{review.recipient.maskedIdentifier}</span></span>
                </span>
              </dd></div>
              <div><dt>Amount</dt><dd className="financial-value">{formatMinorCurrencyAmount(completed?.amountMinor ?? amountMinor, account.currency)} GBP</dd></div>
              <div><dt>Payment reference</dt><dd>{completed?.reference ?? review.reference}</dd></div>
              <div><dt>Timing</dt><dd>Immediate</dd></div>
            </dl>
          </CardBody>
        </Card>
        {completed ? <div className="payments-v2-journey-actions">
          <Link className="ledger-button ledger-button--secondary" href="/payments">Back to Payments</Link>
          <Link className="ledger-button ledger-button--primary" href={`/payments/${completed.id}`}>View payment details</Link>
        </div> : <div className="payments-v2-journey-actions">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => {
            setAttempt(undefined);
            setReview(undefined);
          }}>Back</Button>
          <Button type="button" disabled={pending} onClick={confirmPayment}>
            {pending ? "Confirming payment…" : "Confirm payment"}
          </Button>
        </div>}
      </> : <form className="payments-v2-mode-content" onSubmit={reviewPayment} noValidate>
        {recipients.length === 0 && <Alert variant="warning">
          <AlertDescription>No eligible saved GBP recipients are available.</AlertDescription>
        </Alert>}
        <Select
          id="payment-recipient"
          label="Saved recipient"
          placeholder="Select a recipient"
          options={recipients.map(saved => ({ value: saved.id, label: `${saved.name} · ${saved.maskedIdentifier}` }))}
          value={recipient?.id ?? ""}
          error={recipientError}
          onChange={event => onDraftChange({ ...draft, recipientId: event.currentTarget.value })}
          required
        />
        <Input
          id="payment-reference"
          label="Payment reference"
          value={draft.reference}
          error={referenceError}
          onChange={event => onDraftChange({ ...draft, reference: event.currentTarget.value })}
          required
        />
        <div className="payments-v2-journey-actions">
          <Button type="button" variant="secondary" onClick={onBack}>Back</Button>
          <Button type="submit" disabled={recipients.length === 0}>Review payment</Button>
        </div>
      </form>}
    </section>
  </div>;
}
