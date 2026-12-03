# Ledger Bank Product and Architecture Charter

- **Status:** Accepted foundational charter
- **Scope:** Ledger Bank product design, experience design, synthetic data, application architecture and implementation planning
- **Decision owner:** Human Ledger project owner, acting as product and architecture authority
- **Precedence:** Governs narrower Ledger Bank requirements and architecture decisions unless this charter is explicitly amended
- **Canonical principle:** Ledger Bank is an experience-led, ephemeral commercial banking demonstration. Its architecture exists to enable credible, interactive and temporally relevant user experiences, not to reproduce the infrastructure of a real bank.

## Purpose and authority

Ledger Bank is a fictional commercial banking product prototype for exploring, demonstrating and evaluating customer experiences. It supports product and UX exploration, information architecture, end-to-end journeys, AI-enabled banking concepts, design-system evaluation and learning about AI-assisted product delivery.

Ledger Bank is not intended to become a production banking platform, complete financial simulator or deployable banking infrastructure solution. Production banking patterns are not defaults. They are appropriate only when they provide proportionate, evidenced value to an approved demonstration experience.

This charter is the central authority for deciding what Ledger Bank should optimise for. It applies when planning a workspace, proposition or journey; creating implementation prompts; evaluating architecture or infrastructure; introducing synthetic data; establishing acceptance criteria; and reviewing implementation complexity.

Narrower specifications and architecture decisions must reference this charter and remain compatible with it. When they conflict, work must pause at the conflicting requirement until the requirement is simplified, explicitly excepted or this charter is amended. Existing decisions are evidence and constraints, not immutable outcomes.

Only the human Ledger project owner may approve charter amendments, exceptions or a change to a foundational requirement. Codex agents, implementation builders and architecture reviewers may identify conflicts, assess evidence and recommend an outcome, but their review result does not itself grant approval.

## Foundational requirements

These requirements define the product. Changing one requires an explicit charter decision rather than an incidental feature decision.

### 1. Experience-led engineering

The primary measure of success is a credible, useful and functional customer experience. Technical sophistication is valuable when it improves that experience, consistency, experimentation, accessibility, performance or maintainability. It is not an objective in itself.

For material proposals, ask:

- What will a customer or stakeholder see, understand or do because of this?
- Does it improve demonstration credibility or enable a meaningful journey?
- Is the capability needed for a demonstration, or only for production banking?
- Could a simpler maintainable solution deliver equivalent experience value?

Choose the simplest maintainable implementation that preserves the necessary experience, financial consistency, accessibility, performance and capacity for experimentation.

### 2. Ephemeral state lifecycle

Each application instance starts with a complete synthetic representation of an established commercial banking customer. During that instance, actions behave realistically, remain visible through supported client navigation and update all related views consistently.

A full browser reload, separate tab or new application instance starts a fresh baseline and discards user-created changes. Durable activity across reloads, devices or visits is not required by default.

[EDS-001: Ephemeral Demo State](EDS-001-ephemeral-demo-state.md) defines the effective-state implementation boundary: immutable synthetic baseline plus a per-application in-memory overlay. Persistence, cross-tab synchronisation, background processing or server-observed mutations require a separate approved decision that explains why an ephemeral approach is insufficient.

### 3. Continuously credible synthetic snapshot

Whenever Ledger Bank is opened, it must look like an active commercial banking relationship at the captured reference date and time. It must not depend on developers periodically moving fixture dates or redeploying solely to refresh records.

The application resolves one shared, immutable temporal context at bootstrap. The default business timezone is `Europe/London`. The context remains stable during navigation, is replaced on full reload and supports fixed injection for tests and controlled demonstrations.

The baseline should provide, where relevant to approved experiences:

- a rolling 12 months of historical financial activity;
- recent activity through today or the latest applicable processing day;
- purpose-appropriate histories across the account estate, including a small number of intentional empty states;
- current obligations, budgets, tasks and administrative activity;
- future scheduled payments and up to 90 days of forward-looking financial data;
- relevant reporting periods, schedules and integration timestamps.

This is dataset capability, not a requirement for every interface to expose the full period or for every workspace to contain seeded records.

### 4. Shared financial authority and minimum sufficient correctness

