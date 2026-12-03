# Phase 2 implementation record — bounded full-estate snapshot

Status: implemented in isolation for human review. Production Bank activation is not included.

## Charter alignment

This implementation follows the [Ledger Bank Product and Architecture Charter](../LEDGER-BANK-CHARTER.md): it creates one deterministic, ephemeral, experience-oriented snapshot around the injected reference instant. Work is proportional to the 12-month history and 90-day forecast, not elapsed years. It adds no persistence, jobs, full bank ledger or customer interface.

The earlier seven-account pilot's event/posting contracts, exact minor-unit arithmetic, transfer relationships, FX convention and invariant techniques are retained. Its permanent 2025 calibration origin, elapsed-year replay, rolling checkpoints, cross-visit overlap requirement and exceptional fixed-date plant deposit are not used by the bounded generator.

## Snapshot authority

`createCaldermereBoundedSnapshot(context)` requires `context-reference` financial valuation and resolves no clock. It retains all Caldermere organisation, account, user, cardholder, card, team, counterparty and beneficiary identities. The snapshot contains:

- canonical booked events and signed customer-account postings;
- exact account boundary positions and projected balances/transactions;
- structurally paired GBP and GBP/USD treasury transfers;
- completed and current outstanding Payments;
- current card transactions, expense workflow records and monthly aggregate card settlements;
- reconciled GBP Cashflow history and separately classified forecast movements;
- reporting-ready transactions and indexes; and
- package-level recent login and outstanding-invitation evidence for a future Admin adapter.

Home and Integrations have no independent synthetic temporal domain contract in the current shared package. No speculative records were introduced for them.

## Controlled boundaries

All accounts currently use a controlled-current policy. A credible close is derived deterministically from the approved legacy calibration value, seed and account identity. The opening is `close - visible booked movement`. If the ordered posting path would become negative, a deterministic liquidity floor is added to both opening and closing boundary facts; it is not a transaction. Validation checks every intermediate position. Closed Historical Plant remains zero. Equipment Replacement retains a non-zero controlled position and no movements.

This policy is intentionally snapshot-local. It does not promise the same daily close across independent visits and does not manufacture a balancing event.

## Activity and relationships

Twenty-eight accounts receive heterogeneous activity. Receipt, supplier/procurement, operating, periodic payroll/tax, reserve, restricted, capital/insurance and foreign-currency rules use independently keyed date buckets. Recent activity is generated only when the account purpose supports it.

Completed Payments are projections of external-payment events and match one source-account debit. Awaiting approval, processing, scheduled, draft, failed and cancelled records remain unbooked. Same-currency transfers have equal/opposite linked legs. GBP/USD transfers use destination-per-source rational rates with denominator 1,000,000 and nearest-minor-unit half-up rounding.

Cards use the approved simplest credible commercial charge-card convention: settled purchases less refunds are aggregated monthly. `netAmountMinor` is a positive purchase-minus-refund magnitude; the Corporate Expense Card Settlement account posting is its negative. Pending/declined activity is not settled. Expense records are workflow metadata and do not add another financial amount.

Cashflow eligibility remains active, unrestricted GBP accounts. Daily history derives from the opening positions and canonical postings. Eligible-to-eligible GBP transfers net out of external flow. The final historical position equals eligible closing booked balances. Forecasts distinguish scheduled confirmed commitments from estimated receipts/expenditure.

## Verified current and future evidence

Fixed snapshots at `2026-11-27T12:00:00Z` and `2028-11-27T12:00:00Z` produced:

| Evidence | Current | Two years later |
|---|---:|---:|
| Historical window | 2025-11-28–2026-11-27 | 2027-11-28–2028-11-27 |
| Accounts / accounts with history | 30 / 28 | 30 / 28 |
| Bank transactions | 6,336 | 6,290 |
| Payment records | 1,150 | 1,150 |
| Card transactions / expenses | 2,188 / 2,188 | 2,194 / 2,194 |
| Canonical events / postings | 6,131 / 6,336 | 6,087 / 6,290 |
| Transfer relationships | 205 | 203 |
| Monthly card settlements | 12 | 12 |
| Cashflow historical points | 365 | 366 |
| Forecast movements | 29 | 29 |
| Administrative facts | 11 | 11 |

