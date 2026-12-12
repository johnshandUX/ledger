# Workspace Settings V1

## Baseline and plan

The implementation starts at `main` commit `f27a787`, tagged `ledger-bank-payment-loop-v1.0`, one commit ahead of origin/main. The existing change in `docs/architecture/payments-immediate-execution.md` is outside this work.

Next App Router routes use ProductShell and explicit active workspace IDs. Accounts lives at the root; account detail already lives under /accounts. Workspace headers use existing page styles, and responsive data layouts use tables and cards for the same dataset. The design-system root exports server-safe primitives, with client entries for interactions. Storybook documents component behaviour and theme mappings use Ledger semantic tokens.

The root BankStateProvider owns immutable Synthetic Finance input and an EDS-001 overlay. Effective balances incorporate booked session transactions. Reporting has its own existing session provider and point-in-time outputs. Caldermere has a demo administrator and Morgan a viewer with shared baseline presentation and an isolated financial overlay. Effective demo user status and existing account-view, administration-manage and payment-create permissions govern settings access as applicable.

The charter supports contextual presentation and scoped demo operations. Adding an engine, external service, workspaces or durable state would exceed the charter and this increment.

- [x] Audit and capability decisions
- [x] Design-system settings composition and stories
- [x] Accounts and individual account reference
- [x] Workspace rollout
- [x] Integration and browser checks
- [x] Independent review and revisions
- [x] Human visual approval

## Capability matrix

| Workspace and route | Implemented capability | Classification and ownership | Dependencies and checks |
| --- | --- | --- | --- |
| Accounts /accounts/settings | Account ordering, preferred balance, closed accounts visibility | Functional, personal | Responsive account list and effective balance presentation. Check aggregate and history invariance. |
| Accounts /accounts/settings | Default account view | Planned | Desktop table and mobile cards are responsive presentations of one list. |
| Accounts /accounts/settings | Low and high balance monitoring | Simulated, shared | Currency-specific defaults, effective available balances and object overrides. |
| Account /accounts/[accountId]/settings | Nickname, description | Functional, shared | Administration-manage permission, effective account record, immutable identity. |
| Account /accounts/[accountId]/settings | Low and high balance thresholds | Simulated, shared | Inherit same-currency default, set custom amount or turn off. |
| Payments /payments/settings | Default payment account | Functional, personal | Immediate GBP journey, existing eligibility and actor permissions. Test explicit source precedence and execution. |
| Expenses /expenses/settings | Intentional empty state | No configurable capability | Current monthly overview and read-only team budget detail. |
| Reports /reports/settings | Default reporting period, default delivery destination | Functional, personal | Presets for new one-off reports and supported destinations for new recurring schedules. |
| Reports /reports/settings | Connected reporting | Connected, organisation context | Existing /reports?tab=connected tab. Verify navigation. |
| Cashflow /cashflow/settings | Estimated movement markers | Functional, personal | Existing chart markers. Keep projections and estimate explanations intact. |
| Cashflow /cashflow/settings | Minimum cash threshold | Simulated, shared | Existing GBP forecast low point, with in-view feedback and no calculation changes. |
| Treasury | Placeholder route | Excluded | Treasury and subroutes contain placeholder content. |
| Integrations | Planned feature route | Excluded | Reports owns the existing connected reporting destination. |

## Planned inventory

- Accounts workspace. Account groups, labels and transaction alerts. Group membership and permissions are open product decisions.
- Account object. Groups, labels, statement frequency and delivery, account access, payment controls and closure. Admin account administration and security routes have no implemented object-specific management journey.
- Payments. Default reference, payment view, status alerts, reminders, limits and approvals. The current activity variants are responsive and no authoritative limits or policies management destination exists.
- Expenses. Alternate view, reporting period, categories, receipts, approvals, card defaults, spending controls and team budget management. The monthly scope is fixed, and existing team budgets are read-only.
- Reports. Default format. CSV is the single supported format.
- Cashflow. Forecast horizon, included accounts and assumptions. Fixed 30-day forecast, reconciled at existing scope.
- Treasury. Reporting currency, currency display, liquidity thresholds, exposure monitoring, concentration and sweeping.
- Integrations. Connection management, default connection, synchronisation and data sharing preferences, and connection and synchronisation alerts.

## Implementation and ownership