Financial information must remain coherent when stakeholders move between workspaces. Account balances, booked movements, completed payments, internal transfers, Cashflow, Expenses and Reports must agree wherever the product represents a relationship between them.

At minimum:

- balances reconcile with eligible booked movements;
- completed payments map to appropriate booked transactions;
- internal transfers use linked account movements;
- pending and scheduled items remain distinct from booked activity;
- future payments are never presented as completed transactions;
- expense funding and settlement are not double-counted;
- Cashflow and Reports derive accurately from their eligible underlying records;
- currencies, statuses and valuation boundaries retain meaningful distinctions.

Use one shared financial authority rather than independent workspace truths. This does not require a bank general ledger, exhaustive accounting, real settlement or production forecasting. Model only the financial relationships needed to sustain approved experiences.

### 5. Deterministic, bounded and reproducible generation

The same reference instant, seed, generator version and configuration should produce an equivalent initial snapshot. Record identity and financial relationships must remain stable within an application instance. Stable organisations, accounts, counterparties and important curated scenarios should be preserved where practical.

Generation cost must be bounded independently of deployment age. Ledger Bank does not simulate activity while closed and does not need to reconstruct every event since an historical origin. It needs a coherent snapshot around the current reference date.

Historical continuity inside a generated snapshot is required. Identity and transaction continuity across independent visits are optional unless an approved experience specifically needs them. Do not add checkpoints, event sourcing or multi-year catch-up solely to preserve cross-visit continuity.

### 6. Product-wide freshness without speculative features

Freshness applies to all implemented and future workspaces, but does not justify adding product scope.

| Workspace | Demonstration expectation |
| --- | --- |
| Home | Current summaries, recent activity, outstanding tasks and upcoming events where those elements exist |
| Accounts | Credible current balances and purpose-appropriate activity; most accounts populated and a few intentional empty states |
| Transaction History | Current recent records backed by meaningful history and differentiated account-purpose patterns |
| Payments | Temporally relevant completed, processing, approval and scheduled states without booking future activity early |
| Expenses | Current card spending, budget periods, receipts, review and reconciliation activity where implemented |
| Cashflow | History connected coherently to the current valuation and a clearly distinguished forward projection |
| Reporting | Relative and custom periods resolved against the demonstration date; ephemeral user-created outputs and schedules |
| Admin | An active organisation represented by current logins, invitations, status or permission activity where implemented |
| Integrations | Credible connection, synchronisation and activity timestamps where implemented |

Do not seed reports merely for freshness when an intentionally empty reporting experience is part of the product. Do not invent administrative or integration features solely to populate data.

### 7. Preserve experience and design-system architecture

Underlying architecture should not cause unnecessary interface changes. Continue to use Ledger design-system components, semantic tokens, established interaction patterns, accessible semantics, responsive behaviour and light/dark theme support.

Any material product or interface consequence of architecture work must be identified as a product decision rather than introduced silently.

### 8. Responsive demonstration performance

Initialise the snapshot once per application runtime, share state and derived calculations, index or paginate substantial collections where evidence warrants it, avoid navigation-time regeneration and avoid unnecessary client/server duplication.

Measure decisions that could materially affect the experience. Optimise for a responsive demonstration and bounded generation, not production transaction-processing scale. Performance budgets are review aids, not a reason to build speculative infrastructure.

## Non-negotiable principles

1. **Experience first.** Architecture must serve an observable product, UX or learning outcome.
2. **Ephemeral by default.** In-session changes persist through client navigation and reset on full reload.
3. **Fresh on every opening.** One shared London-based reference context produces a current snapshot without manual fixture maintenance.
4. **Coherent across workspaces.** Related financial and administrative facts have shared authority and cannot contradict one another.
5. **Correct enough for represented claims.** Implement the minimum financial model that makes visible journeys truthful; do not imitate an entire bank.
6. **Deterministic and testable.** Fixed time, seed and version reproduce an equivalent baseline.
7. **Bounded, not continuously simulated.** Deployment age must not create unbounded catch-up work.
8. **No speculative infrastructure.** Persistence, background jobs, live financial services and production accounting require explicit approval and demonstrated UX value.
9. **No architecture-led product drift.** Data freshness or technical work must not silently add or redesign product features.
10. **Simpler equivalent solutions win.** Challenge complexity that does not materially improve the demonstration.

