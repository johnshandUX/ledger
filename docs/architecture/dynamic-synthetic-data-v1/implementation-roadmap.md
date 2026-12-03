# Charter-aligned implementation roadmap

Status: proposed revision for human approval. No new runtime implementation is authorised by this document.

This roadmap is governed by the [Ledger Bank Product and Architecture Charter](../LEDGER-BANK-CHARTER.md) and [EDS-001](../EDS-001-ephemeral-demo-state.md). It preserves the Phase 1 temporal foundation and the current Bank runtime. The isolated Phase 2 pilot remains implementation evidence; it is not authorised for production activation.

Human approval is required before implementation and at each activation boundary. No phase may expose a mixture of legacy and generated financial authorities that produces contradictory balances, transactions, payments, Expenses, Cashflow or Reports.

## Executive assessment

The original architecture correctly established shared time, deterministic generation, customer-visible postings, linked transfers and exact reconciliation. Its permanent calibration anchor, elapsed-year generation, periodic-checkpoint requirement and adjacent-day identity guarantees are disproportionate to an ephemeral demonstration.

The revised direction generates one bounded snapshot around the application reference instant. Work is proportional to the configured 12-month history and up-to-90-day forecast, regardless of deployment age. Reconciliation remains exact inside the snapshot. Cross-visit transaction continuity is not required.

## Requirement disposition

| Previous requirement | UX benefit | Charter requirement | Simpler alternative | Cost | Disposition |
| --- | --- | --- | --- | --- | --- |
| Accumulated history from permanent calibration date | Continuity across reference dates | No | Generate the requested rolling window directly | Unbounded elapsed-year work and calibration governance | **Remove as runtime requirement** |
| Multi-year forward balance accumulation | Evidence that distant dates do not fail | No | Generate and validate an independent bounded snapshot at each fixed future date | Drift rules, liquidity simulation and catch-up cost | **Remove** |
| Mandatory long-term checkpoints | Accelerates accumulated generation | No | Direct bounded generation; reconsider only after measurement | Materialisation, versioning and equivalence maintenance | **Defer as optional optimisation** |
| Identical historical records across visits | Visual continuity between separate sessions | No | Determinism for identical complete inputs and stable identity within one instance | Constrains generator evolution and reference-date behaviour | **Remove** |
| Byte-identical adjacent-day overlap | Strong regression evidence | No | Same-input reproduction plus snapshot financial invariants | Complex semantic keys and overlap comparison | **Simplify** |
| Extensive processing calendar | Correct rail-specific execution dates | Only for claims shown by approved journeys | London date, weekends and supported working-day rules; add exceptional rules when exposed | Holiday tables, range support and maintenance | **Scope to represented claims** |
| Exhaustive payment lifecycle | Production-like completeness | No | Model only statuses and transitions shown in Payments journeys | State-machine and settlement complexity | **Defer unsupported states and rails** |
| Comprehensive tax generation | Realistic tax activity | No | Deterministic configured obligations and counterparties | Tax-law modelling and ongoing maintenance | **Remove; retain fictional configured amounts** |
| Production accounting/settlement mechanics | Operational realism | No | Customer-visible postings and explicit relationships sufficient for represented experiences | Large domain and infrastructure burden | **Reject by default** |

None of these simplifications weakens the invariant that visible financial claims must reconcile.

## Target bounded snapshot architecture

1. Capture one reference instant at application bootstrap through the Phase 1 temporal context.
2. Preserve stable Caldermere organisation, legal-entity, account, user, permission, cardholder and curated counterparty identities.
3. Resolve deterministic configuration from reference context, seed and generator version.
4. Establish a credible controlled current or opening booked position for each account family.
5. Generate purpose-specific booked events and canonical customer-account postings for the rolling 12-month window, with at least six months of meaningful activity where the account is not intentionally empty.
6. Link internal-transfer legs and completed-payment/card-settlement relationships required by represented experiences.
7. Validate opening, every booked movement and closing position in exact minor units.
8. Generate outstanding approvals, processing items, scheduled payments and other confirmed commitments without booking them early.
9. Derive Cashflow history from eligible booked positions and generate up to 90 days of confirmed and estimated forecast movements with a coherent valuation boundary.
10. Project the same baseline authority into Accounts, Transaction History, Payments, Expenses, Cashflow and Reporting; generate current administrative and integration timestamps where those experiences exist.
11. Initialise one immutable application baseline and apply user actions only through the EDS-001 overlay.

