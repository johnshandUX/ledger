# Dynamic Synthetic Data V1 — charter-aligned architecture

**Status:** Phases 0–3 are complete and accepted. Independent technical review returned ACCEPT and human visual approval was granted on 8 December 2026. BANK-01 through BANK-06 are closed. Standard build, deployment and deployed smoke verification are tracked separately in the [Phase 3 activation record](phase-3-activation.md).

This contract set formalises Ledger's hybrid synthetic-finance direction under the [Ledger Bank Product and Architecture Charter](../LEDGER-BANK-CHARTER.md). The accepted runtime retains stable Caldermere identities and generates a deterministic, bounded and reconciled snapshot from a frozen temporal context and canonical customer-account postings.

## Contract set

- [ADR-002: Hybrid deterministic synthetic finance](ADR-002-hybrid-deterministic-synthetic-finance.md)
- [Temporal contract](temporal-contract.md)
- [Financial domain contract](financial-domain-contract.md)
- [Caldermere account-purpose matrix](account-purpose-matrix.md)
- [Commercial activity policy](commercial-activity-policy.md)
- [Financial invariant matrix](financial-invariant-matrix.md)
- [Golden fixture specification](golden-fixture-specification.md)
- [Performance contract](performance-contract.md)
- [Revised implementation roadmap](implementation-roadmap.md)
- [Phase 1 implementation specification](phase-1-temporal-foundation.md)
- [Phase 1 implementation record](phase-1-implementation.md)
- [Phase 2 canonical pilot implementation record](phase-2-canonical-pilot.md)
- [Phase 2 bounded full-estate implementation record](phase-2-bounded-full-estate.md)
- [Phase 3 activation, remediation and final acceptance record](phase-3-activation.md)

## Authority and boundaries

The [Ledger Bank Product and Architecture Charter](../LEDGER-BANK-CHARTER.md) governs this contract set. These documents refine, but do not replace, [EDS-001](../EDS-001-ephemeral-demo-state.md). If an implementation conflicts with either authority, work must stop for a human architecture decision.

## Charter alignment

- **Experience value:** keep every represented workspace current and financially coherent at present and future reference dates without manual fixture updates.
- **Ephemeral compatibility:** generate one immutable baseline per application instance and apply user actions only through the EDS-001 overlay.
- **Temporal freshness:** use the Phase 1 application context and Europe/London business date; support fixed future-date injection.
- **Financial authority:** canonical customer-visible postings and relationships remain the shared source for balances and cross-workspace projections.
- **Proportionality:** generate only a bounded historical and forecast window. Do not replay activity from a permanent origin, require long-term checkpoints or simulate activity while the application is closed.
- **Simpler alternative adopted:** derive the opening boundary for each snapshot from a controlled current position and the visible booked postings, or derive the close from a controlled opening where the account policy calls for it. Validate every intermediate balance; never add hidden balancing transactions.

## Current versus historical requirements

The Phase 2 pilot code and implementation record remain useful evidence for postings, transfers, exact arithmetic, purpose-specific activity and invariant validation. They are not the production architecture by default.

Current implementation requirements are:

- bounded rolling snapshot generation independent of deployment age;
- 12 historical months, with at least six months of meaningful activity and a small number of intentional empty accounts;
- current completed, pending, processing and scheduled facts appropriate to represented experiences;
- up to 90 forecast days with confirmed commitments distinct from estimates;
- exact reconciliation inside the generated snapshot;
- deterministic equivalence for the same complete context, seed, version and configuration;
- stable identity within a running application instance;
- one coherent activation boundary across affected workspaces.

Superseded as mandatory requirements:

- accumulated history from the `2025-10-06` pilot anchor;
- multi-year forward balance accumulation;
- periodic long-term checkpoint materialisation;
- identical historical records across different reference dates or independent visits;
- byte-identical adjacent-day overlap;
- calendar and lifecycle behaviour beyond approved product claims.

Phase 0 does not:

- change `FinanceDataset`, package exports, generators, balances, Cashflow, Reporting or product UI;
- declare existing transaction history reconciled;
- activate the live clock against fixed October 2026 fixtures;
- introduce persistence, scheduled jobs, dependencies or background processing.

Financial integrity takes precedence over preserving arbitrary legacy synthetic transactions. Existing identities and curated facts are preserved where compatible with the invariant matrix.