## Architectural decision checklist

Every significant proposal must record concise answers to the following. A proposal is not ready for approval if its main benefit is technical completeness rather than an approved experience outcome.

### Product and experience

- What customer task, stakeholder demonstration or learning objective does this enable?
- What observable experience improves, and how will it be evaluated?
- Does it preserve existing product intent, accessibility and design-system conventions?
- Does it add interface or product scope? If so, has that scope been approved explicitly?

### State and time

- What belongs to the immutable baseline, ephemeral overlay and derived effective state?
- Does state survive client navigation and reset on reload without browser or server persistence?
- Does the proposal use the shared temporal context and fixed-time injection?
- Will it remain current at future reference dates without manual refresh work?
- Is generation bounded, or does elapsed deployment time increase work indefinitely?

### Financial and cross-workspace integrity

- Which records and derived values are authoritative?
- Which workspaces consume or change them?
- What relationships must reconcile atomically?
- Are booked, pending, scheduled, forecast and estimated facts kept distinct?
- What is the minimum financial model required to support the represented claims?

### Proportionality and operations

- Why is this more complex than the simplest plausible alternative?
- Does it introduce persistence, a service, dependency, background process, live data source or production-shaped lifecycle?
- If so, why is a synthetic or ephemeral solution insufficient, what is the operating cost and who approved the exception?
- What can be deferred until a real product experience requires it?

### Verification and ownership

- How will fixed present and future dates, deterministic reproduction and reload reset be tested?
- What cross-workspace acceptance evidence is required?
- What performance measurement is proportionate to the risk?
- Which package owns contracts, generation, operations, effective state and presentation?
- Does the change preserve Server Component/client boundaries and the design system's presentation-only role?

### Decision outcome

Record one outcome:

- **Proceed:** proportionate and charter-compliant.
- **Proceed with explicit exception:** the exception, benefit, cost, owner and review date are documented.
- **Simplify:** a less complex design can deliver equivalent experience value.
- **Defer:** no approved experience currently justifies the capability.
- **Reject:** conflicts with the charter or creates unjustified production-platform scope.

## Cross-workspace demonstration acceptance framework

### Primary longevity scenario

Validate with an injected reference instant at least two years after implementation, without changing source fixtures, running a background simulation or deploying solely to refresh dates.

The application must present recent activity, meaningful history, relevant payment states, upcoming scheduled payments, current expense periods, connected historical/projected Cashflow, relevant reporting periods and recent administrative or integration activity wherever those experiences exist. A stakeholder must be able to complete representative journeys, observe related changes across workspaces during client navigation and restore the initial snapshot by reloading.

### Acceptance dimensions

| Dimension | Required evidence |
| --- | --- |
| Temporal freshness | Fixed present and future reference dates produce current labels, periods, statuses and activity boundaries |
| Session lifecycle | Mutations survive supported client navigation, update dependent views and disappear on reload/new instance |
| Financial consistency | Balances, transactions, payments, transfers, expenses, Cashflow and Reports reconcile for all represented relationships |
| Status integrity | Future/scheduled/pending records do not appear booked; completed records have required financial consequences |
| Workspace coherence | Shared entities and summaries agree across every affected route and projection |
| Determinism | Identical fixed context, seed, version and config reproduce an equivalent baseline |
| Boundedness | A distant future date has bounded generation cost and does not replay elapsed years of closed-app activity |
| Experience quality | Representative journeys remain accessible, responsive, understandable and consistent with Ledger patterns |
| Scope integrity | No feature, seeded content, infrastructure or persistence was added solely to mimic production banking |

### Minimum scenario set

1. Open the default current snapshot and inspect each affected workspace.
2. Open the same configuration at fixed dates around month-end, year-end and a relevant daylight-saving boundary.
3. Open it at a fixed date at least two years in the future.
4. Complete an approved end-to-end financial journey and verify all dependent views.
5. Exercise one invalid or rejected operation and verify that no partial financial state is observable.
6. Navigate between affected routes using supported client navigation.
7. Reload and confirm exact reset semantics; open a separate instance and confirm isolation.
8. Repeat a fixed context/seed/version and compare the equivalent initial dataset.
9. Measure bootstrap and high-risk derived queries against the applicable review thresholds.