The Bank uses one Settings cog action, contextual return links, active workspace navigation and Next.js metadata for each destination. SettingsPage, SettingsSection, SettingsRow and SettingsEmptyState are server-safe design-system exports. They use existing control styles and semantic tokens. The pattern contract and Storybook include personal and business guidance, controls, disabled and read-only states, connected and navigation links, empty state and a narrow dark-theme composition. The new pattern should be reflected in Figma after visual approval.

Personal settings belong to the active organisation and actor. They initialise only new configurations. An explicit payment source takes priority over a saved preference, and an unavailable default requires a fresh selection. The existing payment journey, permissions, validation, execution and posting are authoritative. Report delivery applies to new recurring configurations where the delivery option exists. The default period applies to new one-off configurations, including the one-off selection when recurring mode is turned off. An assisted draft keeps the period requested in the conversation. Confirmed schedules and previously generated files retain their saved values.

The current demo’s only shared configuration writer is the Caldermere administrator. Domain commands validate current permissions and eligibility with the effective actor and account state. Morgan may update its own personal display defaults and sees its existing read-only dataset projection. A full reload resets every setting. The Bank-issued account name is preserved in the immutable baseline. Account names in active Accounts, Payments and Reporting journeys read effective account data. The Activity and Audit route is a placeholder and the existing architecture has no applicable shared-configuration history.

Balance display emphasises the chosen balance while keeping both existing desktop columns. Mobile cards show the chosen balance and account details retain both figures. Account ordering preserves the existing seed presentation for each layout and supports explicit shared ordering across both views. Closed account visibility affects the list only. Currency-specific thresholds compare effective available balances, with explicit custom or off overrides and currency-specific inheritance. Cashflow can hide estimated markers while keeping the projected series and estimate descriptions intact. Minimum cash monitoring compares the existing forecast low point to a shared GBP threshold. Both monitoring features report status in the relevant page during the session.

## Review and verification

The independent review identified responsive ordering, organisation switching, effective roles, assisted report defaults, stale payment defaults, and focus and feedback after saving. Revisions addressed each finding. Re-review recommended **ACCEPT WITH MINOR FOLLOW-UP**. The final pass added direct input descriptions, visible disabled treatment and mobile header wrapping. The independent follow-up recommended **ACCEPT**.

- Bank regression suite. 404 tests across 69 files, including the immediate GBP payment loop, session transaction and balance projections, Accounts, Expenses, Reporting schedules and CSV, Cashflow and permissions.
- Design-system build and tests. 142 tests, package exports, semantic colour and token checks, and client boundary checks.
- Storybook production build, design-system TypeScript check and theme parity passed. All four Settings stories passed in Chrome, with the Storybook accessibility gate enabled.
- Synthetic Finance regression suite. 174 tests across 14 files. The Bank temporal-lifecycle browser check confirmed a stable reference during navigation and fresh references after reload and in an independent application instance.
- The production browser verified direct settings routes, contextual and history navigation, settings state, focus after save, per-organisation isolation, reload reset, and meaningful account, payment, report and cashflow effects. A separate browser test completed an immediate payment from the saved default and located the booked transaction in Account details.
- Browser visual and scoped axe checks covered all six settings pages and their entry actions at 1440, 820 and 390 pixels in light and dark appearance. The final mobile run also verified that headers, the cog and primary actions do not overlap. Local visual previews include each desktop destination, dark tablet Reports, mobile Accounts and account settings, and the Payments header action.
- Bank production compiled, type-checked and emitted routes with Webpack. Turbopack's worker port was blocked in this environment.
- Bank-wide lint has one pre-existing React Hooks lint error in `app/DemoTemporalContext.test.tsx:55`.
- The initial working tree contained an unrelated edit to `payments-immediate-execution.md`. It was preserved.

## Changed-file groups

- Bank settings route modules and shared settings UI in `apps/bank/app/workspace-settings`.
- Workspace header integrations and effective consumers in Accounts, Payments, Reporting and Cashflow. Expenses receives a header action and empty destination.
- BankStateProvider, settings commands, reducer integration and focused tests in Bank state. The Bank test configuration now resolves the existing design-system Tooltip entry.
- Server-safe settings pattern, styles, contract, stories, focused test and root export in the design system.

Human visual approval was granted on 12 December 2026 for Workspace Settings V1, the responsive header refinement and removal of the Reporting subtitle. The approval authorises committing and pushing the scoped implementation. A separate production deployment remains outside this approval.

## Responsive page header refinement

