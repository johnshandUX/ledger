# Ledger Bank

Ledger Bank is the separate reference implementation for LedgerOS. It is a fictional commercial banking prototype using the shared Caldermere synthetic-finance environment and the local Ledger Design System package. It is not a production banking service.

## Finance data

The consumer boundary is intentionally narrow:

`Caldermere finance environment → shared selectors/calculations → Bank finance adapter → product UI`

The Bank root layout resolves a Europe/London reference and creates a bounded Caldermere snapshot for the application. `BankStateProvider` accepts that baseline and holds it stable through client navigation. Accounts, Payments, Expenses, Cashflow and Reporting share its financial records. Account balances remain integer minor units until the shared Bank formatting adapter converts them for display.

The migrated Accounts and account-detail experiences now use the complete Caldermere account estate and recent Caldermere transactions. The old app-local account, transaction, payment, beneficiary, business and user fixtures were removed so there is one finance source of truth. Amelia Hart (`user-amelia-hart`) is the deterministic development identity; this is presentation context, not authentication or session management.

Future Bank features should consume shared synthetic-finance selectors and calculations through this adapter. Replacing Caldermere with a backend should change the adapter rather than presentation components.

## Application navigation

Ledger Bank composes the shared Application Navigation pattern in `app/ProductShell.tsx`. The design system owns the open/closed desktop shell, responsive modal navigation, menus, focus behaviour and visual treatment. Bank owns the route list, active-route resolution, product identity, organisation context and user data. Accounts, Payments, Expenses, Cashflow and Reporting provide implemented journeys. Admin and Integrations retain their implemented views, and planned destinations display Bank-owned placeholders.

Interactive simulations follow [EDS-001: Ephemeral Demo State](../../docs/architecture/EDS-001-ephemeral-demo-state.md). Bank-owned in-memory state holds temporary changes, including generated reports and recurring schedules, across client navigation. A full reload resolves a fresh reference and resets session changes.

Financial mutations are introduced as [feature-driven domain operations](../../docs/architecture/EDS-001-ephemeral-demo-state.md#feature-driven-domain-operations): named, typed and atomic customer tasks implemented alongside the product feature that needs them, rather than through a speculative general-purpose mutation framework.

## Immediate payment demonstration

Start in Caldermere as Amelia Hart with `LEDGER_DEMO_REFERENCE_INSTANT` unset for the dynamic demo.

1. Open an eligible GBP current account and note its available and ledger balances. In Cashflow, note current cash, the forecast and the booking day's actual outflows.
2. Choose **Make a payment**, select a saved external GBP beneficiary, and enter £75,000 if the source has enough available funds. Otherwise choose an amount its available balance supports. Enter a distinctive reference and review the instruction.
3. Choose **Confirm payment**. Open the completed payment details from the receipt, follow the source account link, and find the booked debit by its reference.
4. Return to Cashflow. The booking day's actual outflow increases by the payment amount. Current cash and forecast opening and closing cash decrease by the same amount, while forecast commitments and estimates stay in place.
5. In Reports, create a transaction activity report for the source account and London booking day. Use **Outgoing** and, if useful, GBP and the exact amount as filters. Compare the preview with the downloaded CSV and revisit the output in **My reports**.
6. Navigate between those routes to verify the session remains intact. Refresh to clear the payment, its financial effects and the generated report. An independent browser instance starts from its own dynamic baseline.

See the [payment loop architecture and release gate](../../docs/architecture/payments-immediate-execution.md) for the supported scope and reproducible regression scenario.

## Local development

From the repository root:

```bash
npm install
npm run dev:bank
```

Open the local URL printed by Next.js, normally `http://localhost:3000`.

## Validation

```bash
npx tsc -p apps/bank/tsconfig.json --noEmit
npm -w apps/bank run lint
npm -w apps/bank run test
npm run build:bank
```

For reproducible local validation, set the server-side `LEDGER_DEMO_REFERENCE_INSTANT` to an explicit UTC instant.

## Production deployment

The bank is deployed as a dedicated Vercel project, separate from the LedgerOS website:

- **Public URL:** `https://bank-seven-delta.vercel.app`
- **Project:** `john-shands-projects/ledger-bank`

- **Root Directory:** `apps/bank`
- **Framework Preset:** Next.js
- **Install Command:** leave automatically detected
- **Build Command from the app root:** `npm run build`
- **Required workspace access:** `packages/design-system` and `packages/synthetic-finance`
- **Temporal reference:** leave `LEDGER_DEMO_REFERENCE_INSTANT` unset in production so each new application instance uses the current time

## Consolidated baseline

The 8 December 2026 consolidation is identified by the annotated `ledger-bank-consolidated-v1.0` tag. The runtime is the same accepted source already running in production before consolidation. Compared with the previous GitHub main, the release adds the [accepted Dynamic Synthetic Data V1 implementation](../../docs/architecture/dynamic-synthetic-data-v1/phase-3-activation.md), including BANK-01 through BANK-06, and the app-owned Cashflow composition through Phase 1B Stage 2. Cashflow includes linked chart inspection, forecast breakdown, low-point insight, money-in and money-out comparison, and upcoming movements.

Reporting V1.3 remains available with My reports, Connected reporting, transaction filters, CSV snapshots, recurring schedules and the shared Conversation handoff. The handoff keeps the configuration editable before report generation or schedule creation. The release also preserves the responsive sidebar controls, shared DataTable correction, and existing Accounts, Payments, Expenses, Admin, Integrations and planned states. The source changes since the previous GitHub main cover `apps/bank`, `packages/synthetic-finance`, `packages/design-system`, and the Bank architecture records. The consolidation commit updates this release record.

The Reporting V1.4 instant-generation work and proposed visualisation guidance are preserved in the local-only branch `local/preserve-reporting-v1.4-and-visualisation` at `fe4731f`. This includes the Reporting UI, domain operations, interpreter, styles and tests, the shared Conversation action metadata and tests, and the draft design-system guidance. The consolidation uses the accepted Charter and EDS-001 without architecture exceptions.

Physical-device and network latency validation remains a maintenance item. The release tag annotation records the release evidence.

## Deployment configuration

In the Root Directory settings, keep **Include source files outside of the Root Directory in the Build Step** enabled so Vercel can read the root lockfile and both shared packages. Vercel enables this by default for modern projects, but it should be verified during import. The repository uses standard npm workspaces, so the install command should remain auto-detected rather than overridden.

When moving to another production URL:

1. Set `NEXT_PUBLIC_LEDGER_BANK_DEMO_URL` on the separate `apps/site` Vercel project.
2. Rebuild the LedgerOS website so its showcase links to the bank.
3. Test the external link, desktop/mobile account views and account-detail routes in production.
4. Configure a bank subdomain only after the generated Vercel URL is working.

The generated Vercel URL has been verified against the account overview and account-detail routes. Configure a custom bank subdomain only when the wider LedgerOS domain is ready.