Not every feature needs every scenario. The proposal must identify applicable rows and explain omissions. Claims of financial reconciliation or temporal correctness require automated evidence; visual and journey quality still require human review.

## Governance and repository mechanism

This file is the canonical location because it governs product and architecture across workspaces: `docs/architecture/LEDGER-BANK-CHARTER.md`.

Repository enforcement uses the following lightweight mechanism:

1. The root `AGENTS.md` links to this charter and requires it to be read for Ledger Bank product, architecture, synthetic-data and implementation-planning work.
2. Scoped guidance may add constraints but must not silently override this charter.
3. New or materially revised Ledger Bank ADRs, plans and implementation prompts must include a **Charter alignment** section covering experience value, ephemeral compatibility, freshness, financial authority, proportionality and simpler alternatives.
4. Architecture reviews must classify conflicts and exceptions explicitly. Absence of a conflict statement is not approval of an exception.
5. Exceptions must identify the charter clause, approved benefit, rejected simpler alternatives, complexity/operational cost, decision owner and review condition.
6. Pull-request or review templates may mirror the checklist, but the canonical criteria remain here to avoid duplicated authorities.

Codex and other reviewers enforce this mechanism by surfacing conflicts and withholding a compliant recommendation when an unapproved conflict remains. Approval remains a human product and architecture decision.

Recommended reference text:

> This proposal is governed by the [Ledger Bank Product and Architecture Charter](LEDGER-BANK-CHARTER.md). It must preserve the experience-led, ephemeral demonstration model and justify any production-shaped complexity through an approved user experience.

## Review process for existing architecture

Review existing decisions by capability slice rather than rewriting all documents at once.

### Step 1: Inventory

List active ADRs, contracts, roadmaps and implemented foundations. Record their status, owner, consumers and whether the capability is active, isolated, proposed or superseded.

### Step 2: Classify each requirement

Use these categories:

- **Foundational requirement:** necessary to preserve the product identity defined by this charter.
- **Experience requirement:** necessary for a named approved journey or visible claim.
- **Integrity requirement:** necessary for financial, temporal, accessibility or security correctness of a represented experience.
- **Implementation preference:** a current technical choice that may be replaced by a simpler equivalent.
- **Deferred capability:** potentially useful, but no approved experience currently requires it.
- **Disproportionate constraint:** production-shaped complexity without commensurate demonstration value.

### Step 3: Score charter alignment

Assess UX value, demonstration credibility, temporal freshness, ephemeral compatibility, financial consistency, proportionality, performance, maintainability, experimentation and simpler alternatives. Use concrete evidence and identify assumptions.

### Step 4: Decide disposition

For every questioned requirement choose **retain**, **simplify**, **defer**, **supersede** or **seek explicit exception**. Do not remove integrity controls merely because they are complex; first narrow the represented product claim or find a simpler correct model.

### Step 5: Sequence changes

Preserve already useful foundations while preventing premature rollout of disputed later phases. Change contracts and roadmaps before changing implementation. Migrate one coherent experience slice at a time and avoid mixed financial authorities.

### Step 6: Verify and record

Apply the longevity scenario and cross-workspace framework. Update decision status and links, document retained trade-offs and use an independent architecture review for material cross-cutting changes.

## Initial assessment of existing decisions

| Existing direction | Initial charter assessment | Recommended disposition |
| --- | --- | --- |
| EDS-001 immutable baseline plus in-memory overlay | Directly supports the ephemeral product identity and coherent in-session journeys | **Retain as foundational** |
| Shared immutable temporal context with fixed injection | Required for freshness, session stability and future-date testing | **Retain as foundational** |
| One shared financial authority and canonical linked movements | Required where cross-workspace relationships are represented | **Retain, scoped to visible claims** |
| Stable organisation/account identities and curated scenarios | Improves credibility and reproducibility at modest cost | **Retain where practical** |
| Equivalent output for fixed context, seed and version | Supports tests and demonstrations | **Retain** |
| Identical historical transactions across independent visits | Not a product requirement by itself | **Treat as optional implementation behaviour** |
| Accumulating multi-year history from a fixed origin | Conflicts with bounded snapshot generation when used only for continuity | **Simplify or supersede** |
| Periodic checkpoint materialisation as the required production path | One possible optimisation, not a foundational requirement | **Reassess against bounded snapshot alternatives** |
| Exhaustive processing calendars extending far beyond represented journeys | Can be disproportionate; correct dates are required only for supported experience claims | **Scope to approved journeys and test horizons** |
| Full payment-rail, settlement or accounting lifecycle modelling | Unnecessary unless the interface makes those claims | **Defer and implement incrementally by experience** |
| Background jobs, durable schedules or live external financial services | Contrary to the default demonstration model | **Reject by default; require explicit exception** |
| Provisional performance budgets | Useful evidence thresholds, not product requirements or automatic optimisation mandates | **Retain as review aids and revise from measurement** |