Payment status distribution in each comparison snapshot is 1,120 completed and five each awaiting approval, processing, scheduled, draft, failed and cancelled. Every account reconciliation difference is zero and every intermediate booked position is non-negative.

### Current-date account coverage

Balances are integer minor units. Range is the retained transaction range; difference is `opening + signed postings - close`.

| Account | Currency | Transactions | Range | Close | Difference |
|---|---|---:|---|---:|---:|
| Main Operating | GBP | 537 | 2025-11-28–2026-11-27 | 158,963,187 | 0 |
| General Operations | GBP | 361 | 2025-11-28–2026-11-26 | 9,500,027 | 0 |
| Cardiff Operations | GBP | 363 | 2025-11-28–2026-11-26 | 1,491,833 | 0 |
| Bristol Operations | GBP | 360 | 2025-11-28–2026-11-26 | 14,032,946 | 0 |
| Birmingham Operations | GBP | 376 | 2025-11-28–2026-11-26 | 5,935,944 | 0 |
| Supplier Payments | GBP | 351 | 2025-11-28–2026-11-26 | 67,981,171 | 0 |
| Procurement Payments | GBP | 366 | 2025-11-28–2026-11-26 | 28,773,776 | 0 |
| Capital Expenditure | GBP | 38 | 2025-12-01–2026-11-19 | 44,787,217 | 0 |
| Monthly Payroll | GBP | 38 | 2025-11-28–2026-11-23 | 41,740,344 | 0 |
| Payroll Tax & Benefits | GBP | 39 | 2025-12-01–2026-11-16 | 12,154,998 | 0 |
| VAT | GBP | 42 | 2025-12-01–2026-11-26 | 22,529,234 | 0 |
| Corporation Tax | GBP | 34 | 2025-12-01–2026-10-30 | 33,038,141 | 0 |
| UK Customer Receipts | GBP | 452 | 2025-11-28–2026-11-27 | 54,657,849 | 0 |
| Wholesale Receipts | GBP | 452 | 2025-11-28–2026-11-27 | 20,971,163 | 0 |
| Export Receipts GBP | GBP | 458 | 2025-11-28–2026-11-27 | 12,025,163 | 0 |
| Expense Card Settlement | GBP | 383 | 2025-11-28–2026-11-27 | 1,328,217 | 0 |
| Merchant Refunds | GBP | 367 | 2025-11-28–2026-11-27 | 10,826,847 | 0 |
| Insurance, Rates & Utilities | GBP | 30 | 2025-12-01–2026-11-19 | 8,653,266 | 0 |
| Instant Access Reserve | GBP | 12 | 2025-12-03–2026-11-25 | 111,135,265 | 0 |
| Working Capital Reserve | GBP | 27 | 2025-12-01–2026-11-16 | 100,873,578 | 0 |
| Equipment Replacement Reserve | GBP | 0 | intentional empty | 74,219,825 | 0 |
| Strategic Liquidity | GBP | 10 | 2025-12-03–2026-11-23 | 202,843,393 | 0 |
| USD Operating | USD | 190 | 2025-11-28–2026-11-27 | 126,196,969 | 0 |
| USD Customer Receipts | USD | 164 | 2025-11-28–2026-11-27 | 19,049,207 | 0 |
| USD Export Settlement | USD | 167 | 2025-11-28–2026-11-27 | 10,446,246 | 0 |
| EUR Operating | EUR | 184 | 2025-11-28–2026-11-27 | 23,074,262 | 0 |
| EUR Customer Receipts | EUR | 162 | 2025-12-02–2026-11-27 | 16,767,549 | 0 |
| EUR Supplier Payments | EUR | 358 | 2025-11-28–2026-11-27 | 58,145,149 | 0 |
| Restricted Project | GBP | 15 | 2025-11-28–2026-11-10 | 42,759,913 | 0 |
| Historical Plant Operations | GBP | 0 | intentional empty | 0 | 0 |

