# Caldermere account-purpose matrix

Calibration instant: `2026-10-07T09:00:00Z`. Balances are ledger / available in major units. Ranges describe ordinary generated events, not quotas or hard validation limits. All accounts prohibit generated negative balances until an explicit overdraft facility is approved.

Existing Cashflow eligibility is retained: active, GBP, non-restricted accounts. “Main” means `account-main-operating`.

## Intentional empty states

- `account-historical-plant` remains closed, zero balance and empty within the retained period.
- `account-equipment-replacement` remains an active designated reserve with a controlled boundary balance and no retained-window movements. Existing contracts do not require deposit interest. Its synthetic convention is non-interest-bearing or non-crediting during the retained window.

Equipment Replacement is therefore approved as the second empty state, subject to human approval of this contract set.

## Matrix

| ID / name | Type, currency, status | Calibration L / A | Purpose and frequency | Typical classifications and ordinary amount | Relationships / counterparties / interest | Cashflow / constraints |
|---|---|---:|---|---|---|---|
| `account-main-operating` Main Operating | current GBP active | £184,320.48 / £179,802.15 | Central treasury and residual operations; 3–8/wk | funding, sweeps, rent, core overhead; £5k–£300k | Hub for regional, payroll, tax, suppliers, reserves and FX; landlord/service providers; no assumed interest | Eligible; no overdraft approved |
| `account-general-operations` General Operations | current GBP active | £92,441.10 / £89,754.02 | Routine overhead; 5–15/wk | software, telecoms, professional services, office costs, fees; £20–£25k | Funded by Main; Lumen, Harbour and operating suppliers | Eligible; fees separate from principal |
| `account-cardiff-operations` Cardiff Operations | current GBP active | £7,842.73 / £7,349.55 | Low-volume regional branch; 1–5/wk | local receipts, facilities, travel, supplies; £25–£12k | Main funding/sweeps; regional suppliers and UK customers | Eligible; must gain history |
| `account-bristol-operations` Bristol Operations | current GBP active | £127,459.20 / £124,960.02 | Regional operations; 2–6/wk | receipts, facilities, local overhead; £50–£20k | Main funding/sweeps; UK customers and regional suppliers | Eligible; must gain history |
| `account-birmingham-operations` Birmingham Operations | current GBP active | £63,054.88 / £61,021.45 | Regional operations; 2–6/wk | receipts, utilities, logistics, supplies; £50–£20k | Main funding/sweeps; Driftway, Greenline, UK customers | Eligible; must gain history |
| `account-supplier-payments` Supplier Payments | current GBP active | £278,641.91 / £224,180.07 | Weekly AP runs plus ad hoc; 10–30/wk | supplier payments; £450–£125k | Funded by Main/Working Capital; Apex, Boreal, Cedar, Driftway, Kestrel, North Coast | Eligible; completed payments require one matching booking |
| `account-procurement-payments` Procurement Payments | current GBP active | £142,986.04 / £128,794.40 | Contracted procurement; 5–15/wk | components and production services; £1k–£150k | Main/Working Capital; Ironwood, Junction, Meridian, Cedar | Eligible; distinguish operating procurement from capex |
| `account-capital-expenditure` Capital Expenditure and Plant Modernisation | current GBP active | £450,000.00 / £431,500.00 | Occasional plant investment; 0–3/mo | equipment, installation, project milestones; £25k–£500k | Main/Strategic funding; Forge, Junction; Equipment Reserve only outside empty-window policy | Eligible; exceptional values permitted |
| `account-monthly-payroll` Monthly Payroll | current GBP active | £387,529.44 / same | Payroll clearing; concentrated 2–4/mo | funding, payroll principal, corrections; £1k–£400k | Main/Working Capital and payroll beneficiary | Eligible; last working day; no supplier noise |
| `account-payroll-tax-benefits` Payroll Tax & Employee Benefits | current GBP active | £89,642.10 / £84,122.10 | PAYE/NIC, pensions and benefits; 2–5/mo | funding and obligations; £5k–£150k | Main/Payroll; HMRC and benefit providers | Eligible; documented obligations only |
| `account-vat` VAT Account | current GBP active | £226,745.92 / same | VAT reserve and quarterly settlement; 1–3/mo plus quarter | reserve transfer, HMRC settlement; £10k–£250k | Funded by Main/receipts; HMRC | Eligible; no tax calculation engine |
| `account-corporation-tax` Corporation Tax Reserve | current GBP active | £315,500.75 / same | Tax reserve and fictional settlement; 1–2/mo plus obligation | reserve transfer, HMRC settlement; £20k–£400k | Main; HMRC; no interest | Eligible; policy amount, not calculated liability |
| `account-uk-customer-receipts` UK Customer Receipts | current GBP active | £532,287.61 / £529,051.18 | Primary UK receivables; 2–8/working day | receipts, part-payments, refunds/reversals; £1k–£250k | Oakwell, Pennine, Quayside, Summit, Union; sweeps to Main/reserves; invoice links where available | Eligible; high-volume receipt account |
| `account-wholesale-receipts` Wholesale Receipts | current GBP active | £198,043.32 / same | Wholesale collections; 1–5/working day | remittances and deposits; £500–£150k | Trident, Redwood, Ironwood, Summit; Main sweeps | Eligible |
| `account-export-receipts-gbp` Export Receipts — Sterling Settlement | current GBP active | £113,728.89 / £109,928.89 | GBP export receipts; 2–8/wk | export settlements and charges; £2k–£250k | Redwood, Meridian and export customers; Main sweeps | Eligible |
| `account-expense-cards` Corporate Expense Card Settlement | current GBP active | £4,268.15 / £3,124.47 | Commercial charge-card settlement; normally 1/mo plus adjustments | statement settlement, refund, issuer fee; £500–£100k | Primary funding account; aggregate linked card settlement; no interest | Eligible; pending authorisation may affect availability only if explicit |
| `account-merchant-refunds` Customer Credits and Merchant Refunds | current GBP active | £12.34 / same | Refund clearing; 0–5/wk | refunds and reversals; £10–£25k | Main/receipt funding; customer counterparties | Eligible; low residual balance expected |
| `account-insurance-rates` Property Insurance, Rates and Utilities | current GBP active | £48,846.03 / £42,129.00 | Property overhead; 3–8/mo | rent/rates, energy, facilities, insurance; £200–£100k | Main; Ember, Greenline, landlord and insurer | Eligible; no generic daily supplier traffic |
| `account-instant-access-reserve` Instant Access Reserve | deposit GBP active | £1,204,884.51 / same | Short-term liquidity; 1–4/mo | treasury transfer, optional interest; £50–£500k transfer, £50–£5k interest | Main; interest only under approved product rule | Eligible; no supplier payments |
| `account-working-capital-reserve` Working Capital Reserve | deposit GBP active | £987,456.12 / same | Payroll/AP buffer; 1–4/mo | funding, replenishment, optional interest; £100k–£750k | Main, Payroll, Supplier, Procurement | Eligible; no unrelated direct spend |
| `account-equipment-replacement` Equipment Replacement Reserve | deposit GBP active | £763,029.17 / same | Designated long-term reserve; 0 in retained window | none | Controlled boundary balance only; no interest credit in retained window | Eligible; intentional active empty state |
| `account-strategic-liquidity` Strategic Liquidity Deposit | deposit GBP active | £2,156,400.88 / same | Long-term strategic liquidity; 1–2/mo or quarter | placements, withdrawals, optional interest; £250k–£1.5m | Main/Capital Expenditure | Eligible; must gain sparse history; no supplier noise |
| `account-usd-operating` USD Operating | currency USD active | $246,815.50 / $239,910.05 | USD operations/treasury; 2–10/wk | supplier payments, transfers, charges; $500–$150k | USD Receipts/Export and approved FX relationship; Westhaven/USD suppliers | Ineligible; not GBP payment source |
| `account-usd-receipts` USD Customer Receipts | currency USD active | $184,397.72 / same | USD collections; 1–5/wk | receipts and reversals; $2k–$250k | Westhaven/USD customers; USD Operating or FX transfers | Ineligible |
| `account-usd-export-settlement` USD Export Settlement | currency USD active | $97,021.88 / $94,021.88 | Export settlement; 1–4/wk | consolidated receipt and fee; $5k–$300k | Export counterparties; USD Operating or FX conversion | Ineligible |
| `account-eur-operating` EUR Operating | currency EUR active | €214,563.40 / €209,441.20 | EUR operations/treasury; 2–8/wk | funding, supplier payment, charge; €500–€150k | EUR Receipts/Supplier and approved FX relationship | Ineligible; not GBP payment source |
| `account-eur-receipts` EUR Customer Receipts | currency EUR active | €168,039.05 / same | EUR collections; 1–5/wk | receipt, part-payment, reversal; €2k–€250k | Valence, Zuidhaven and EU customers; EUR Operating/FX | Ineligible |
| `account-eur-supplier-payments` EUR Supplier Payments | currency EUR active | €74,152.66 / €69,827.71 | EUR AP; 2–8/wk | supplier payment and charge; €500–€125k | EUR Operating/Receipts; Valence and EU suppliers | Ineligible; historical model supports EUR though current V2 UI does not |
| `account-restricted-project` Restricted Project Account — Regional Innovation Grant | restricted GBP restricted | £450,000.00 / £0.00 | Grant project; 0–3/mo when active | grant receipt, approved project spend, reversal; £1k–£450k | Grant body and approved suppliers; no interest assumed | Ineligible; zero available; not a payment source |
| `account-historical-plant` Historical Plant Operations Account (Closed) | current GBP closed | £0 / £0 | Closed historic account; 0 in retained window | none | No post-closure postings, holds, interest or payment use | Ineligible; intentional closed empty state |

## Coverage outcome

The target is 28 accounts with representative history. Cardiff, Bristol, Birmingham and Strategic Liquidity must gain purpose-appropriate history. Transaction density remains deliberately heterogeneous; sparse tax/reserve/restricted accounts are valid when their periodic rules are represented.
