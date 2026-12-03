# Phase 1 implementation specification — shared temporal foundation

Status: implemented for independent and human review.

## Outcome

Phase 1 introduces one immutable application temporal context and explicit clock dependencies while preserving all existing financial records, dates, balances, status summaries, Cashflow outputs and product behaviour.

It does **not** make the legacy October 2026 financial baseline represent the live date.

## Compatibility model

Phase 1 must distinguish:

- **application bootstrap instant:** the actual or injected instant captured for infrastructure and future migrated domains;
- **legacy financial valuation:** `2026-10-07T09:00:00Z`, retained for all existing financial fixtures and calculations;
- **action timestamp:** explicitly injected when a current user action occurs.

The temporal contract explicitly carries `financialValuation.mode`, instant and business date alongside the application reference. Phase 1 uses `legacy-fixed`; exact runtime naming may refine the specification, but consumers cannot silently substitute the live bootstrap business date for the legacy financial valuation date.

## Required implementation work

1. Add a server-safe temporal-context type, constructor and validator with no React/browser dependency.
2. Accept an injected `Date`/instant source at the bootstrap boundary; default there only, not inside domain functions.
3. Derive and validate the Europe/London business date once.
4. Serialise the context into the persistent Bank provider without changing the legacy baseline.
5. Expose focused client access to the frozen context.
6. Route Reporting and Payment operation dependencies through explicit action-time providers where feasible without changing outputs.
7. Preserve the legacy date for existing financial calculations and visible summaries.
8. Document which consumers remain legacy-fixed and block accidental use of bootstrap “today” for them.

## Likely files and packages

Exact placement should follow package-boundary review, but likely areas are:

- `packages/synthetic-finance/src/temporal/` for serialisable domain-neutral context and validation;
- package server-safe exports and tests;
- `apps/bank/src/finance/environment.ts` or a replacement bootstrap adapter;
- `apps/bank/app/BankStateProvider.tsx` and focused temporal hooks;
- reporting/payment dependency adapters and tests;
- architecture documentation.

Do not move React, browser APIs or client-only code into the Synthetic Finance root entry.

## Required tests

- fixed context serialises and round-trips exactly;
- London business date is correct around midnight, leap day and both DST transitions;
- contradictory context fields are rejected;
- server bootstrap and hydrated client expose identical values;
- client navigation retains context and baseline identity;
- provider remount obtains a new default context, while an injected fixed context recreates exactly;
- no generator or domain operation reads the hidden system clock;
- legacy dataset, balances, payment summaries, Expenses period, Cashflow and report fixture outputs remain unchanged;
- session overlay still survives navigation and resets on remount;
- package root remains Server Component-safe.

## Acceptance criteria

- `TMP-002`, `TMP-003`, `EDS-002` and `EDS-003` pass.
- No financial dataset record changes.
- No existing financial date is rebased.
- No visible baseline summary is relabelled as live-date activity.
- No baseline regeneration occurs during navigation or midnight crossing.
- Action-time operations receive explicit timestamps.
- Full test, typecheck, build, package-export and client-boundary checks pass.
- Human review confirms temporal labels remain coherent.

## Explicit exclusions

- date-bucket generators;
- posting/event runtime models;
- bank-holiday processing activation;
- balance derivation;
- transaction expansion;
- card settlement;
- Cashflow migration;
- new controls or presentation scenarios;
- persistence or background jobs.

Phase 1 ends after the abstraction and compatibility wiring are reviewed. Live-date financial generation begins only when a later coherent generator-and-consumer migration is approved.