Representative generated coherence evidence includes a completed payment carrying the same eligible account/currency/amount as its booked debit; monthly receipt sweeps and operating-account funding pairs; a GBP 500,000-minor transfer producing a deterministically rounded USD leg under its stored exact rate; a monthly expense settlement whose included settled card IDs sum to the stored net magnitude; Cashflow ending at the sum of eligible balances; and scheduled payments appearing only as forecast commitments. A Bank compatibility test generates an immutable report/CSV whose rows are the same snapshot transaction identities and initialises/resets the EDS-001 overlay around the generated baseline.

At both dates recent logins fall within five days and one outstanding invitation has no subsequent authenticated user identity. The approved empty histories remain Historical Plant Operations and Equipment Replacement Reserve.

## Longevity and validation

Automated cases cover identical-input reproduction, current and +2-year snapshots, leap day, weekend, DST transition dates, year-end and later years. Transaction counts stay within approximately one percent across the measured current, +2-year and +8-year references; no case replays intervening years.

`validateCaldermereBoundedSnapshot` validates the public FinanceDataset contract, unique canonical identities, references, exact amounts, temporal eligibility, boundary/intermediate reconciliation, transfer/FX legs, completed/non-completed payment booking and card settlement uniqueness. Existing lower-level canonical tests retain deliberately malformed transfer, FX, checkpoint, future-date and identity fixtures.

## Performance evidence and activation risk

Warm local Node 24.19 measurements on macOS used ten final samples after two warmups. These are development-process measurements, not browser guarantees.

| Reference year | Generation mean / p95 | Validation mean / p95 | Transactions |
|---|---:|---:|---:|
| 2026 | ~241 / 280 ms | ~20 / 30 ms | 6,336 |
| 2028 | ~219 / 232 ms | ~19 / 25 ms | 6,290 |
| 2034 | ~220 / 238 ms | ~19 / 33 ms | 6,373 |

Generation cost is bounded by snapshot size and does not grow with deployment age, but it exceeds the provisional 50 ms package-generation review budget. Posting-index construction measured about 1.2 ms mean / 2.1 ms p95 and the busiest-account selector about 0.41 / 0.66 ms. The isolated Reporting compatibility test, including snapshot creation, completed in about 1.30 seconds in the final parallel regression run; a production-grade report-only microbenchmark remains a Phase 3 measurement. Cashflow is derived during generation and therefore has no separately isolated timing yet. The full development evidence serializes to about 8.5 MB uncompressed and 0.91 MB gzip; the evidence object deliberately duplicates canonical and workspace projections. It must not be serialized wholesale to the browser. Phase 3 needs measured profiling, server/client ownership and projection-payload trimming before activation. Process heap observations describe the whole benchmark process, not retained snapshot memory.

## Phase 3 prerequisites

Before coherent activation:

1. Human-review account density and controlled positions, especially large receipt-account closes and supplier opening liquidity.
2. Profile generation and remove avoidable duplicate work to address the 50 ms review budget or explicitly accept a revised demonstration budget.
3. Define the minimal server/client payload instead of serializing all canonical evidence and projections.
4. Add Bank adapters for Payments, Expenses, Cashflow, Reporting and Admin together, preserving EDS-001.
5. Verify existing report CSVs against the generated `FinanceDataset` and complete browser navigation/reload checks.
6. Decide whether canonical APIs should remain root package exports or use a dedicated server-safe subpath.

No Phase 3 activation is authorised by this record.

## Production baseline preservation

The Bank still imports `bankFinanceEnvironment`; no Bank runtime file imports or calls the bounded generator. The Phase 1 fingerprint suite continues to verify 30 accounts, 30 balance snapshots, 1,200 bank transactions, 200 payments, 300 card transactions, 271 expense records, the fixed `2026-10-07T09:00:00Z` legacy financial valuation and unchanged legacy Cashflow boundaries/results. The bounded Reporting/EDS test is development-only and constructs its snapshot explicitly.