Human visual review requested a dedicated compact primary action row. The refinement formalises the existing content header as the design-system PageHeader composition. WorkspaceHeader continues to own shell navigation. Existing heading typography, action treatments and route destinations are preserved. Account details moves its existing payment action and saved account description into the shared header. The account metadata, balances and transaction history retain their existing responsibilities. This is a presentation-only refinement consistent with the charter's design-system and proportionality requirements.

- **Wide layout.** Identity, utility actions and primary actions share one row. The most prominent task remains rightmost.
- **Compact layout.** At 42rem of available header width or less, the title and utilities share the first row, descriptions sit below the title, and the primary action group receives its own row. One primary action fills that row. Utility actions retain their contextual names, existing secondary treatment and a minimum 44 × 44px target.
- **Multiple and optional actions.** Action groups wrap at their allotted widths and reserve space for longer titles. Optional groups render only if supplied. The compact threshold follows the existing settings width convention, so changing shell navigation width can change the layout at a fixed viewport.
- **Scope.** Accounts, Account details, Payments, Expenses, Reports and Cashflow use PageHeader. Expense activity, team details and the separate WorkspaceHeader shell retain their existing compositions.

The refinement changes the six route or experience components, their header styles, the shared Settings action and its stylesheet, and the design-system root export, PageHeader composition, styles, documentation, tests and Storybook examples. The design-system pattern should be reflected in Figma as a follow-up.

### Refinement verification

The design-system build passed with 144 unit tests and the package export and client-boundary checks. Bank TypeScript, the Webpack production build, targeted lint and all 404 Bank tests passed. Storybook production built successfully. All seven PageHeader stories and four Settings stories passed in Chrome. The existing Application Navigation overlay story still fails its pointer-focus assertion when run independently. Its design-system source and styles are outside this refinement.

The independent review accepted the header composition, the scoped collapsed-shell adjustment and the reuse of existing button treatments. Tablet validation also exposed horizontal expansion from the Reports table's intrinsic width. The Reports grid now stays within the workspace column, and the existing report cards replace the table at the shared compact width.

| Refinement files | Change |
| --- | --- |
| `apps/bank/app/page.tsx`, `accounts/[accountId]/AccountDetailsExperience.tsx`, `payments/page.tsx`, `expenses/page.tsx`, `reports/ReportingHome.tsx`, `cashflow/page.tsx` | Supply page identity and separate action groups. |
| `apps/bank/app/accounts.css`, `payments/payments.css`, `reports/reporting.css`, `ProductShell.css` | Keep page typography, replace local header layout rules, contain Reports content and keep the collapsed navigation control in flow. |
| `apps/bank/app/workspace-settings/SettingsAction.tsx`, `workspace-settings/workspace-settings.css` | Reuse the shared utility action styles and remove the workspace-specific header layout. |
| `packages/design-system/src/index.ts` and `components/PageHeader` | Export the server-safe composition with styles, documentation, unit tests and stories. |

The final Chrome matrix passed all 84 combinations of six headers, seven viewport widths (320, 375, 390, 430, 768, 1024 and 1440px) and two appearances. Checks covered workspace overflow, title and action overlap, untruncated labels, 44px utility targets, full-width compact primary actions and absent-action spacing. The 430px first paint was verified with JavaScript disabled. At 768px, closing the inline navigation returned the Reports header to its horizontal layout while keeping the reveal button clear of the title. Keyboard tests reached the settings and primary destinations, preserving the account-specific payment source. A saved long nickname and account description wrapped at 320px and kept Make a payment visible.

Visual evidence includes 390px before-and-after screenshots for Payments, Reports and Account details, 1440px Payments, dark Reports at 768px with navigation expanded and collapsed, and the long account identity at 320px. The final Reporting workspace header uses the title alone, following the approved subtitle removal.

### Approved commit scope

The final audit identified 44 implementation files across Bank, the design system and this report. The pre-existing change to `docs/architecture/payments-immediate-execution.md` remains outside the settings commit. The scope contains no deployment configuration or unrelated changes. The commit is based on the already-tagged immediate payment loop commit `f27a787`.

The known pre-existing lint failure is the `react-hooks/globals` rule in `apps/bank/app/DemoTemporalContext.test.tsx:55`, where the test probe assigns to `observed` during render. The existing Storybook `Responsive Navigation Overlay` story reports that the dialog matches `:focus-visible` after pointer opening, where the story expects false. Both test sources remain unchanged.
