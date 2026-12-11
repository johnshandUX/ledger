# Ledger Bank immediate GBP payment execution

Phases 0–2 were accepted by the Ledger project owner. The journey supports a simulated payment from an eligible Caldermere GBP account to an existing external GBP beneficiary. The [Ledger Bank Charter](LEDGER-BANK-CHARTER.md) and [EDS-001](EDS-001-ephemeral-demo-state.md) govern the design. The approach uses the existing in-memory Bank provider and immutable synthetic baseline. It requires no charter exception.

## Submission and execution

- The existing `submitPaymentInstruction` remains an instruction operation. It returns `processing` for immediate submission or `scheduled` for future submission, and may include a new beneficiary. It creates no booked transaction, approval, reservation or balance adjustment.
- The separate `executeImmediatePayment` command books a single immediate payment to an existing beneficiary. It validates the latest effective state and commits one `completed` payment and one booked debit in the same reducer transition. The PaymentsV2 confirmation invokes it and uses the command receipt to show completion or an error.

## State and reconciliation

The caller supplies a stable command ID for a confirmation attempt. The operation derives the payment and transaction IDs from it and links the debit through `Transaction.paymentId`. The reducer retains the receipt by organisation and command ID for the running session. Replaying a successful command returns the original outcome without booking again. A distinct ID can execute another intentional payment with identical commercial details when funds permit. IDs in use by baseline records or other instructions are rejected.

The transaction overlay records the monetary movement once. The effective transaction selector combines baseline records with session transactions. The effective balance selector resolves existing balance overlays as adjustments to starting snapshots, then applies only the session movements to the latest matching account and currency snapshots. The debit reduces both ledger and available amounts by the same integer minor-unit value. Baseline transaction amounts are already reflected in generated balance snapshots. A rejected execution can record a receipt, and leaves the finance overlay unchanged.

The command uses the active organisation and acting membership resolved by the provider. It requires Caldermere as both selected organisation and financial data source, and checks the effective acting user and payment-create permission. The independently authorised identity is Amelia Hart. The source and beneficiary must belong to the business. Internal account destinations, unsupported currencies and ineligible accounts are rejected. Morgan continues to see the shared immutable demonstration baseline. Caldermere's session overlay stays attached to Caldermere across profile switches.

## Frozen London booking day

Use the frozen demo reference instant as the anchor for the first booking and the previous session booking as the anchor for subsequent bookings. Advance by one millisecond where that still falls on the frozen London business day. At the day's final millisecond, use the overlay's recorded creation order to break ties between session bookings. The linked payment's creation and completion timestamps equal the debit's booking instant. Its value date is the frozen London business date. Later consumers that sort these bookings should keep creation order as the timestamp tie-break and use a London calendar date where they present or filter by booking day. The existing wall-clock action timestamp remains available for its current uses.

## Delivery boundary

Phase 1 delivered the operation, provider and effective-state projections. Phase 2 connects PaymentsV2 and account history to this state. The account activity row links to the existing payment detail route.

Phase 3 reconciles Cashflow and Reporting with the same state. Cashflow adds eligible session postings to the frozen booking day's actuals alongside existing generated movements. The forecast opens from the effective ledger position and retains its existing confirmed commitments and independent estimates. An immediate completed payment enters the forecast through the opening balance.

Assisted coverage, preview and CSV generation query the same effective transaction and payment records. Account history and Reporting agree on the London booking date and use session creation order when timestamps tie. Generated reports retain their output snapshots. Saved reports and assisted handoffs are scoped to the selected organisation.

Layout-owned state survives client navigation. A full browser refresh clears the payment overlay and session report outputs and regenerates the baseline. Approvals, scheduled execution, transfers, FX and international payments remain outside this increment.

## Release preparation

The accepted consolidated baseline is `ledger-bank-consolidated-v1.0` at `f9d7d4c`. The payment loop extends its Bank workspaces and architecture records. The Synthetic Finance generator, Design System package, lockfile and LedgerOS site remain at that baseline.

One successful immediate execution creates one completed payment and one booked debit. That debit is the source for the account and liquidity changes, the eligible Cashflow actual and the transaction activity report row. Cashflow continues to use its narrower eligible GBP ledger scope. The app resolves existing baseline balance differences before applying session transactions. Saved CSVs are point-in-time outputs, and report creation metadata uses the action clock while transaction rows use the frozen London booking date.

The active Caldermere profile and authorised Amelia Hart identity are required to execute. The Morgan profile keeps its existing read-only sample view and cannot access Caldermere's session activity or report outputs. Payments to new beneficiaries, multiple recipients, scheduled execution, approvals, transfers, fees and foreign-currency execution are outside the delivered journey. The demo has no durable persistence, external payment service or background execution.

For a reproducible regression, start at `LEDGER_DEMO_REFERENCE_INSTANT=2030-06-30T23:30:00.000Z` and book two immediate GBP payments. Verify a London booking date of 1 July, one debit per command, cumulative balances and forecast shifts, preserved future movements, and saved report snapshots with zero, one and two matching rows. Remove the override for the stakeholder demonstration and hosted release.

The proposed commit is `feat(bank): complete the immediate GBP payment loop` with annotated tag `ledger-bank-payment-loop-v1.0`. The proposed deployment target is the existing dedicated [Ledger Bank Vercel deployment](https://bank-seven-delta.vercel.app), rooted at `apps/bank` and built with the existing workspace build command. After human visual approval and explicit release authorisation, verify the authorised commit in a preview, then promote the verified commit through the existing Bank production deployment workflow and smoke-test the five connected experiences. Keep the previous production deployment available for rollback. Prepare these steps without creating a commit, tag or deployment before the gate.

The local production bundle was built with Next.js Webpack and exercised in Chromium using the default reference clock. The standard Turbopack command needs confirmation in the authorised Vercel preview because local execution hit font access and worker-port restrictions. Full Bank lint still flags the unchanged temporal-context test. The unchanged Design System Storybook browser suite still fails its responsive navigation overlay assertion and loses its browser connection before completing. Track those baseline checks separately from the payment loop.