The generator does not replay closed-app time, run background work or retain user activity across reloads.

## Balance and transaction reconciliation

Each account policy chooses one explicit boundary strategy:

- **Controlled current position:** derive a credible closing booked balance from stable calibration ranges, account purpose, seed, version and reference period. Generate visible postings and calculate `opening = closing - sum(booked postings)`.
- **Controlled opening position:** derive a credible opening booked balance, apply visible postings and calculate `closing = opening + sum(booked postings)`.

The controlled-current strategy is preferred for operating accounts whose visible current position is important to the demonstration. Controlled opening may suit intentional empty, closed, restricted or narrative-led accounts.

For both strategies:

- opening and closing are boundary facts, not hidden transactions;
- every intermediate balance is validated against account restrictions and approved non-negative policy;
- internal transfers have linked equal/opposite same-currency legs or exact rate/rounding relationships for FX;
- a completed payment has the required matching booked movement;
- pending, processing and scheduled principal is not booked;
- invalid activity causes deterministic policy or activity-rule adjustment, not a disguised balancing event;
- available balance differs from ledger balance only through an explicit represented hold, restriction or facility.

For non-negative accounts, calculate the minimum cumulative posting prefix. The configured opening must cover the account's liquidity floor minus that prefix. If a controlled-current target would not do so, apply a deterministic disclosed liquidity buffer to both opening and closing boundary facts; do not create a financial movement. This makes the current position credible without concealing inconsistent activity.

## Cross-workspace freshness contract

| Workspace | Required current snapshot capability | Shared authority or relationship | Explicit exclusion |
| --- | --- | --- | --- |
| Home | Current summaries, recent activity, tasks and upcoming events where present | Derived from the same effective records as source workspaces | No new Home modules solely for freshness |
| Accounts | Current reconciled balances, recent booked activity, purpose-specific 12-month history | Canonical account postings and validated boundaries | No independent balance fixture after activation |
| Transaction History | Recent activity through valuation/latest applicable processing day and meaningful history | Transaction projection of canonical postings | No separate transaction generator |
| Payments | Recent completed, approval, processing and scheduled records | Completed principal links to postings; future/non-completed principal stays unbooked | No unsupported rails or background execution |
| Expenses | Recent card activity, current budgets, receipt/review states | Card activity and aggregate settlement relationships sufficient for visible totals | No complete issuer ledger or duplicate cash outflow |
| Cashflow | Posting-derived history, valuation equality and up to 90 forecast days | Eligible account booked balances; confirmed commitments separate from estimates | No independent historical truth or statistical forecasting claim |
| Reporting | Current relative/custom periods, accurate queries/exports and schedule calculations | Effective records at generation time; immutable ephemeral output snapshots | No seeded reports if the experience intentionally starts empty; no real scheduler |
| Admin | Current last-login, invitation, status and access activity where represented | Shared temporal context and stable organisation/user identities | No new admin feature or exhaustive audit platform |
| Integrations | Current connection and synchronisation activity where represented | Shared temporal context and stable integration identity | No real external integration required |

Home and integration data join the contract only where the existing interface represents those facts. Freshness must not create product scope.

## Phase 0 — contracts

**Status:** completed; revised by this charter-alignment review.

- **User experience objective:** define enough temporal and financial authority to support a coherent current customer.
- **Implementation scope:** contracts, invariants, account policy, activity policy, fixtures and performance review thresholds.
- **Dependencies:** charter and EDS-001.
- **Required invariants:** exact minor-unit arithmetic, relationship integrity, immutable baseline and no future booking.
- **Automated validation:** documentation and contract consistency; runtime validation belongs to later phases.
- **Human review:** approve this revised direction and requirement dispositions.
- **Explicit exclusions:** runtime activation, persistence and production infrastructure.
- **Observable contribution:** none directly; it prevents contradictory implementation.

## Phase 1 — shared temporal foundation

**Status:** implemented and retained unchanged.

