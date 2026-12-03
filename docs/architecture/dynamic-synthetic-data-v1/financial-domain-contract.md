# Financial domain contract

## Canonical internal model

The minimum proposed internal model is a financial event with one or more Caldermere-visible account postings. It is a customer-account subledger, not the bank's complete double-entry general ledger.

```ts
type CanonicalFinancialEvent = Readonly<{
  id: string;
  generatorVersion: string;
  classification:
    | "external-receipt" | "external-payment" | "internal-transfer"
    | "cross-currency-transfer" | "interest" | "charge" | "card-settlement"
    | "restricted-movement" | "adjustment" | "reversal";
  lifecycle: "planned" | "pending" | "booked" | "failed" | "cancelled" | "reversed";
  businessDate: string;
  occurrenceKey: string;
  postingIds: readonly string[];
  relatedPaymentId?: string;
  relatedTransferId?: string;
  relatedInvoiceId?: string;
  relatedCardSettlementId?: string;
  reversesEventId?: string;
}>;

type CustomerAccountPosting = Readonly<{
  id: string;
  eventId: string;
  accountId: string;
  amountMinor: number;             // signed safe integer: credit +, debit -
  currency: string;
  bookedAt: string;
  valueDate: string;
  status: "pending" | "booked" | "reversed";
  reversesPostingId?: string;
}>;
```

Names and exact shapes are specifications for a later phase. Existing public `Transaction`, `Payment`, `BalanceSnapshot`, `CardTransaction` and `ExpenseRecord` contracts should remain projections where practical.

External movements may have one posting inside Caldermere's visible account estate. Internal transfers require linked source and destination postings. Reversals are new events/postings linked to the original; booked historical facts are not edited in place.

## Stable identity and snapshot reproducibility

Generated event identity is derived from a canonical encoding of:

`generatorVersion + seed + organisationId + relationship/account scope + activityRuleId + businessDate + occurrenceKey`

Posting identity additionally includes the stable account/leg role. Hash/encoding details are a later implementation decision, but the canonical input and collision validation are contractual.

`occurrenceKey` is a rule-local semantic or slot key determined independently inside one activity-rule/date bucket, such as a stable invoice identity or `weekly-supplier-run:slot-02`. It must not be an ordinal assigned after generating unrelated events, depend on array position, or change because another rule consumed a dataset-wide PRNG value.

For the same complete temporal context, seed, generator version and configuration, generated records and relationships must be equivalent. IDs and immutable facts remain stable throughout a running application instance.

Different reference instants define different bounded snapshots. Records in their overlapping date ranges may remain stable when that falls naturally out of date-bucketed rules, but cross-context identity and byte-identical adjacent-day overlap are not product requirements. Newly completed events may enter, expired records may leave, and projections may change. No consumer may use cross-visit identity as a financial authority.

## Balance authority

Existing `BalanceSnapshot` exposes `ledgerBalanceMinor` and `availableBalanceMinor`; it does not define overdrafts, holds or openings. V1 adopts these meanings:

- **Opening booked balance:** booked balance immediately before the first included posting in a period.
- **Booked balance:** opening booked balance plus signed booked postings through a valuation point.
- **Ledger balance:** the workspace-facing snapshot of booked balance; synonymous with booked balance in V1.
- **Current balance:** presentation term only; adapters must map it explicitly to ledger/booked balance and must not create another stored value.
- **Available balance:** ledger balance adjusted for effective reservations/holds, restricted funds and an explicitly modelled overdraft facility.
- **Pending movement:** non-booked movement; excluded from ledger balance.
- **Reservation/hold:** explicit availability adjustment; it does not become a booked posting merely by existing.
- **Restricted funds:** booked funds not available for general spending; the current restricted account retains available zero.
- **Overdraft facility:** optional explicit account policy. None is approved in Phase 0, so generators must not rely on one.
- **Daily closing balance:** booked balance after all postings up to the policy-defined end of that London business date.
- **Current-day valuation balance:** booked balance through the frozen valuation instant when that instant is before the end of its London business date. It is not labelled an end-of-day close.

