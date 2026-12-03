# Temporal contract

## Value contract

The proposed `DemoTemporalContext` is an immutable, serialisable application value. It distinguishes the frozen application reference from the financial valuation used by the active baseline:

```ts
type DemoTemporalContext = Readonly<{
  referenceInstant: string;       // application-bootstrap UTC ISO instant
  businessTimezone: "Europe/London";
  businessDate: string;           // date containing referenceInstant in the timezone
  seed: number;                   // unsigned 32-bit integer
  generatorVersion: string;       // immutable rule-set version
  financialValuation: Readonly<{
    mode: "legacy-fixed" | "context-reference";
    instant: string;               // upper bound for immutable financial facts
    businessDate: string;          // date containing the valuation instant
  }>;
  generationConfig: Readonly<{
    historyStart: string;
    historyEnd: string;
    forecastEnd: string;
    calendarVersion: string;
    activityPolicyVersion: string;
  }>;
}>;
```

Names are proposed, not runtime API commitments. Both business dates must be validated against their corresponding instants. In `context-reference` mode, financial valuation instant/date must equal the application reference instant/date. In Phase 1 `legacy-fixed` mode, the application reference is live or injected while financial valuation remains `2026-10-07T09:00:00Z` / `2026-10-07`.

## Bootstrap lifecycle

1. Resolve the context once at application bootstrap. The production default captures the actual instant at that boundary.
2. Generate or select one baseline using the explicit financial valuation and mode in the complete context.
3. Give server and client consumers the same serialised context and baseline identity.
4. Retain both through client navigation.
5. Do not tick, regenerate at midnight, or replace the baseline after session mutations begin.
6. A full reload or new application instance resolves a fresh default context.
7. Tests and future presentation scenarios may inject a complete fixed context.

In the Next.js App Router, “resolve once” means that the first serialised value accepted by the mounted root client provider is the authoritative application context. An RSC request made during client navigation may cause the server layout to evaluate and construct a candidate value, but that candidate is not a second application context and must not be consumed as authoritative state. Server-rendered temporal consumers are therefore limited to the initial document bootstrap until a later approved request/session propagation mechanism can carry the mounted context back to the server. This explicit boundary prevents a future Server Component from silently disagreeing with the mounted client application.

Phase 1 introduces this value and lifecycle without activating live-date financial generation. Until related fixtures migrate coherently, the legacy baseline continues to use its fixed `2026-10-07T09:00:00Z` valuation.

## Time meanings

| Term | Meaning | Source |
|---|---|---|
| Application reference instant | Frozen application-bootstrap reference for the session | `referenceInstant` |
| Application business date | Europe/London calendar date containing the application reference | Derived once |
| Baseline valuation instant | Frozen upper bound for immutable baseline completed facts | `financialValuation.instant` |
| Baseline business date | Europe/London date containing the baseline valuation instant | `financialValuation.businessDate` |
| User action timestamp | Actual time an in-session action occurs | Explicit operation dependency |
| Booking timestamp | When a posting becomes booked in the represented account | Event/posting rule or operation dependency |
| Value date | Calendar date used for financial value semantics | Explicit posting field/policy |
| Payment execution timestamp | When processing is attempted or initiated | Explicit lifecycle transition |
| Settlement timestamp | When the relevant financial movement becomes final/booked | Explicit lifecycle transition |
| Reporting generation timestamp | When an immutable report snapshot is created | Explicit operation dependency |

Neither application reference nor baseline valuation silently advances. A user action may occur after them, including after midnight, but must receive an injected action timestamp and use the action's London business date for validation. The action belongs only to the mutable overlay; it does not cause baseline generation to advance.

If a session crosses midnight:

- the baseline, its relative summaries and generated forecast boundary remain anchored to the frozen context;
- new operations use their injected action timestamps;
- an operation must not reinterpret or regenerate baseline records;
- UI copy that means baseline “today” must derive from the baseline business date;
- UI copy that means the time of a new action must derive from the action timestamp;
- a full refresh is the only default mechanism that obtains a new baseline context.

## Frozen-time versus action-time operations

Use the frozen context for baseline generation, historical status derivation, opening/closing balances, Cashflow valuation and baseline relative reporting periods.

Require an injected action timestamp for payment submission/approval/cancellation/completion, report creation, expense review/reconciliation, generated identifiers whose contract includes action time, and any future named mutation. Domain functions must not read the system clock.

An action that completes a payment after the baseline valuation instant may create overlay postings and effective balances atomically. It must not be inserted into the immutable baseline. Scheduled or pending actions do not book merely because wall time passes while the application is open; there is no background processor.

## Business calendar

The business calendar is a versioned, deterministic rule set independent of payment processing policy. Its required scope follows represented product claims. The shared foundation must support:

- Europe/London date conversion and GMT/BST transitions;
- weekends;
- England and Wales bank holidays and substitute days used by approved scheduling experiences;
- exceptional holidays only for the supported historical and longevity-test horizon;
- leap years, month-end and year-end.

No live external holiday service is required. Use a versioned algorithm and reviewed exceptional-date table only to the extent required by approved journeys. Dates outside a documented supported range must fail validation or use a deliberately simpler policy whose product limitation is explicit; they must never silently claim rail-specific correctness. A fixed ten-year future table is not a charter requirement.

## Processing policies

Ledger currently models individual payments without a public payment-rail field. The contract therefore defines capabilities, not unsupported named products:

| Policy | Eligible days | Completion rule | Adjustment |
|---|---|---|---|
| Immediate individual payment | Any represented service day | May complete the same day only before the valuation instant and after required approvals | No automatic weekend shift |
| Working-day individual payment | England/Wales working days | Completes only on an eligible day and before its rule cutoff | Scheduled non-working date moves to next working day |
| Internal transfer | Any supported service day | Both legs book atomically at the same effective instant | No unilateral leg shift |

Existing product contracts do not establish CHAPS, BACS, SEPA, SWIFT or batch execution. Those names and policies remain deferred until a product model represents them.

## Generator versioning

`generatorVersion` covers rules that change event identity or financial output. The same complete context and code version must reproduce the same baseline. A generator-version change creates a new deterministic universe: old golden fixtures remain tied to their version, and migration or fixture replacement must be explicit. A version change must not masquerade as the same record identity if immutable meaning changed.