- **User experience objective:** one stable concept of “now” for future current-looking experiences.
- **Implementation scope:** immutable temporal context, Europe/London date, fixed injection, server/client bootstrap agreement, navigation stability and explicit action time.
- **Dependencies:** Phase 0 temporal contract.
- **Required invariants:** `TMP-002`, `TMP-003`, `EDS-002`, `EDS-003`.
- **Automated validation:** serialisation, London/DST boundaries, hydration agreement, navigation/remount and unchanged legacy outputs.
- **Human review:** existing visible legacy dates remain coherent until activation.
- **Explicit exclusions:** live financial generation and changes to current product output.
- **Observable contribution:** infrastructure only; existing application behaviour is intentionally unchanged.

## Phase 2 — bounded full-estate snapshot and relationship proof

**Status:** implemented in isolation; awaiting human review. The existing seven-account accumulated-history pilot is preserved as evidence and is not the runtime path.

- **User experience objective:** prove that a complete Caldermere snapshot can look current and reconcile without elapsed-year simulation.
- **Implementation scope:** adapt or replace the pilot boundary logic with direct 12-month generation; cover all account families, 28 representative histories and two approved empty states; generate current completed/outstanding/scheduled payments; add only the card/expense relationships needed by existing Expenses; derive Cashflow history/forecast inputs; generate reporting-ready and current administrative temporal facts. Keep this package-isolated until the complete coherence gate passes.
- **Dependencies:** Phase 1, approved account matrix, controlled-boundary policy by account family and existing pilot findings.
- **Required financial invariants:** `FIN-BAL-001/002/003/004`, `FIN-ID-001`, `TMP-001`, `TRF-001/002/003`, applicable `PAY-*`, applicable `CARD-*`, `CF-001`–`CF-004`, `DET-001`, `BND-001`.
- **Required temporal invariants:** exact valuation cutoff; rolling 12 months; at least six meaningful months; up to 90 forecast days; London date/weekend/month-end/year-boundary behaviour required by represented claims.
- **Automated validation:** full-estate coverage and reconciliation matrix; positive/negative relationship fixtures; same-input reproduction; multi-seed tests; current/+1 month/+1 year/+2 years/additional-later longevity suite; weekend/month-end/year-boundary cases; operation-count and benchmark comparison across distant years; no hidden balancing events.
- **Human review:** account narratives, density, current-looking activity, exceptional events, payment/status credibility, Expenses language, Cashflow continuity and intentional empty states.
- **Explicit exclusions:** Bank runtime activation, periodic checkpoint infrastructure, cross-visit identity guarantees, comprehensive taxes, unsupported payment rails, exhaustive settlement lifecycle, UI redesign and persistence.
- **Observable contribution:** reviewable generated dataset and projections; not yet visible in the Bank application.

Phase 2 should not spend further time perfecting isolated checkpoint or long-history mechanics. It should produce the exact coherent baseline shape needed for integrated activation.

## Phase 3 — coherent Bank activation and integrated demonstration

**Status:** proposed; earliest integrated demonstration milestone.

- **User experience objective:** a stakeholder can open Ledger Bank at an injected current or future date and see one coherent active customer across every existing represented workspace.
- **Implementation scope:** switch financial valuation to `context-reference`; initialise the generated baseline once; atomically migrate Bank adapters for Accounts, Transaction History, Payments, Expenses, Cashflow and Reporting; migrate Admin/Home/Integrations temporal facts where represented; retain existing interfaces and design-system usage.
- **Dependencies:** complete Phase 2 coherence gate, approved activation plan, browser payload measurement and rollback path during development.
- **Required financial invariants:** all activated workspace relationships use one generated authority; no legacy/generated duplicate or contradiction; report/export and Cashflow outputs match effective records.
- **Required temporal invariants:** one context throughout navigation, current periods and statuses, no regeneration, and full-refresh creation of a fresh baseline.
- **Automated validation:** adapter parity; cross-workspace journey assertions; report/export reconciliation; browser navigation and refresh reset; separate-instance isolation; longevity matrix at all fixed dates; accessibility and responsive regression tests already applicable to affected views.
- **Human review:** inspect every affected workspace at current and +2-year dates; verify hierarchy, labels, dates, status credibility, intentional empty states and end-to-end journeys. Identify any Figma parity impact; architecture work must not silently redesign UI.
- **Explicit exclusions:** new interface features, durable records, live rates, real integrations, background schedules, continuous simulation and speculative optimisation.
- **Observable contribution:** first end-to-end current-looking Ledger Bank demonstration. This is the earliest safe runtime milestone because activation occurs only after all financial consumers share one authority.

