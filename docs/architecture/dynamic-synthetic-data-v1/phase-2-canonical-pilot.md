# Phase 2 implementation record — canonical reconciled pilot

Status: implemented in isolation and preserved as evidence. The charter-alignment review supersedes its accumulated-history and mandatory-checkpoint direction. The Bank production baseline remains legacy-fixed; no further runtime phase is approved.

## Charter-alignment assessment

The pilot demonstrates valuable capabilities that remain required: canonical customer-visible postings, exact balance arithmetic, paired transfers, deterministic generation, purpose-specific activity, explicit FX rounding, negative validation and an intentional empty state.

The following pilot mechanics are historical implementation evidence rather than current production requirements:

- the permanent `2025-10-06` generation anchor;
- catch-up generation from that anchor for later reference years;
- rolling checkpoints derived from expired history;
- future annual checkpoint materialisation;
- adjacent-day overlap identity as a blocking invariant;
- the fixed 2019–2037 calendar range as an application-wide requirement.

The revised target generates a bounded 12-month snapshot directly and derives a validated opening or closing boundary without hidden financial movements. See the [charter-aligned roadmap](implementation-roadmap.md).

## Implemented boundary

Synthetic Finance now exposes an isolated canonical customer-account subledger pilot. It is not a bank general ledger and is not wired into Ledger Bank. The pilot contains canonical financial events, signed customer-account postings, transfer relationships, controlled openings, derived rolling checkpoints, valuation checkpoints, existing-contract projections and invariant validation.

The actual pilot population is the approved seven accounts; repository verification found no required substitution: Main Operating, UK Customer Receipts, Supplier Payments, Monthly Payroll, Working Capital Reserve, Equipment Replacement Reserve and USD Operating. The repository calls the first account “Main Operating Account”; the account matrix uses the shorter display name.

## Identity and generation

Event identity is a 64-bit FNV-1a-derived base-36 identifier over a length-prefixed canonical encoding of generator version, unsigned seed, organisation, stable scope/relationship, activity rule, business date and rule-local occurrence key. Posting IDs derive from event ID plus semantic leg role. Transfer IDs derive from event ID. Collision and duplicate validation is mandatory; the hash is identity infrastructure, not a security primitive.

Rules are independently keyed. They do not consume a shared PRNG and account iteration order does not affect events. The generator resolves no clock: it consumes `DemoTemporalContext.financialValuation`. Booked events later than that instant are excluded.

The pilot generates purpose-specific customer receipts, daily receipt sweeps, supplier payments with just-in-time paired funding, weekly Main operating receipts/costs, last-working-day payroll funding and principal, Working Capital interest, USD receipts/expenditure and monthly GBP-to-USD treasury transfers. The Equipment Replacement Reserve remains intentionally empty.

The curated `2026-10-07` plant deposit is a named exceptional commercial event used in the calibrated narrative. It is not a hidden balancing posting: its amount, rule, counterparty, date and posting are visible and stable. Human review should confirm that a £3.5 million deposit to Forge Equipment is appropriate presentation content before full rollout.

## Balance authority and checkpoints

The controlled generation anchor is `2025-10-06T00:00:00Z`, immediately before the first complete twelve-month calibration window. A calibrated opening is calculated once for generator version `caldermere-canonical-pilot-v1` so forward-generated postings reach the approved snapshot at `2026-10-07T09:00:00Z`. Normal valuation does not recalculate openings to force the original target.

For a requested rolling window the calibrated opening remains the authority, a reproducible rolling-boundary checkpoint incorporates preceding canonical postings, visible postings derive the valuation checkpoint forward, and validation independently recomputes both boundaries.

The pilot retains checkpoint-source postings as development evidence. This makes provenance reviewable but increases isolated serialized size. It is not a proposed production bootstrap payload. The supported calendar bounds total catch-up work; distant cold generation still grows with elapsed years. This mechanism must not be activated in production. The charter-aligned replacement is direct bounded-window derivation; checkpoint materialisation is optional only if later measurement justifies it.

Available balance is deliberately not claimed as reconciled. Pilot projections set available equal to booked only because this account set has no modelled holds, restrictions or overdrafts. Production adapters must not generalise that behaviour.

## Transfers and FX

Same-currency transfers contain exactly one signed source principal and one equal/opposite destination principal under one event and relationship. Supplier and Payroll clearing rules fund destinations before their external debits. Transfer principal nets to zero across an eligible same-currency population.

Cross-currency rates use `destination-per-source` exact rational values with denominator `1,000,000` (six decimal places). Conversion uses integer multiplication/division and nearest-minor-unit half-up rounding; binary floating point is not used. The deterministic GBP/USD numerator varies by seed, year and month. Fees are separate `charge` events/postings referenced from the transfer relationship.

