# Golden fixture specification

Golden fixtures are isolated future test inputs. Phase 0 defines them but does not add them to runtime datasets or package exports. Values are integer minor units and fixed to generator version `v1-contract` and seed `1042` unless stated otherwise.

| Fixture | Fixed scenario and required assertions |
|---|---|
| `GF-OPERATING-01` | GBP operating account opens at 1,000,000; external receipt +250,000 and payment -100,000 book; close is 1,150,000. Cashflow inflow/outflow and transaction projections match. |
| `GF-RESERVE-01` | Reserve opens at 5,000,000; one linked treasury credit +1,000,000 and interest +5,000 book; close is 6,005,000. No supplier activity. |
| `GF-EMPTY-01` | Equipment Reserve opens/closes at 76,302,917 with no postings; Historical Plant is closed at zero with no post-closure event. |
| `GF-PAY-COMPLETE-01` | Completed GBP payment of 125,000 links to exactly one source debit -125,000; completion and booking are at/before valuation. Retry does not add a second event. |
| `GF-PAY-SCHEDULED-01` | Scheduled GBP payment of 125,000 after valuation is a confirmed forecast commitment with no booked posting or historical transaction. |
| `GF-TRANSFER-GBP-01` | Same event links -500,000 Main and +500,000 Working Capital at one effective instant. Both accounts reconcile; eligible aggregate Cashflow is zero. |
| `GF-TRANSFER-FX-01` | Source GBP -100,000, destination USD +127,500 under stored `GBP/USD = 1.275000`, destination rounding to cents, plus separate GBP fee -500. Currencies are never directly summed. |
| `GF-CARD-01` | Settled purchases 10,000 and 5,000, settled refund 2,000, pending purchase 3,000 and declined 4,000. Expense settled spend is 13,000; committed is 3,000. One settlement includes eligible settled items once and books bank principal -13,000; expense records add zero money. |
| `GF-BOUNDARY-01` | Transfer -200,000 from eligible GBP Main to excluded restricted GBP account and +200,000 restricted leg. Eligible Cashflow changes -200,000; whole-estate GBP net is zero. |
| `GF-MONTH-END-01` | Valuation at London month end. Historical close and forecast opening are identical. A next-month scheduled commitment remains forecast-only. |
| `GF-BOUNDARY-BALANCE-01` | A bounded account snapshot uses a controlled closing position and derives its opening as closing minus visible signed postings. Every intermediate balance is valid and no balancing transaction exists. A controlled-opening variant derives the close forward. |
| `GF-WEEKEND-01` | Working-day payment scheduled on Saturday moves under its policy to Monday; an immediate-policy card authorisation may occur Saturday but cannot settle after valuation. |
| `GF-HOLIDAY-01` | Christmas/substitute holiday case uses the versioned England/Wales calendar and moves a working-day obligation to the defined next working day. |
| `GF-LEAP-01` | February 2028 includes 29 February; monthly rules, rolling boundaries and IDs remain deterministic without 28/29-day drift. |
| `GF-DST-01` | Instants immediately before/after 2027 Europe/London DST transitions derive the correct London business date; nonexistent/ambiguous local processing times follow an explicit reject-or-disambiguate policy. Server/client contexts match. |
| `GF-REPRODUCIBLE-01` | Two generations with the same complete context, seed, version and configuration are structurally equivalent. Changing the reference instant creates a separate snapshot and does not assert cross-context record identity. |
| `GF-LONGEVITY-01` | Current, +1 month, +1 year, +2 years and an additional later fixed date each produce a 12-month history and up-to-90-day forecast with comparable bounded operation counts. No case replays intervening closed-app years. |
| `GF-REPORT-01` | Report captures an effective-state revision, rows and CSV. A later overlay payment/posting does not change the stored report. |
| `GF-SESSION-01` | Fixed context plus baseline mounts, receives an atomic overlay change, survives navigation, and resets on remount. Fixed context recreates the exact baseline. |

## Fixture structure

Each future fixture should contain:

- complete `DemoTemporalContext`;
- minimal anchors and account policies;
- canonical events/postings or generation rules;
- expected public projections;
- expected balances and Cashflow aggregates;
- expected invariant results;
- a single-fault negative variant per relevant invariant.

Fixtures must avoid snapshots for core financial totals. Exact values and relationships should be readable in the test.

## DST disambiguation decision

Generation rules should specify valid London local times. If a configured time is nonexistent during spring transition, move it forward by the DST gap under an explicit calendar utility. If it is ambiguous during autumn transition, select the earlier instant unless the processing policy explicitly chooses the later one. Persist/compare the resulting UTC instant; never rely on host-local parsing.
