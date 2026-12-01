# ADR-008: Pure Tax Breakdown View-Model, Semantic Tarifa N° 1 Tables, and Popover Contextual Help

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-006, US-008, US-009, US-010

## Context
With the Tarifa N° 1 ISLR calculation engine (`US-004`, `ADR-006`) and Art. 59 Itemized vs. Art. 60 Single deduction comparison (`US-005`, `ADR-007`) already operational, `US-006` introduces full calculation transparency: an 8-step arithmetic waterfall (`Bs`, `UT`, and reference `USD`), an 8-bracket Tarifa N° 1 visual table highlighting the active bracket and remaining `UT` margin, Marginal vs. Effective tax rate indicators, and plain-Spanish contextual help for Venezuelan tax terms.

Three architectural choices must be decided cleanly to preserve the ergonomics of the sticky two-column workspace (`ADR-006`), guarantee WCAG AA accessibility across mouse/touch/keyboard, and prepare clean seams for `US-008` (clipboard summary & `@media print` PDF export):
1. **Where to compute step-by-step waterfall rows, bracket progress, and glossary definitions** relative to `src/domain/islr.ts`.
2. **Where to place the breakdown and Tarifa N° 1 bracket table in the page layout**, and whether to use `<cr-table>` or semantic HTML `<table>` elements.
3. **Which interaction primitive to use for contextual tax help** across desktop mouse, mobile touch, and keyboard navigation.

## Options Considered

### 1. Breakdown & Bracket Data Modeling
1. **Pure domain view-model (`src/domain/tax-breakdown.ts`) + pure glossary dictionary (`src/domain/tax-glossary.ts`) derived from `IslrCalculationResult` + `FiscalParameters` (Selected):**
   - *Pros:* Keeps `src/domain/islr.ts` backwards-compatible with zero breaking changes to `US-004`/`US-005` contracts while encapsulating all 8-step formatting metadata, reference `USD` equivalents (`appliedDeductionUsd`, `appliedRebatesUsd`), Tarifa N° 1 formula strings, bracket fill percentages, upper-boundary edge cases, and reconciliation invariants in unit-testable pure functions. Gives `US-008` ("Copy summary" and `@media print`) a single canonical breakdown model instead of duplicating step logic in UI components.
   - *Cons:* Adds two small pure domain files (`tax-breakdown.ts`, `tax-glossary.ts`).
2. **Compute step rows and bracket statuses inline inside React components:**
   - *Pros:* Fewer files initially.
   - *Cons:* Couples arithmetic reconciliation and formatting rules to JSX, requires duplicating logic for `US-008` plain-text clipboard export, and weakens pure unit test coverage.

### 2. Layout Placement & Table Primitive
1. **Full-width `<TaxBreakdownSection />` below `workspaceGrid` displaying both the 8-step table and 8-bracket table simultaneously using semantic HTML `<table>` elements inside accessible horizontal scroll regions (Selected):**
   - *Pros:* Gives the 5-column breakdown (`Paso | Concepto | Bs | UT | USD`) and 5-column Tarifa N° 1 bracket table generous desktop width (`1220px` container) while keeping the sticky right-hand `<TaxResultSummaryCard />` compact above the fold (`ADR-006`) with a quick-jump `<cr-link href="#desglose-calculo">`. Keeps both tables visible simultaneously without hidden tab panels, making `US-008` `@media print` PDF output straightforward. Semantic HTML `<table>` supports row-level highlighting (`data-active="true"`, `aria-current="true"`, left mint border), inline `<cr-badge>`, `<cr-code>`, and `<TaxTermHelp />` triggers in headers — capabilities not exposed by `<cr-table>`'s generic `rows` prop. Accessible scroll regions (`overflow-x: auto; role="region"; tabIndex={0}`) guarantee readability at `360px` with zero page-level horizontal overflow.
   - *Cons:* Adds vertical page length below the input workspace; mitigated by the summary card quick-jump link.
