# Financial invariant matrix

Fixture names refer to [golden fixture specification](golden-fixture-specification.md). P0 means financial/architectural integrity failure, P1 a material consistency/regression failure, and P2 a quality or performance review failure.

| ID | Description and entities | Expected behaviour | Validation method | Positive fixture | Negative fixture | Phase | Severity |
|---|---|---|---|---|---|---:|---|
| `FIN-BAL-001` | Account opening, postings, close | Opening plus signed booked postings equals closing per account/currency | Exact integer equation for every generated window | `GF-OPERATING-01` | Alter close by 1 minor unit | 2 | P0 |
| `FIN-BAL-002` | Bounded snapshot boundary | Controlled opening or closing boundary and all intermediate balances follow the account policy without a balancing event | Recalculate the boundary and path from visible booked postings | `GF-BOUNDARY-BALANCE-01` | Add an unexplained balancing posting or violate the configured boundary | 2 | P0 |
| `FIN-BAL-003` | Ledger versus available | Available applies only explicit holds, restrictions or facilities | Recalculate availability components | `GF-CARD-01` | Treat pending movement as booked | 2/4 | P1 |
| `FIN-BAL-004` | Restricted and closed accounts | Closed receives no later posting; restricted availability follows policy | Status/date and availability validation | `GF-EMPTY-01`, `GF-BOUNDARY-01` | Post to closed account | 2 | P1 |
| `FIN-ID-001` | Stable event identity | Same complete context and stable key produce the same ID and immutable facts | Generate the same snapshot twice | `GF-REPRODUCIBLE-01` | Change ID with unchanged complete inputs | 2 | P0 |
| `TMP-001` | Baseline completed timestamps | Booked/completed baseline timestamps are not after valuation | Upper-bound comparison | `GF-WEEKEND-01` | Book 1 ms after valuation | 2 | P0 |
| `TMP-002` | Server/client agreement | Both receive identical complete temporal context and baseline identity | Integration assertion at bootstrap/hydration | `GF-DST-01` | Client derives another business date | 1 | P0 |
| `TMP-003` | Frozen session context | Navigation does not advance context; injected context is reproducible | Provider/navigation/remount tests | `GF-DST-01` | Regenerate after navigation | 1 | P1 |
| `PAY-001` | Completed payment and posting | Exactly one principal debit matches source, amount and currency | Relationship cardinality and equality | `GF-PAY-COMPLETE-01` | Mismatched amount/account | 2/3 | P0 |
| `PAY-002` | Non-completed payment | Draft/awaiting/scheduled/processing/failed/cancelled has no principal booked posting | Status-to-posting query | `GF-PAY-SCHEDULED-01` | Processing payment has booked principal | 2/3 | P0 |
| `PAY-003` | Duplicate booking prevention | One payment cannot create principal twice; retry is idempotent | Unique relationship/idempotency-key validation | `GF-PAY-COMPLETE-01` | Duplicate principal event | 2/4 | P0 |
| `PAY-004` | Lifecycle coherence | Represented status timestamps agree and are ordered | Status-specific schema/refinement checks | `GF-PAY-COMPLETE-01` | Cancelled record with completedAt | 2/4 | P1 |
| `TRF-001` | Same-currency transfer | Linked debit/credit principal are equal/opposite and atomic | Transfer relationship and signed sum per currency | `GF-TRANSFER-GBP-01` | Missing credit leg | 2 | P0 |
| `TRF-002` | Cross-currency transfer | Source/destination amounts match stored rate convention and rounding; fee separate | Decimal/rational rate calculation and relationship checks | `GF-TRANSFER-FX-01` | Unexplained destination amount | 2/3 | P0 |
| `TRF-003` | Eligible internal transfer Cashflow | Eligible-to-eligible same-currency transfer nets zero | Aggregate eligible postings by event/currency | `GF-TRANSFER-GBP-01` | Count debit as outflow only | 2/3 | P0 |
| `CARD-001` | Card status and expense contribution | Settled purchase adds, settled refund subtracts, pending purchase commits, declined/reversed contributes zero | Expense selector exact totals | `GF-CARD-01` | Count declined purchase | 2/3 | P1 |
| `CARD-002` | Card settlement linkage | Each included settled card transaction is settled once; no re-settlement | Unique membership and amount reconciliation | `GF-CARD-01` | Same card transaction in two settlements | 2/3 | P0 |
| `CARD-003` | Expense double-count prevention | Expense record adds workflow only; organisation cash outflow counts settlement, not purchases again | Cross-domain aggregation assertion | `GF-CARD-01` | Sum purchase and settlement as two costs | 2/3 | P0 |
| `CF-001` | Historical Cashflow | Daily close equals eligible ledger aggregation | Recalculate each date from openings/postings | `GF-OPERATING-01` | Independent assumed close | 2/3 | P0 |
| `CF-002` | Eligibility boundary | Internal eligible transfer nets zero; crossing transfer contributes eligible leg only | Event-scoped eligible aggregation | `GF-BOUNDARY-01` | Net excluded leg into GBP eligible cash | 2/3 | P0 |
| `CF-003` | History/forecast continuity | Forecast opening equals valuation close from the same effective state | Exact boundary equality | `GF-MONTH-END-01` | Forecast opens from stale snapshot | 2/3 | P0 |
| `CF-004` | Forecast classification | Confirmed commitments remain separate from estimated assumptions | Type/category disjointness and totals | `GF-PAY-SCHEDULED-01` | Label estimate as confirmed | 2/3 | P1 |
| `RPT-001` | Reporting snapshot | Rows/CSV reflect one effective-state revision and do not mutate later | Generate, mutate overlay, compare stored output | `GF-REPORT-01` | Download re-queries changed state | 3/4 | P1 |
| `DET-001` | Deterministic generation | Same complete context, seed, version and configuration produce structurally identical output | Deep equality and canonical serialization | `GF-REPRODUCIBLE-01` | Hidden system-clock dependency | 2 | P0 |
| `BND-001` | Bounded generation | Generation work depends on configured window size, not elapsed time from a permanent origin | Compare operation counts and benchmark distributions across distant reference years | `GF-LONGEVITY-01` | Replay all years since calibration | 2+ | P0 |
| `EDS-001` | Atomic session mutation | Related deltas all apply or none; baseline remains unchanged | Pre/post deep snapshot and failure injection | `GF-PAY-COMPLETE-01` | Payment status changes without posting | 4 | P0 |
| `EDS-002` | Navigation stability | Overlay and temporal context survive client navigation without regeneration | Route integration test | `GF-SESSION-01` | Provider remount on route change | 1+ | P1 |
| `EDS-003` | Refresh reset | Remount discards overlay and reproduces baseline for a fixed context | Provider remount/browser reload test | `GF-SESSION-01` | Overlay survives reload/storage | 1+ | P1 |
| `PERF-001` | Generation and query budgets | Agreed benchmark distributions remain within budgets | Versioned benchmark harness and p95 | Target-size golden configuration | Intentional threshold breach | 2+ | P2 |

## Validation policy

- Financial assertions use exact minor-unit values, never floating-point equality.
- Cross-currency validation uses an explicit stored quote convention and deterministic rounding.
- Negative fixtures introduce one fault only and must fail with the expected invariant ID.
- P0 invariants block migration of the affected domain.
- P1 invariants block product integration unless a documented temporary exception is human-approved.
- Golden fixtures validate contracts; they are not substitutes for property-based/multi-seed tests in implementation phases.