Phase 0 contracts and the Phase 1 temporal foundation remain valuable. The isolated Phase 2 canonical pilot is useful evidence about reconciliation and generation, but it does not establish that checkpoint accumulation, distant cold-history generation or the complete proposed lifecycle should become the production architecture. Those choices must pass this charter before further rollout.

## Clarifications and resolved tensions

The founding principles contain several apparent tensions. This charter resolves them as follows:

- **“Rolling 12 months” does not mean accumulated history.** Generate or resolve the bounded window needed by the current snapshot; older continuity is not required unless a journey uses it.
- **“Deterministic” means equivalent inputs produce equivalent output.** It does not require transaction identity to survive a different reference instant or separate visit.
- **“Financially consistent” does not mean production accounting.** Correctly implement the relationships the product exposes; omit unrepresented infrastructure.
- **“Current” does not mean continuously ticking.** Freeze the snapshot at bootstrap. New actions may use explicit action time without regenerating the baseline.
- **“Application-wide freshness” does not require universal seeded content.** Preserve intentional empty states and do not add features to create records.
- **“Up to 90 days” is capability, not a universal default view.** Experiences may show a narrower period.
- **“Latest applicable processing day” is product-dependent.** Model calendar rules only to the depth required by supported status and scheduling claims.
- **“Reset on refresh” defines demonstration state, not all application concerns.** Normal security, privacy, accessibility, testing and maintainability practices remain required.

## Open questions and intentional deferrals

These questions are not charter gaps and should be resolved only when a concrete experience or implementation phase needs them:

- Which default seed and generation configuration best balance stable stakeholder demonstrations with useful scenario variety?
- Which payment-processing and business-calendar claims are actually exposed by each approved journey, and therefore require supported rules and test horizons?
- Which bounded snapshot strategy should replace or constrain long-horizon checkpoint catch-up if the canonical pilot proceeds beyond isolation?
- Which curated historical facts are valuable enough to preserve when they conflict with simpler generated activity?
- Which performance thresholds should become gates after representative browser measurements exist?

The human Ledger project owner resolves any question that changes product scope or a foundational requirement. Implementation teams may decide replaceable technical details within an approved proposal and document the evidence.

## Foundational requirements versus implementation preferences

| Foundational requirement | Current implementation preference, subject to evidence |
| --- | --- |
| One frozen application reference context | Exact TypeScript shape and bootstrap transport |
| Immutable baseline plus ephemeral per-instance changes | React Context and `useReducer` |
| Coherent effective state across relevant views | Overlay normalization and shallow-patch representation |
| Deterministic fixed-context generation | Hash, PRNG and identifier encoding choices |
| Shared financial authority for represented relationships | Canonical event/posting internal model |
| Bounded generation and a rolling historical window | Checkpoints, direct window generation or other derivation strategy |
| Accurate supported business-date behaviour | Calendar algorithm, embedded tables and supported range |
| Responsive demonstration | Specific budgets, indexes, serialisation and workspace slicing |
| Accessible, consistent Ledger experience | Exact client boundary and presentation composition |

Implementation preferences should not be promoted to non-negotiable architecture without measured need or an approved product constraint.

## Amendment rule

This charter may be refined only through an explicit decision by the human Ledger project owner that names the changed principle, explains the product benefit and consequences, reviews EDS-001 and dependent architecture, and records approval. Feature specifications, implementation plans and agent recommendations cannot amend it implicitly.