## Phase 4 — ephemeral journeys and measured hardening

**Status:** proposed and feature-led.

- **User experience objective:** approved interactive journeys update every dependent workspace consistently and remain responsive.
- **Implementation scope:** add named atomic EDS-001 operations only for approved Payments, Expenses, Reporting or Admin journeys; recalculate affected effective selectors; optimise measured bottlenecks; remove compatibility code made obsolete by coherent activation.
- **Dependencies:** Phase 3, explicit journey approval and measured performance evidence.
- **Required invariants:** `EDS-001`, applicable payment/card/reporting rules, baseline immutability, atomicity, navigation persistence and refresh reset.
- **Automated validation:** positive/rejected operation cases, failure injection, idempotency where the journey needs it, cross-route effective-state checks, reload reset, package/client-boundary audit and targeted browser performance measurements.
- **Human review:** complete representative journeys, inspect feedback and cross-workspace consequences, and review responsive/accessibility behaviour.
- **Explicit exclusions:** generic mutation engines, durable queues, background processors and optimisation without evidence.
- **Observable contribution:** credible interactive customer journeys on the current generated baseline.

## Earliest integrated demonstration milestone

Phase 3 is the earliest safe point. A smaller financial activation would leave Payments, Expenses, Cashflow or Reporting on competing legacy truths. Before Phase 3, Phase 2 outputs may be inspected in fixtures or development evidence only and must not be presented as the Bank's authoritative current state.

The Phase 3 demonstration must support:

- current Accounts and Transaction History;
- coherent payment statuses and linked completed transactions;
- current Expenses without settlement double-counting;
- Cashflow history meeting the same valuation balance and a connected forecast;
- current report periods and correct exports;
- current administrative and integration timestamps where represented;
- client-navigation stability and full-refresh reset.

## Application-wide longevity acceptance framework

Use fixed injected contexts at:

1. `T0`: the exact current reference instant recorded when the phase is approved or tested;
2. `T0 + 1 month` using London calendar semantics;
3. `T0 + 1 year`;
4. `T0 + 2 years`;
5. an additional later fixed date chosen to exercise the supported calendar horizon.

Also include representative weekend, month-end and year-boundary instants. A DST boundary must continue to validate London context derivation, but need not create a fictional payment-rail rule that the product does not expose.

At every context validate:

| Dimension | Acceptance evidence |
| --- | --- |
| Recent activity | Most active accounts and relevant workspaces have records through today/latest applicable represented processing day |
| Historical coverage | Exactly the configured rolling 12-month capability; at least six meaningful months on populated accounts |
| Current periods | Expense, reporting, Cashflow and administrative labels derive from the injected context |
| Outstanding/future activity | Approvals, processing and scheduled items are temporally relevant; future principal is not booked |
| Reconciliation | Every account opening plus booked postings equals close; linked movements and workspace totals agree |
| Cashflow continuity | Historical valuation equals eligible booked balances and forecast opens at that valuation |
| Administrative freshness | Existing login, invitation, user/access and integration facts are current where represented |
| Session lifecycle | Baseline/context remain stable through client navigation; overlay effects remain consistent |
| Refresh lifecycle | Full reload discards overlay and creates a fresh baseline; fixed injection reproduces equivalent output |
| Bounded cost | Operation counts and generation time remain comparable across reference years and do not scale with years since calibration |
| Experience quality | Existing interfaces remain responsive, accessible and credible without freshness-only features |

No test may depend on intervening application usage, stored records, background simulation or manual fixture updates.

## Remaining decisions requiring human approval

1. Approve this bounded snapshot architecture and supersession of mandatory accumulated-history/checkpoint requirements.
2. Approve controlled-current versus controlled-opening policy by account family.
3. Decide which existing exceptional curated events remain valuable in a reference-relative snapshot.
4. Confirm the minimal card settlement convention and sign needed by the existing Expenses experience.
5. Confirm which payment scheduling claims require bank-holiday handling beyond weekends and standard England/Wales working days.
6. Approve the Phase 3 coherent activation plan after full-estate evidence and browser measurements exist.

No item authorises implementation until the human Ledger project owner explicitly approves the relevant phase.