Representative evidence: GBP source `500,000`, USD destination `657,334`, rate `1,314,668 / 1,000,000`, plus a separate GBP fee event.

## Calendar

Calendar version `england-wales-2019-2037-v1` supports 2019–2037 inclusive. It implements weekends, New Year substitution, Good Friday, Easter Monday, early/spring/summer bank holidays, Christmas/Boxing Day substitution, the 2022 Jubilee/funeral exceptions and the 2023 Coronation holiday. Unsupported years fail rather than becoming ordinary days.

Pilot booking times are restricted to unambiguous London business hours. UTC conversion follows the last-Sunday March/October BST boundaries. Any future non-business-hour rail requires a separate processing policy.

## Calibration reconciliation

All amounts are integer minor units at `2026-10-07T09:00:00Z`.

| Account | Rolling opening | Events/postings | Closing/target | Difference |
|---|---:|---:|---:|---:|
| Main Operating | 54,389,942 | 492 / 492 | 18,432,048 | 0 |
| UK Customer Receipts | 59,249,369 | 565 / 565 | 53,228,761 | 0 |
| Supplier Payments | 27,864,191 | 204 / 204 | 27,864,191 | 0 |
| Monthly Payroll | 38,752,944 | 24 / 24 | 38,752,944 | 0 |
| Working Capital Reserve | 98,550,187 | 36 / 36 | 98,745,612 | 0 |
| Equipment Replacement | 76,302,917 | 0 / 0 | 76,302,917 | 0 |
| USD Operating | 17,980,643 | 109 / 109 | 24,681,550 | 0 |

Calibration dataset: 1,040 visible events, 1,430 visible postings and 390 transfer relationships across twelve months.

## Current-period and multi-year evidence

At `2026-11-27T12:00:00Z`, the rolling window is `2025-11-28`–`2026-11-27`: 1,044 events, 1,435 postings/projected transactions and 391 transfers. Every account has zero reconciliation difference. Main has 495 postings, UK Receipts 566, Supplier Payments 204, Payroll 24, Working Capital 36, Equipment Replacement zero and USD Operating 110.

The empty reserve opens and closes at `76,302,917`. Adjacent-day tests compare immutable event/posting facts over the shared window. Expired facts are incorporated in the next rolling checkpoint.

Fixed valuations at calibration, current period, +1 month, +6 months, +1 year, +3 years and 2037 were generated and validated. All pilot accounts remained non-negative at every generated posting and reconciled at each valuation. Clearing rules use linked liquidity transfers rather than balance overrides.

## Invariants and fixtures

Implemented: `FIN-BAL-001`, `FIN-BAL-002`, the pilot portion of `FIN-BAL-004`, `FIN-ID-001`, `FIN-ID-002`, `TMP-001`, `TRF-001`, `TRF-002`, relationship-level `TRF-003`, and `DET-001`. Projection identity/currency/amount consistency is also tested.

Negative tests cover missing/mismatched legs, duplicate transfer booking, incorrect FX conversion, malformed checkpoints, future postings, duplicate identities, invalid references/currencies/amounts, unsupported calendar years and negative balances. Readable golden fixtures cover operating movements, a non-zero empty account, same-currency transfer and exact-rational FX. Payment, card, Cashflow, Reporting and session-mutation invariants remain later-phase work.

## Performance

Warm local Node 24.19 on macOS, seed 1042, 100 current-period samples after ten warmups:

| Measurement | Mean | p95 | Maximum |
|---|---:|---:|---:|
| Generation including validation/checkpoints | 25.31 ms | 41.27 ms | 53.17 ms |
| Standalone validation | 2.40 ms | 3.27 ms | 3.88 ms |
| Transaction projection | 0.32 ms | 0.64 ms | 1.14 ms |
| Posting index construction | 0.15 ms | 0.16 ms | 0.34 ms |

Uncompressed serialized development dataset: 1,364,656 bytes. Process heap after the benchmark was approximately 141 MB; this is total Node heap, not retained pilot-only memory.

Cold distant generation mean/p95 was approximately 17.50/20.85 ms at calibration, 69.39/97.97 ms at 2029 and 185.42/196.19 ms at mid-2037. The current 12-month pilot meets the provisional 50 ms p95; distant cold generation does not. No browser or full-estate claim is made.

## Production isolation and superseded prerequisites

`bankFinanceEnvironment`, legacy transactions, balances, Payments, Expenses, Cashflow and Reporting remain unchanged. No Bank runtime imports the canonical pilot.

The original prerequisite to approve annual checkpoint materialisation is superseded. Before any production activation: human-approve the bounded snapshot direction; assess whether the exceptional plant deposit remains appropriate in reference-relative generation; decide the canonical package export boundary; validate controlled opening/current-position policies and intermediate liquidity; extend purpose-specific rules to the full account estate; preserve coherent transfer relationships; and pass the cross-workspace longevity framework.