For each account and currency:

`opening booked balance + sum(booked signed postings) = closing booked balance`

The existing snapshots at `2026-10-07T09:00:00Z` are useful calibration evidence. They are not permanent daily closes or an origin from which all future balances must accumulate. No artificial balancing posting may force a target.

### Bounded rolling-window authority

The generator establishes each requested snapshot directly. It must not require event replay from a permanent origin.

Each account policy explicitly selects either:

- a controlled current/closing booked position, with the opening boundary derived by subtracting visible booked postings; or
- a controlled opening booked position, with the closing position derived by applying visible booked postings.

Both approaches obey the exact balance equation. Controlled positions are boundary facts, not transactions. They must be deterministic, credible for the account purpose and validated against intermediate non-negative, restricted and closed-account policies. If generated activity is incompatible with the boundary, adjust the boundary policy or activity rules deterministically; do not manufacture a balancing event.

For a non-negative account with ordered signed postings `p1...pn`, calculate the lowest cumulative posting prefix. The opening policy must provide at least the configured liquidity floor minus that lowest prefix. A controlled-current policy derives its desired close and opening, then applies any required deterministic liquidity buffer to both boundary values—not as a transaction—so the close/open equation and every intermediate balance remain valid. The buffer rule and floor are account-policy inputs and validation output, not hidden calibration.

Periodic checkpoints are not required. They are permitted only as a measured performance optimisation and may not become a competing financial authority.

Historical daily-close series contain completed prior business-day closes. For the current partial day, consumers either exclude the day from the close series or expose a separately labelled valuation-to-instant point. They must not present an intraday valuation as an end-of-day close.

Generation work is proportional to the configured historical and forecast windows, not to deployment age. Commercial rules should include credible inflow/outflow balance and explicit treasury/reserve policies; they must not secretly rebalance accounts. Material generator changes require a new version and calibration review.

Negative balances are not currently approved for any account. A later overdraft policy must identify eligible current accounts, limit and availability treatment before negative generation is permitted.

## Payments and booking

Existing statuses retain their meanings:

- `draft`: incomplete instruction; no posting;
- `awaiting-approval`: submitted but not authorised; no booked posting;
- `scheduled`: authorised for a future execution date; confirmed commitment, no booked posting;
- `processing`: execution underway; may have an explicit reservation but no principal booked posting;
- `completed`: terminal success with exactly the required booked posting/event relationship;
- `failed`: terminal failure; no principal booking, except an explicitly separate fee event;
- `cancelled`: terminal cancellation; no principal booking.

Individual payments are the only currently represented execution model. Batch semantics are not introduced by Phase 0. A completed payment's source account, currency and amount must match its booked debit posting. Duplicate event/payment relationships are invalid.

For V1, principal books only as the payment transitions atomically to `completed`. A processing payment cannot retain `processing` status after principal booking. Separately classified processing/service fees may book independently only when an approved policy explicitly models them and they must not be mistaken for principal.

## Transfers and FX

Same-currency internal transfers contain one linked debit and one linked credit of equal principal in the same currency, booked atomically. Fees are separate classified events/postings.

Cross-currency transfers store:

- source amount/currency;
- destination amount/currency;
- applied synthetic FX rate with an explicit quote convention and precision;
- deterministic rounding rule to destination minor units;
- separately represented fees;
- linked source and destination postings under one transfer identity.

Unequal currencies are never added together to assert zero. Each leg reconciles its own account; the relationship validates rate and rounding.

The minimum proposed relationship is:

```ts
type TransferRelationship = Readonly<{
  id: string;
  eventId: string;
  sourcePostingId: string;
  destinationPostingId: string;
  sourceAmountMinor: number;
  sourceCurrency: string;
  destinationAmountMinor: number;
  destinationCurrency: string;
  quoteConvention?: "destination-per-source";
  rateNumerator?: number;
  rateDenominator?: number;
  rounding?: "nearest-minor-unit-half-up";
  feeEventIds: readonly string[];
}>;
```

