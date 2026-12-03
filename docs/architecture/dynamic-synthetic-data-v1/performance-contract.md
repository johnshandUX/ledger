# Performance contract

## Audit reference

Warm local Node measurements against the pre-V1 dataset were approximately:

- dataset generation mean: 5.4 ms;
- Cashflow history plus forecast: 0.64 ms;
- uncompressed JSON dataset: 717 KB.

These are orientation measurements, not browser or production guarantees. They exclude network transfer, browser parsing, hydration, rendering and production-host variability.

## Provisional budgets

| Measurement | Budget |
|---|---:|
| Dataset generation p95 | ≤ 50 ms |
| Validation plus index construction p95 | ≤ 75 ms |
| Ninety-day Cashflow derivation p95 | ≤ 20 ms |
| Busiest-account filter/sort p95 | ≤ 20 ms |
| Twelve-month report query p95 | ≤ 100 ms |
| Baseline regeneration during navigation | 0 |

Provisional browser and payload review thresholds:

| Measurement | Provisional threshold |
|---|---:|
| Uncompressed serialised baseline | ≤ 8 MB |
| Compressed bootstrap transfer | ≤ 2 MB upper review threshold |
| Client JSON parse p95 | ≤ 50 ms |
| Client index/provider initialisation after parse p95 | ≤ 75 ms |
| Retained browser heap attributable to baseline and indexes | ≤ 50 MB |
| Hydration regression on affected route versus stored baseline p95 | ≤ 100 ms |
| Route-level first-load JavaScript regression | ≤ 50 KB compressed per affected route |
| Shared JavaScript regression | ≤ 100 KB compressed |

These are review thresholds rather than desired targets or automatic optimization mandates. The compressed bootstrap payload of 2 MB is specifically an upper review threshold. Crossing it requires architecture review; approaching it should prompt measurement of server projection, workspace slicing or other evidence-based alternatives. Establish representative browser thresholds before revised Phase 3 activation and refine them during Phase 4 hardening; these provisional values are not Phase 1 CI gates.

## Benchmark methodology

1. Pin Node, browser, OS/runner class, generator version, seed and reference context.
2. Use the approved target-size configuration and a separately retained current-baseline configuration.
3. Warm up before sampling; report sample count, median, p95 and maximum.
4. Run generation/validation/query benchmarks in one controlled process without test-runner concurrency.
5. Measure browser parsing, memory, hydration and navigation in a production build on a named browser version.
6. Measure compressed bytes from the actual response artifact, not an assumed ratio.
7. Record route bundle output from the production build and compare to a stored pre-phase baseline.
8. Fail CI only after runner variance and thresholds are agreed; until then, report regressions for review.

Phase 0 introduces no optimization. Indexes, workspace slicing and serialization changes require measured justification in their implementation phase.
