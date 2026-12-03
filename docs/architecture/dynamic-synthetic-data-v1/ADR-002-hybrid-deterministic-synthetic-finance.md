# ADR-002: Hybrid deterministic synthetic finance

Status: revised architectural direction under the Ledger Bank Product and Architecture Charter; requires human approval before runtime activation

## Governing authority and charter alignment

This decision is governed by the [Ledger Bank Product and Architecture Charter](../LEDGER-BANK-CHARTER.md) and [EDS-001](../EDS-001-ephemeral-demo-state.md).

It enables a current, coherent customer experience without persistence or continuous simulation. It retains deterministic generation and canonical customer-visible financial relationships while replacing elapsed-year accumulation with a bounded snapshot. The simpler bounded model provides the same visible 12-month history and 90-day forecast at lower implementation and maintenance cost.

## Decision

Ledger will evolve Caldermere through a hybrid deterministic architecture:

1. Preserve stable organisation, legal-entity, account, user, permission and cardholder identities, meaningful counterparties, and compatible curated scenarios.
2. Resolve one immutable, serialisable temporal context per application instance.
3. Generate a bounded rolling snapshot of date-bucketed business events and canonical customer-account postings deterministically around the reference instant.
4. Project postings into existing public transaction, payment, balance, expense and Cashflow models where practical.
5. Derive balances and historical Cashflow from booked postings rather than independent fixtures.
6. Keep future confirmed commitments and estimated assumptions separate from booked history.
7. Apply application-session actions through the EDS-001 overlay; do not mutate or regenerate the baseline during navigation.
8. Establish opening and closing balances inside the requested snapshot without replaying history from a permanent calibration origin.

The canonical posting model represents Caldermere-visible customer accounts. It is not a complete bank general ledger. External activity may legitimately have one visible posting; internal transfers require linked customer-account legs.

## Rationale

Date rebasing alone would preserve current inconsistencies. Full replacement of stable identities would discard curated presentation value. A bounded hybrid permits coherent migration while making reconciliation, current-looking activity and purpose-specific behaviour first-class without simulating the years during which the application was closed.

For each generated account, the snapshot uses one of two explicit, validated policies:

1. **Controlled current position:** derive a credible closing booked balance from stable account calibration, seed, version and reference period; generate visible booked postings; calculate the opening boundary as closing minus the signed posting total.
2. **Controlled opening position:** derive a credible opening boundary from account policy and calculate the closing booked balance by applying visible postings.

The selected policy is part of account configuration. The generator validates every intermediate balance, account restriction and linked transfer. If a path violates policy, it adjusts the controlled boundary or activity rule deterministically; it never inserts an unexplained balancing movement.

## Alternatives considered

### Rebase legacy records

Rejected as the target architecture. It cannot establish opening-balance reconciliation, paired transfers, settlement relationships or purpose-appropriate 12-month activity. It remains permissible as a one-time migration technique for individually approved curated facts.

### Fully regenerate every entity

Rejected for V1. It offers strong consistency but would replace stable identities and curated narratives without product value. Background financial activity may still be fully generated inside the hybrid boundary.

### Preserve independent workspace datasets

Rejected. Accounts, Payments, Expenses, Cashflow and Reporting must not maintain competing financial authorities.

### Accumulate from a permanent calibration origin

Rejected as the production default. It provides cross-visit and adjacent-day continuity that the product does not require, makes generation cost depend on elapsed years and creates pressure for checkpoint infrastructure. The isolated Phase 2 pilot remains evidence, not the required runtime path.

### Materialise long-term checkpoints

Deferred. Checkpoints may be reconsidered only if measured bounded-snapshot performance cannot meet the experience target and a checkpoint is simpler than direct generation. They are not required for financial reconciliation within a snapshot.

## Consequences

Positive:

- account histories can reconcile;
- Cashflow can derive from the same booked facts as Accounts;
- payment, transfer and card settlement relationships become testable;
- fixed temporal contexts remain reproducible.

Costs and trade-offs:

- generation rules and financial contracts require versioning;
- legacy records may be retired or migrated when financially incompatible;
- server/client bootstrap must share one context and baseline;
- richer validation is required before workspace migration;
- calibration targets must be governed separately from daily generated balances.

The bounded model does not guarantee identical records when the reference instant or generation configuration changes. This is an accepted trade-off. The same complete inputs remain reproducible, and identities remain stable for the lifetime of a generated baseline.

## Preserved authority

- Synthetic Finance owns immutable baseline contracts, generation, validation, selectors and calculations.
- Ledger Bank owns the in-memory overlay, named financial operations and effective-state resolution.
- Reporting owns immutable output snapshots generated from effective records.
- The design system remains presentation-only.

## Dependencies

- [Temporal contract](temporal-contract.md)
- [Financial domain contract](financial-domain-contract.md)
- [Invariant matrix](financial-invariant-matrix.md)
- [EDS-001](../EDS-001-ephemeral-demo-state.md)

## Deferred decisions

- exact runtime bootstrap mechanism;
- final internal TypeScript API names;
- supported synthetic payment-rail identifiers;
- approved FX-rate source policy and spread;
- overdraft facilities, if any;
- exact card-settlement cadence and net amount sign convention before revised Phase 2 relationship work;
- whether large workspace slices require lazy serialisation after measurement;
- whether account policies should prefer controlled-current or controlled-opening calibration by account family.

These decisions must be resolved in the phase that first needs them. They are not permission to introduce speculative infrastructure.