2. **Tabbed full-width section (`<cr-tabs>`) or `<cr-table>` inside the sticky right column:**
   - *Pros:* Slightly shorter page height (tabs) or reuses `<cr-table>` directly.
   - *Cons:* Tabs hide either the waterfall or bracket view at any moment and complicate `@media print` in `US-008`; placing tables inside the narrow `320px–420px` sticky column cramps multi-currency columns and breaks sticky scroll behavior; `<cr-table>` cannot highlight an active row with `aria-current` or render React children inside cells.

### 3. Contextual Help Interaction Primitive & Placement
1. **Reusable `<TaxTermHelp />` built on `<cr-popover>` with a native `<button type="button" slot="trigger">`, placed in the breakdown/brackets section and unobtrusively next to key terms in existing sections (Selected):**
   - *Pros:* Unlike `<cr-tooltip>` (which is hover/focus-only and single-line `white-space: nowrap`), `<cr-popover>` uses the native Top-Layer Popover API (`popover="manual"`) with automatic viewport flip/clamping, opens on mouse click, touch tap, and keyboard `Enter`/`Space`, and closes on outside click or `Escape` (restoring focus to the trigger button). Using a native `<button type="button">` guarantees standard keyboard semantics and avoids interfering with `<cr-icon-button>` selectors. Placing triggers both in `<TaxBreakdownSection />` and alongside `UT vigente` (`FiscalSummaryBar`), `Desgravámenes` (`DeductionsSection`), and `Rebajas / Cargas familiares` (`RebatesAndCreditsSection`) helps taxpayers right where terms first appear without obstructing form inputs.
   - *Cons:* Requires minor non-breaking additions to three existing components and registering `cr-popover` / `cr-link` in `src/types/cr-elements.d.ts`.
2. **Hover-only `<cr-tooltip>` or a standalone glossary accordion only inside `US-006`:**
   - *Pros:* Zero edits to existing components (standalone glossary).
   - *Cons:* `<cr-tooltip>` fails touch ergonomics and truncates multi-sentence legal explanations; a standalone glossary forces users to scroll away from the term they do not understand.

## Decision
1. Create pure domain modules `src/domain/tax-glossary.ts` (Venezuelan ISLR glossary entries for `ut`, `sustraendo`, `desgravamen`, `carga-familiar`, `tasa-efectiva`, `tasa-marginal`) and `src/domain/tax-breakdown.ts` (`buildTaxBreakdownModel` producing the 8 reconciled steps, 8 Tarifa N° 1 bracket rows, rate indicators, and next-bracket margin).
2. Compose a full-width `<TaxBreakdownSection id="desglose-calculo" />` directly below `workspaceGrid` in `src/app/App.tsx`, built from `<TaxRateIndicatorsCard />`, `<TaxStepBreakdownTable />`, and `<Tarifa1BracketsTable />` using semantic HTML `<table>` elements styled with `--cr-*` tokens inside accessible horizontal scroll regions, plus a quick-jump `<cr-link href="#desglose-calculo">` in `<TaxResultSummaryCard />`.
3. Implement `<TaxTermHelp />` backed by `<cr-popover>` + native `<button type="button" slot="trigger">` and place triggers across `<TaxBreakdownSection />`, `<FiscalSummaryBar />`, `<DeductionsSection />`, and `<RebatesAndCreditsSection />`.

## Consequences
- `US-006` reacts automatically to income changes, Single vs. Itemized regime switches (`US-005`), dependent/credit edits (`US-004`), and custom UT or Tarifa N° 1 bracket edits (`US-002`).
- `US-008` can reuse `buildTaxBreakdownModel` directly for structured clipboard summary text and print/PDF rendering, with both the 8-step table and 8-bracket table already rendered in the document flow.
- When `taxableEnrichmentUt === 0`, no Tarifa N° 1 bracket row is marked active (`aria-current` absent, `data-active="false"`); an explicit *"Exento / Sin enriquecimiento neto gravable (0 UT)"* state is presented instead.
- Effective tax rate is strictly guarded against division by zero and always displays `0,00%` when `annualNetEnrichmentUt === 0`.
