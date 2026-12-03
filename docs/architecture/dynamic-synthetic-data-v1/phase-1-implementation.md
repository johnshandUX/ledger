# Phase 1 implementation record — shared temporal foundation

Status: implemented and retained by the charter-alignment review. An isolated Phase 2 pilot now exists, but production financial generation remains inactive.

## Runtime ownership and bootstrap

`packages/synthetic-finance/src/temporal/index.ts` owns the server-safe immutable contract, London calendar-date derivation and explicit action timestamp construction. It has no React, browser, Next.js or hidden clock dependency.

Ledger Bank's root layout calls Next.js `connection()` before capturing `new Date()`. The call prevents build-time prerendering from permanently capturing the application reference. The layout creates one `DemoTemporalContext` and serialises it as an explicit prop to the existing persistent `BankStateProvider`.

This is intentionally request rendering at the shared application boundary: every Bank route needs the same per-load value, while client navigation retains the mounted root provider. No `next.config` setting, blanket route flag or unrelated cache policy changed.

The initial document serialises the same context into a small bootstrap script before React hydration. The script uses nullish assignment, so an RSC navigation cannot replace an existing browser-application value. The provider adopts that value and also stores it for its mounted lifetime. React rerenders, delayed selective hydration, provider remounts and route-content changes therefore cannot replace it. A full document reload creates a new JavaScript realm and context. Separate browser pages do not share mutable temporal state.

Next may re-evaluate the server layout and produce a fresh candidate prop while serving a client-navigation RSC request. The first value accepted by the mounted root provider is the authoritative application context; later candidates are discarded and are not application contexts. No current Server Component consumes one. Initial hydration uses identical server/client values. A future migrated Server Component may not consume a navigation-request candidate: its design must carry the mounted application context back across that boundary or establish an approved request/session mechanism.

## Compatibility mode

The application reference instant/date are live or injected. `financialValuation.mode` is `legacy-fixed`, and its instant/date remain `2026-10-07T09:00:00Z` / `2026-10-07`.

The existing module-level `bankFinanceEnvironment` remains generated from the legacy constant. Phase 1 does not feed the application reference into Synthetic Finance generation, balances, Payments summaries, Expenses or Cashflow.

The compatibility mode has one removal path: a later coherent generator-and-consumer migration changes financial valuation to `context-reference` and removes legacy configuration from the Bank factory. It must not add a second provider or another live clock.

## Fixed injection and action time

`createBankDemoTemporalContext(referenceInstant)` is the internal fixed-injection mechanism for tests and future scenarios. Production calls it once after `connection()`.

`BankStateProvider` exposes a focused context hook and an action timestamp capture hook. The serialisable context contains no clock function. The action source is independently injectable for tests and defaults to a system read only when a genuine action calls it.

Reporting generation/schedule actions capture one instant, derive its London business date from that same instant, and pass both explicitly to existing operations. Payment domain operations already accept an explicit timestamp. The frozen baseline does not advance when an action occurs or a session crosses midnight.

## Clock-consumer migration inventory

| Consumer | Previous source | Phase 1 source/status | Reason |
|---|---|---|---|
| Bank bootstrap | None | Request-time `DemoTemporalContext` after `connection()` | One per full load; no build capture |
| Bank provider | Fixed financial baseline only | Serialised temporal context plus unchanged baseline | Server/client agreement and navigation stability |
| Reporting form reference date | Client effect `new Date()` | Frozen application business date | Removes hydration-time clock resolution |
| Reporting action timestamp | Independent `new Date()` plus mount date | One injected action capture supplies instant and business date | Midnight-consistent operation |
| Assisted report generation | Independent `new Date()` | One injected action capture | Same reason |
| New-payment and dev-payment form date | Independent server/client helper default | Frozen application business date through client provider | Stable through navigation |
| Reporting London date utility | Bank-local implementation | Shared Synthetic Finance pure utility | Avoids duplicate timezone conversion |
| Payment operations | Explicit injected ISO timestamp | Unchanged | Already contract-compliant |
| Synthetic Finance generation | `CALDERMERE_AS_OF` | Deferred, unchanged | Legacy financial valuation; Phase 2+ |
| Accounts/Payments summaries | `BANK_FINANCE_AS_OF` | Deferred, unchanged | Financial fixture semantics |
| Expenses period | Fixed October 2026 | Revised Phase 2 relationship proof / Phase 3 activation | Must migrate with the confirmed minimal card/settlement model |
| Cashflow dates/calculation | Fixed October/November 2026 | Revised Phase 2 derivation proof / Phase 3 activation | Must migrate from canonical postings |
| Reporting presentation fixtures | Fixed 2026 copy | Revised Phase 3 activation | Migrate with the coherent effective financial authority |
| Parsing/formatting `new Date(value)` | Value parsing only | Unchanged | Not a clock read |
| Tests | Fixed dates | Unchanged or fixed context | Deterministic fixtures |

`getPrototypeBusinessDate(now = new Date())` remains as a legacy utility for isolated non-runtime callers/tests, but Bank payment routes no longer use its hidden default. It should be removed when the prototype utility surface is next revised.

## Rendering, caching and limitations

- Bank routes become request-rendered because the root provider needs a fresh per-load instant. This is a deliberate, documented consequence rather than a global Next configuration change.
- Server Components cannot read client context. A future server consumer must receive the serialised context explicitly from the bootstrap boundary; it must not create a module-level live value.
- No bank-holiday calendar, processing rail, dynamic generator, posting, settlement, FX or balance work is included.
- `npm --workspace apps/bank run verify:temporal-lifecycle` provides repeatable route-level verification against a running Bank server. It checks the retained body bootstrap marker across client navigation, freshness on reload and independence across browser pages. Provider tests separately prove that the hook value retains the first serialised context through rerenders.

## Historical decisions recorded, not implemented

- monthly aggregate commercial charge-card settlement (historically approved, reopened for human confirmation under the charter before revised Phase 2);
- the documented fictional corporation-tax profile;
- deterministic explicit-precision FX with minor-unit rounding;
- embedded holiday coverage for required history and at least ten future years (superseded as a mandatory range; calendar coverage is now scoped to represented journeys and longevity tests);
- explicit card-settlement net sign before revised Phase 2 relationship implementation;
- browser performance thresholds established during Phase 3 activation and refined during Phase 4 hardening.

## Compatibility removal checklist

Before removing `legacy-fixed` mode:

1. The bounded generator and migrated consumers use the same reference context.
2. Financial invariant, longevity and bounded-cost suites pass.
3. Fixed Accounts, Payments, Expenses, Cashflow and Reporting consumers migrate in coherent domain phases.
4. No visible summary mixes live valuation with legacy records.
5. Human review approves the new current-date baseline.
