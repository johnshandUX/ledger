# Caldermere commercial activity policy

## Fictional company profile

Caldermere Ltd is an established UK mid-market trading and light-industrial business with regional operations, domestic wholesale customers, export activity, plant investment, a commercial card programme and central treasury management. The policy creates presentation-grade synthetic behaviour, not accounting, payroll or tax advice.

Financial year: 1 January–31 December.

The generator models business events and configured obligations; it does not calculate taxable profit, VAT returns, payroll deductions or statutory liabilities from first principles.

## Recurring conventions

| Activity | Convention |
|---|---|
| Payroll | Last England/Wales working day monthly; funding normally precedes principal booking |
| Rent | First working day monthly where the property convention applies |
| Supplier runs | Weekly working-day runs plus deterministic ad hoc payments |
| Customer receipts | Variable across working days, with occasional valid weekend/instant settlement only under an approved policy |
| VAT | Quarterly reserve and fictional HMRC settlement; configured amount, not computed return |
| Corporation tax | Approved fictional profile: one annual obligation nine months and one day after the 31 December year end, adjusted by the working-day policy, with monthly reserve allocations; no instalment regime is implied |
| Software | Monthly subscriptions plus a small number of annual renewals |
| Insurance | Annual or quarterly premium schedule according to counterparty rule |
| Utilities | Monthly variable charges with seasonal energy weighting |
| Capital expenditure | Occasional milestone or equipment events; never uniform monthly noise |
| Reserves | Purpose-specific transfers; interest only on accounts whose rule explicitly enables it |
| FX activity | International receipts, supplier payments and linked treasury conversion events |
| Regional operations | Lower-volume receipts and local costs, periodically funded or swept by Main |
| Cards | Proposed commercial charge-card model with aggregate issuer settlement; cadence requires human confirmation before revised Phase 2 relationship work |

## Variability policy

Randomness is deterministic and partitioned by stable event key. Rules may vary:

- occurrence day within a permitted processing window;
- time within plausible business or service hours;
- amount within counterparty- and activity-specific bands;
- counterparty selected from an approved role/currency pool;
- monthly volume and customer mix;
- seasonal trading intensity;
- exceptional capital or maintenance expenditure.

Rules must reproduce identities and immutable facts for the same complete generation inputs. Stability across different reference instants is optional and must not add unbounded generation or checkpoint requirements.

Recommended seasonality is modest: quieter late December/early January operating activity, stronger spring/autumn trade periods, and configurable project milestones. It must not imply unsupported sector precision.

## Counterparty and amount integrity

- Currency must match the account and relationship.
- Supplier payments use supplier counterparties; receipts use customers.
- Tax payments use HMRC-like curated relationships.
- Internal treasury movements do not invent an external counterparty.
- Ordinary amount ranges in the account matrix guide distribution; exceptional events require an explicit rule/classification.
- Identical monthly amounts and dates should be avoided unless the obligation is genuinely fixed.

## Tax profile assumptions

Caldermere uses a fictional standard UK company profile with a 31 December year end. V1 represents configured VAT and corporation-tax obligations only. It does not determine VAT schemes, taxable profit, marginal relief, quarterly instalment eligibility, PAYE/NIC calculations or statutory accuracy. Any change to the fictional profile is a versioned policy change.

## Dataset planning ranges

- 30 accounts retained; 28 with history.
- 12 rolling historical months.
- 6,000–9,000 bank transactions.
- 1,000–1,500 payment records.
- 2,000–3,000 card transactions.
- Up to 90 forecast days.

These are review ranges, not generation quotas. Financial rules, reconciliation and credible account density take priority. A lower record count is acceptable if all purpose and presentation criteria are met.