Same-currency relationships omit FX fields and require equal principal magnitudes. Cross-currency relationships require the quote, exact rational rate representation (or an equivalently exact future representation) and rounding policy.

For Cashflow, a transfer between two eligible accounts in the same aggregation currency nets to zero. A leg crossing the eligibility boundary changes eligible cash. Cross-currency Cashflow remains currency-scoped.

## Cards and expenses

The current card model does not specify debit, credit or charge funding. The dedicated Expense Card Settlement account and curated settlement description support, but do not prove, a commercial charge-card convention.

Proposed V1 convention, reopened for human approval under the charter: cards represent company commercial charge cards settled in aggregate from `account-expense-cards`. Settled card purchases/refunds drive Expenses. A separate settlement aggregate books against the bank account on a defined cadence and references the included settled card transactions. Authorisations and pending card transactions affect committed spend but do not book the bank account. Declines do neither. Reversals offset the relevant settled card transaction and settlement inclusion.

Expense records add workflow metadata, not a second financial amount. Cashflow counts bank settlement postings; Expenses counts eligible card transactions. No combined total may sum both representations as separate expenditure.

The previously approved convention was monthly settlement on the configured statement due date, adjusted to the next working day, with optional exceptional interim settlement only when explicitly generated. The charter review reopens whether that cadence is the minimum necessary convention for the existing Expenses experience. Phase 1 does not implement it. Before revised Phase 2 relationship work, the human owner must confirm the cadence and `netAmountMinor` must explicitly choose either positive settlement magnitude or signed funding-account effect; neither may remain ambiguous at runtime.

Synthetic FX rates are approved as deterministic values with an explicit quote convention and precision, followed by deterministic rounding to the destination currency's minor unit. The exact rate representation, precision and rounding API remain Phase 2 decisions; Phase 1 implements no FX conversion.

The minimum proposed relationship is:

```ts
type CardSettlementRelationship = Readonly<{
  id: string;
  settlementEventId: string;
  fundingAccountId: string;
  periodFrom: string;
  periodTo: string;
  currency: string;
  includedCardTransactionIds: readonly string[];
  netAmountMinor: number;
}>;
```

Each settled card transaction may belong to at most one non-reversed settlement relationship. The relationship's net amount must equal included settled purchases less included settled refunds, with issuer fees represented by separate event IDs rather than hidden in the net card principal.

## Cashflow

- Completed prior-day historical closes derive from booked eligible postings and their opening balance; a partial current day is a separately labelled valuation point or is excluded from the close series.
- Valuation balance equals eligible ledger balances at the frozen valuation instant.
- Forecast opening equals that valuation balance.
- Scheduled payments and other authorised future events are confirmed commitments.
- Expected but unauthorised receipts/expenditure are estimated assumptions.
- Uncertainty is an illustrative deterministic range over estimated assumptions only, not a statistical confidence interval.
- Internal transfers entirely within the eligible GBP population net to zero in aggregate.
- Boundary-crossing legs affect the eligible population.
- Existing eligibility remains active, unrestricted GBP accounts; ledger, not available, balance is the cash-position measure.

The underlying model supports 12 months of historical daily balances and 90 forecast days. Existing UI defaults remain approximately 90 historical days and 30 forecast days.

## Effective state and reporting

The immutable generated baseline, mutable per-application overlay and derived effective state remain distinct.

Named domain operations own atomic related deltas. A legitimate completion operation updates payment lifecycle, postings and effective balances atomically. Submission does not imply completion. Mutation IDs must be unique and operation retry with the same idempotency key must not duplicate financial effects.

Derived selectors are invalidated only by relevant collection revisions or references. Navigation preserves the provider and overlay. Full refresh discards the overlay and recreates the baseline for the newly resolved context.

Reports query effective records at generation time and store immutable output snapshots. Downloads do not re-query. Illustrative schedules remain records only; no job executes them.
