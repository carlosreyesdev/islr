---
id: US-006
title: Step-by-step calculation breakdown, Tarifa N° 1 bracket view, and effective tax rate
epic: Reactive Annual Tax Calculation
status: done
priority: medium
depends_on: [US-004]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-006: Step-by-step calculation breakdown, Tarifa N° 1 bracket view, and effective tax rate

## User Story
As a taxpayer who wants to understand how my final ISLR figure was derived, I want to inspect a transparent step-by-step breakdown, see which Tarifa N° 1 bracket I fall into, and compare my effective tax rate against my marginal rate, so that I can verify the calculation with confidence and understand the real tax impact on my income.

## Scope
- **In scope:**
  - Structured step-by-step breakdown (in `Bs`, `UT`, and reference `USD`) following the annual definitive return flow:
    1. Total Income / Annual Net Enrichment
    2. Less: Applied Deduction (Single or Itemized)
    3. Equals: Taxable Net Enrichment
    4. Tarifa N° 1 calculation (applied bracket rate and UT subtrahend) -> Tax per Tariff
    5. Less: Personal rebate and family dependent rebates
    6. Equals: Tax for the Fiscal Year
    7. Less: Withholdings, advances, and prior credits
    8. Equals: Final Tax Payable or Balance in Favor
  - Visual/tabular display of all 8 Tarifa N° 1 brackets highlighting the user's active bracket and showing how many `UT` remain before reaching the next bracket (when applicable).
  - Key indicators: **Marginal tax rate** (active bracket %) and **Effective tax rate** (`Fiscal Year Tax / Annual Net Enrichment × 100`).
  - Concise contextual help explanations in plain Spanish for Venezuelan tax terms (UT, Sustraendo, Desgravamen Único/Detallado, Carga Familiar, Tasa Efectiva).
- **Out of scope:**
  - Multi-year projections or inflation simulators.
  - Generating official SENIAT XML import files.

## Acceptance Criteria
- [x] Given a simulation with positive income, when the user views the step-by-step breakdown, then each row displays its logical relationship and exact `Bs` and `UT` amounts that reconcile arithmetically from top to bottom with the main result.
- [x] Given a positive taxable net enrichment, when the Tarifa N° 1 table/visual is displayed, then the matching bracket is highlighted, the marginal rate is shown, and if below the top bracket (> 6,000 UT), the remaining `UT` margin to the next bracket is displayed.
- [x] Given an annual net enrichment of `0`, when the effective tax rate is computed, then it displays `0,00%` without producing `NaN` or division-by-zero errors.
- [x] Given contextual help triggers, when activated via mouse, touch, or keyboard, then a concise explanation of the tax term is displayed without obstructing critical form fields.
- [x] Given switching between Single and Itemized deductions (once US-005 is implemented), when the active regime changes, then the breakdown, active bracket highlight, and effective tax rate update reactively.

## Edge Cases & Constraints
- On mobile viewports, the Tarifa N° 1 bracket table must remain readable without breaking horizontal layout (responsive layout or accessible horizontal scroll container).
- When taxable net enrichment is `0 UT`, no taxable bracket should be falsely highlighted as taxed; display a clear "Exempt / No taxable income" state instead.

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State](../decisions/ADR-004-financial-arithmetic-and-fiscal-parameters-state.md)
- [ADR-006: Tarifa N° 1 ISLR Tax Engine, SENIAT Credits Model, and Sticky Two-Column Workspace Layout](../decisions/ADR-006-islr-tax-engine-credits-and-workspace-layout.md)
- [ADR-007: Itemized Deductions Input Model, Housing Mutual Exclusion & Caps, and Regime Comparison Engine](../decisions/ADR-007-itemized-deductions-housing-caps-and-regime-comparison.md)
- [ADR-008: Pure Tax Breakdown View-Model, Semantic Tarifa N° 1 Tables, and Popover Contextual Help](../decisions/ADR-008-tax-breakdown-view-model-bracket-table-and-contextual-help.md)
- [Architecture Overview](../ARCHITECTURE.md)

### 1. Domain Modules & Data Contracts (`src/domain/`)

1. **`src/domain/tax-glossary.ts`** (create — pure, zero external imports)
   - Centralizes plain Venezuelan Spanish (`es-VE`) definitions for key ISLR terms surfaced via `<TaxTermHelp />`:
     ```ts
     export type TaxTermId =
       | 'ut'
       | 'sustraendo'
       | 'desgravamen'
       | 'carga-familiar'
       | 'tasa-efectiva'
       | 'tasa-marginal';

     export interface TaxGlossaryEntry {
       readonly id: TaxTermId;
       readonly term: string;
       readonly shortLabel: string;
       readonly triggerAriaLabel: string;
       readonly summary: string;
       readonly legalReference: string;
     }

     export const TAX_GLOSSARY: Readonly<Record<TaxTermId, TaxGlossaryEntry>>;
     export function getTaxGlossaryEntry(id: TaxTermId): TaxGlossaryEntry;
     ```
   - Required glossary entries (all concise, plain Spanish, non-jargon, with legal anchor):
     - `ut`: *Unidad Tributaria (UT)* — Unit of value published by SENIAT in the Official Gazette used to scale Tarifa N° 1 brackets, deductions, rebates, and Art. 77 filing thresholds.
     - `sustraendo`: *Sustraendo (Tarifa N° 1)* — Fixed UT amount subtracted after multiplying taxable enrichment by the active bracket's rate so higher rates apply only to the portion exceeding lower brackets (Art. 50 LISLR).
     - `desgravamen`: *Desgravamen Único vs. Detallado* — Deduction subtracted from annual net enrichment before computing tax. Single (*Único*, Art. 60, 774 UT default) requires no receipts; Itemized (*Detallado*, Art. 59) deducts documented education, HCM insurance, medical services, and either primary residence mortgage interest or rent (capped).
     - `carga-familiar`: *Carga Familiar* — 10 UT tax rebate per eligible dependent (spouse not separated in property, ascendants, or direct descendants under Art. 61 LISLR), subtracted directly from tariff tax without generating a refundable balance.
     - `tasa-efectiva`: *Tasa Efectiva* — Real percentage of annual net enrichment paid as fiscal year tax (`Impuesto del ejercicio ÷ Enriquecimiento neto anual × 100`), typically lower than the marginal rate due to deductions, progressive subtrahend, and rebates.
     - `tasa-marginal`: *Tasa Marginal* — Tarifa N° 1 bracket percentage applied to the highest slice of taxable net enrichment (Art. 50 LISLR).
   - Ensure none of the `triggerAriaLabel` values contain `"calcular"` (preserving the `US-004` E2E assertion that no "Calculate" button exists). Use `"¿Qué es Unidad Tributaria (UT)?"`, `"¿Qué es el sustraendo?"`, `"¿Qué es el desgravamen único y detallado?"`, `"¿Qué es la carga familiar?"`, `"¿Qué es la tasa efectiva?"`, and `"¿Qué es la tasa marginal?"`.

2. **`src/domain/tax-breakdown.ts`** (create — pure, imports strictly from `./fiscal-parameters`, `./islr`, `./numeric`, `./tax-glossary`)
   - Derives the complete, UI-agnostic breakdown model from `IslrCalculationResult` and `FiscalParameters` (reusable in `US-008` for clipboard summary and print/PDF export):
     ```ts
     export type BreakdownStepId =
       | 'annual-net-enrichment'
       | 'applied-deduction'
       | 'taxable-enrichment'
       | 'tax-per-tariff'
       | 'applied-rebates'
       | 'fiscal-year-tax'
       | 'tax-credits'
       | 'final-balance';

     export type BreakdownOperator = 'base' | 'subtract' | 'equals' | 'tariff';
     export type BreakdownTone = 'default' | 'muted' | 'highlight' | 'payable' | 'credit' | 'zero';

     export interface TaxBreakdownStep {
       stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
       id: BreakdownStepId;
       operator: BreakdownOperator;
       operatorSymbol: '' | '−' | '=' | '×';
       label: string;
       detail: string | null;
       formula: string | null;
       helpTermId: TaxTermId | null;
       amountBs: number;
       amountUt: number;
       amountUsd: number | null;
       isSubtraction: boolean;
       tone: BreakdownTone;
     }

     export type BracketVisualStatus = 'inactive-exempt' | 'passed' | 'active' | 'upcoming';

     export interface Tarifa1BracketRow {
       id: number;
       lowerBoundUt: number;
       upperBoundUt: number | null;
       lowerBoundBs: number;
       upperBoundBs: number | null;
       rangeLabelUt: string;
       rangeLabelBs: string;
       ratePercent: number;
       subtrahendUt: number;
       subtrahendBs: number;
       status: BracketVisualStatus;
       isActive: boolean;
       fillPercent: number; // 0..100
     }

     export interface NextBracketMargin {
       remainingUt: number;
       remainingBs: number;
       remainingUsd: number | null;
       isAtUpperBoundary: boolean;
       nextBracketId: number;
       nextBracketRatePercent: number;
       currentUpperBoundUt: number;
     }

     export interface TaxRateIndicators {
       effectiveRatePercent: number;
       marginalRatePercent: number;
       rateSpreadPercent: number;
       effectiveShareOfMarginalPercent: number; // 0..100
       activeBracketId: number | null;
       isTopBracket: boolean;
       isExemptOrNoTaxableIncome: boolean;
       exemptReason: 'no-income' | 'covered-by-deduction' | null;
       nextBracketMargin: NextBracketMargin | null;
     }

     export interface TaxBreakdownReconciliation {
       taxableEnrichmentDiffUt: number; // roundUt((step1.ut - step2.ut) - step3.ut) -> 0
       fiscalYearTaxDiffUt: number;     // roundUt((step4.ut - step5.ut) - step6.ut) -> 0
       finalBalanceDiffBs: number;      // roundBs((step6.bs - step7.bs) - signedBalanceBs) -> 0
     }

     export interface TaxBreakdownModel {
       steps: readonly TaxBreakdownStep[];
       brackets: readonly Tarifa1BracketRow[];
       rates: TaxRateIndicators;
       reconciliation: TaxBreakdownReconciliation;
     }

     export function buildTaxBreakdownModel(
       result: IslrCalculationResult,
       fiscalParameters: FiscalParameters,
     ): TaxBreakdownModel;
     ```
   - **Step-by-step mapping & reconciliation rules (Steps 1–8):**
     1. **Step 1 (`base`):** *Enriquecimiento neto anual* — `result.annualNetEnrichmentBs` / `annualNetEnrichmentUt` / `annualNetEnrichmentUsd`; `helpTermId: 'ut'`. If `annualGrossIncomeBs !== annualNetEnrichmentBs`, include Art. 77 gross income note in `detail`.
     2. **Step 2 (`subtract`, `−`):** *Desgravamen único* or *Desgravamen detallado* — `result.appliedDeductionBs` / `appliedDeductionUt` / `bsToUsd(appliedDeductionBs, globalReferenceRateBs)`; `helpTermId: 'desgravamen'`. Note in `detail` whether Art. 60 or Art. 59 applies, and when `appliedDeductionUt < configuredDeductionUt` explain that the deduction was capped at annual net enrichment.
     3. **Step 3 (`equals`, `=`):** *Enriquecimiento neto gravable* — `result.taxableEnrichmentBs` / `taxableEnrichmentUt` / `taxableEnrichmentUsd`. When `0 UT`, show exempt note in `detail`.
     4. **Step 4 (`tariff`, `×`):** *Impuesto según Tarifa N° 1* — `result.taxPerTariffBs` / `taxPerTariffUt` / `taxPerTariffUsd`; `helpTermId: 'sustraendo'`. When `matchedBracket !== null`, populate `detail` (`Tramo N · Alícuota X% · Sustraendo Y UT`) and `formula` (`{taxableUt} × {rate}% − {subtrahendUt} = {taxPerTariffUt}`); otherwise `detail: 'Sin tramo gravable aplicado'` and `formula: null`.
     5. **Step 5 (`subtract`, `−`):** *Rebajas de impuesto (Art. 61)* — `result.appliedRebatesBs` / `appliedRebatesUt` / `bsToUsd(appliedRebatesBs, globalReferenceRateBs)`; `helpTermId: 'carga-familiar'`. Show personal + dependent breakdown in `detail`, plus explicit cap notice when `unusedRebatesUt > 0` (`Tope aplicado al impuesto; el excedente no genera saldo a favor`) or zero-tariff notice when `taxPerTariffUt === 0`.
     6. **Step 6 (`equals`, `=`, `tone: 'highlight'`):** *Impuesto del ejercicio* — `result.fiscalYearTaxBs` / `fiscalYearTaxUt` / `fiscalYearTaxUsd`; `helpTermId: 'tasa-efectiva'`. `detail`: effective tax rate summary (`Tasa efectiva: X,XX% sobre el enriquecimiento neto anual`).
     7. **Step 7 (`subtract`, `−`):** *Retenciones, anticipos y créditos fiscales* — `result.totalCreditsBs` / `totalCreditsUt` / `totalCreditsUsd`. `detail` lists each non-zero credit component (`Retenciones`, `Anticipos`, `Créditos previos`) or `'Sin retenciones, anticipos ni créditos registrados'`.
     8. **Step 8 (`equals`, `=`, `tone: 'payable' | 'credit' | 'zero'`):** *Impuesto a pagar* (`taxPayableBs/Ut/Usd`), *Saldo a favor (crédito fiscal)* (`taxCreditBs/Ut/Usd`), or *Sin impuesto a pagar* (`0 / 0 / 0 or null`), reconciling arithmetically with Step 6 − Step 7 and matching `<TaxResultSummaryCard />` verbatim.
   - **Tarifa N° 1 bracket row rules:**
     - Always derived from `fiscalParameters.brackets` (reactive to custom bracket edits in `US-002`).
     - Range labels:
       - `lowerBoundUt === 0 && upperBoundUt !== null`: `Hasta {upper} UT` / `Hasta {upperBs}`
       - `lowerBoundUt > 0 && upperBoundUt !== null`: `Más de {lower} hasta {upper} UT` / `Más de {lowerBs} hasta {upperBs}`
       - `upperBoundUt === null`: `Más de {lower} UT` / `Más de {lowerBs}`
     - When `result.matchedBracket === null` (`taxableEnrichmentUt <= 0`): all 8 rows receive `status: 'inactive-exempt'`, `isActive: false`, `fillPercent: 0`.
     - When `result.matchedBracket !== null`: rows below active bracket have `status: 'passed'`, `fillPercent: 100`; active row has `status: 'active'`, `isActive: true`, and `fillPercent` proportional to position within `(lowerBoundUt, upperBoundUt]` (`100` for open top bracket); higher rows have `status: 'upcoming'`, `fillPercent: 0`.
   - **Next bracket margin & rate guard rules:**
     - `effectiveRatePercent`: finite non-negative number; guaranteed `0` when `annualNetEnrichmentUt <= 0` (displayed with 2 decimals: `0,00%`).
     - `marginalRatePercent`: `0` when `matchedBracket === null`, otherwise `matchedBracket.ratePercent`.
     - `nextBracketMargin`: populated only when `matchedBracket !== null && matchedBracket.upperBoundUt !== null` and a next bracket exists in `fiscalParameters.brackets`. Computes `remainingUt = result.remainingUtToNextBracket ?? 0`, `remainingBs = utToBs(remainingUt, result.utValueBs)`, `remainingUsd`, and `isAtUpperBoundary = remainingUt === 0`.

### 2. Custom Element TypeScript Declarations (`src/types/`)

- **`src/types/cr-elements.d.ts`** (modify)
  - Import `CrLink` from `@carlosreyesdev/ui/link` and `CrPopover` from `@carlosreyesdev/ui/popover`.
  - Add `'cr-link': CrElementProps<CrLink>` and `'cr-popover': CrElementProps<CrPopover, { 'oncr-open'?: (event: CustomEvent<void>) => void; 'oncr-close'?: (event: CustomEvent<void>) => void }>` to `JSX.IntrinsicElements`.

### 3. UI Components & Layout (`src/components/`, `src/app/`)

1. **`src/components/TaxTermHelp.tsx` + `src/components/TaxTermHelp.module.css`** (create)
   - Registers `@carlosreyesdev/ui/popover`, `@carlosreyesdev/ui/badge`, `@carlosreyesdev/ui/text`.
   - Props: `{ termId: TaxTermId; placement?: 'top' | 'bottom' | 'left' | 'right'; align?: 'start' | 'center' | 'end' }`.
   - Renders `<cr-popover placement={placement} align={align} label={entry.term} close-on-outside>` with a compact native `<button type="button" slot="trigger" aria-label={entry.triggerAriaLabel} data-help-term={termId}>?</button>` and rich popover content showing `entry.term`, `entry.summary`, and `entry.legalReference`.
   - Uses `::part(panel)` to constrain panel width (`max-width: min(21rem, calc(100vw - 2rem))`) so explanations remain crisp and do not obstruct form controls; sharp `0px` geometry (`--cr-radius-control`) and `--cr-focus-ring` focus visibility.

2. **`src/components/TaxRateIndicatorsCard.tsx` + `src/components/TaxRateIndicatorsCard.module.css`** (create)
   - Renders a responsive 3-column KPI grid (1 column on mobile, 3 columns on `>= 768px`) using semantic `--cr-*` tokens and `Roboto Mono` (`tabular-nums`):
     1. **Tasa efectiva** (`formatPercent(rates.effectiveRatePercent, 2)` — guaranteed `0,00%` at `0` income) + `<TaxTermHelp termId="tasa-efectiva" />` + formula subtitle.
     2. **Tasa marginal** (`formatPercent(rates.marginalRatePercent)`) + `<TaxTermHelp termId="tasa-marginal" />` + active bracket badge (`Tramo N` or `Sin tramo`).
     3. **Margen al siguiente tramo** — shows remaining `UT` and `Bs` (plus reference `USD` when available) to next bracket and next rate %, exact-boundary guidance when `isAtUpperBoundary`, `"Tramo máximo"` when in bracket 8 (`> 6,000 UT`), or `"Exento"` when `taxableEnrichmentUt === 0`.
   - Includes a compact **Effective vs. Marginal rate proportional comparison bar** beneath the KPI grid highlighting how progressive brackets, deductions, and rebates lower the effective tax burden relative to the marginal rate.

3. **`src/components/TaxStepBreakdownTable.tsx` + `src/components/TaxStepBreakdownTable.module.css`** (create)
   - Registers `@carlosreyesdev/ui/badge`, `@carlosreyesdev/ui/code`, `@carlosreyesdev/ui/heading`, `@carlosreyesdev/ui/text`.
   - Renders an accessible scrollable container (`role="region"`, `aria-label="Desglose paso a paso del cálculo de ISLR"`, `tabIndex={0}`) wrapping a semantic HTML `<table>` with columns:
     - `Paso` (step index `1`–`8` and arithmetic operator `−` / `=` / `×`)
     - `Concepto` (step label, contextual `<TaxTermHelp />` where relevant, supporting detail copy, and `<cr-code variant="accent">` formula chip on Step 4 when a bracket applies)
     - `Bolívares (Bs)` (right-aligned `tabular-nums`; leading `− ` on positive subtraction rows)
     - `Unidades Tributarias (UT)` (right-aligned `tabular-nums`, `maxDecimals: 2`)
     - `Referencia USD` (right-aligned `tabular-nums`, `formatUsd` or `—`)
   - Visually emphasizes Step 6 (*Impuesto del ejercicio*) and Step 8 (Final outcome: payable danger accent / credit mint accent / zero mint accent).

4. **`src/components/Tarifa1BracketsTable.tsx` + `src/components/Tarifa1BracketsTable.module.css`** (create)
   - Registers `@carlosreyesdev/ui/alert`, `@carlosreyesdev/ui/badge`, `@carlosreyesdev/ui/heading`, `@carlosreyesdev/ui/text`.
   - Displays a status callout above the table:
     - When `rates.isExemptOrNoTaxableIncome === true`: `<cr-alert variant="info" heading="Exento / Sin enriquecimiento neto gravable (0 UT)">` explaining whether no income was entered or the applied deduction covers annual net enrichment.
     - When an active bracket `1..7` applies: status strip displaying taxable enrichment (`UT` / `Bs`), active bracket, and exact `remainingUt` / `remainingBs` until the next bracket (or upper-boundary message if `remainingUt === 0`).
     - When top bracket (`> 6,000 UT`) applies: status strip noting the maximum Tarifa N° 1 bracket (`34%`).
   - Wraps the 8-row semantic HTML `<table>` in an accessible horizontal scroll region (`role="region"`, `aria-label="Tabla de tramos de la Tarifa N° 1"`, `tabIndex={0}`, `data-testid="tarifa1-brackets-table"`):
     - Columns: `Tramo` | `Rango gravable (UT / Bs)` | `Tasa` | `Sustraendo` (with `<TaxTermHelp termId="sustraendo" />` in `<th>`) | `Estado` (compact horizontal fill bar + status badge: `Tramo activo`, `Superado`, `Siguiente`, or `Exento`).
     - Active row carries `data-active="true"`, `aria-current="true"`, left mint stripe (`3px solid var(--cr-accent)`), and `--cr-accent-surface` background.
     - When `taxableEnrichmentUt === 0`, **no row** has `data-active="true"` or `aria-current="true"`.

5. **`src/components/TaxBreakdownSection.tsx` + `src/components/TaxBreakdownSection.module.css`** (create)
   - Full-width `<section id="desglose-calculo" aria-labelledby="tax-breakdown-heading" data-testid="tax-breakdown-section">`.
   - Memoizes `buildTaxBreakdownModel(result, fiscalParameters)` and composes `<cr-card variant="outlined" padding="lg">` containing:
     - Header: `<cr-heading id="tax-breakdown-heading" level={2} size="md">Desglose del cálculo y Tarifa N° 1</cr-heading>`, active regime badge (`Desgravamen único` / `Desgravamen detallado`), and fiscal context badge (`Ejercicio {year} · UT {formatBs(utValueBs)}`) with `<TaxTermHelp termId="ut" />`.
     - Body stack: `<TaxRateIndicatorsCard />`, `<cr-divider />`, `<TaxStepBreakdownTable />`, `<cr-divider />`, `<Tarifa1BracketsTable />`.

6. **Targeted Integration in Existing Components:**
   - **`src/app/App.tsx`** (modify): Render `<TaxBreakdownSection result={comparison.activeResult} fiscalParameters={parameters} />` directly below `<div className={styles.workspaceGrid}>` inside `<div className={`${styles.container} ${styles.workspaceStack}`}>`.
   - **`src/components/TaxResultSummaryCard.tsx` + `TaxResultSummaryCard.module.css`** (modify): Register `@carlosreyesdev/ui/link` and render a compact quick-jump link `<cr-link href="#desglose-calculo" variant="accent" underline="hover">Ver desglose paso a paso y Tarifa N° 1</cr-link>` in the card footnote area without altering any existing summary labels or test selectors.
   - **`src/components/FiscalSummaryBar.tsx`** (modify): Render `<TaxTermHelp termId="ut" />` inline beside the `UT vigente:` metric label.
   - **`src/components/DeductionsSection.tsx`** (modify): Render `<TaxTermHelp termId="desgravamen" />` inline beside the `Desgravámenes (Art. 59 y 60)` heading.
   - **`src/components/RebatesAndCreditsSection.tsx`** (modify): Render `<TaxTermHelp termId="carga-familiar" />` inline in the `Rebajas de impuesto` subsection header.

### 4. Key Control Flows & Edge-Case Behavior
- **Zero income (`annualNetEnrichmentBs === 0`):** Effective tax rate displays `0,00%` (never `NaN` or `Infinity`); marginal rate displays `0%`; Step 1–8 all display `Bs. 0,00` / `0 UT`; Tarifa N° 1 displays the `"Exento / Sin enriquecimiento neto gravable (0 UT)"` alert with zero highlighted bracket rows.
- **Income fully covered by deduction (`0 < annualNetEnrichmentUt <= configuredDeductionUt`):** Effective rate displays `0,00%`; Step 2 shows applied deduction capped to net enrichment; Step 3 is `0 UT`; Tarifa N° 1 shows the exempt state with no bracket falsely highlighted.
- **Exact bracket boundary (e.g., `taxableEnrichmentUt === 1,000 UT`):** Bracket 1 (`(0, 1000]`) is highlighted (matching Art. 50 half-open intervals); `remainingUtToNextBracket` is `0 UT`; `isAtUpperBoundary` surfaces clear Spanish guidance that any additional enrichment enters Bracket 2 (`9%`).
- **Top bracket (`taxableEnrichmentUt > 6,000 UT`):** Bracket 8 (`34%`, subtrahend `875 UT`) is highlighted; no "remaining UT" counter is fabricated — UI explicitly displays `"Tramo máximo"` (`Alícuota máxima de la Tarifa N° 1`).
- **Reactive regime switching (`US-005`):** Switching between `Automático`, `Único`, and `Detallado` updates `comparison.activeResult`, immediately recalculating Steps 2–8, active Tarifa N° 1 bracket highlight, remaining UT margin, marginal rate, and effective tax rate.
- **Custom fiscal parameters (`US-002`):** Editing `utValueBs`, `singleDeductionUt`, or any Tarifa N° 1 bracket bound/rate/subtrahend inside `<FiscalParametersDrawer />` immediately updates all Bs equivalents, bracket rows, formulas, and rates in `<TaxBreakdownSection />`.
- **Mobile horizontal safety (`360px` viewport):** Both tables sit inside `max-width: 100%; overflow-x: auto;` keyboard-focusable scroll containers so tabular columns stay readable and `document.documentElement.scrollWidth <= window.innerWidth`.

## Implementation Subtasks

- [x] T1: Register `CrLink` (`cr-link`) and `CrPopover` (`cr-popover`) JSX element types in `src/types/cr-elements.d.ts`.
- [x] T2: Create `src/domain/tax-glossary.ts` with Venezuelan ISLR glossary definitions (`ut`, `sustraendo`, `desgravamen`, `carga-familiar`, `tasa-efectiva`, `tasa-marginal`) and unit tests in `src/domain/tax-glossary.test.ts`.
- [x] T3: Create `src/domain/tax-breakdown.ts` implementing `buildTaxBreakdownModel` (8 reconciled steps in `Bs`/`UT`/`USD`, 8 Tarifa N° 1 bracket rows with fill/status, rate indicators with division-by-zero guards, and next-bracket margin including upper-boundary and top-bracket handling) and thorough unit tests in `src/domain/tax-breakdown.test.ts`.
- [x] T4: Build reusable contextual help component `src/components/TaxTermHelp.tsx` and `src/components/TaxTermHelp.module.css` using `<cr-popover>` and a native `<button type="button" slot="trigger">`, plus unit tests in `src/components/TaxTermHelp.test.tsx` verifying click, keyboard `Enter`/`Space`/`Escape`, accessible names, and glossary content.
- [x] T5: Build `src/components/TaxRateIndicatorsCard.tsx` + `TaxRateIndicatorsCard.module.css` (Effective rate, Marginal rate, Next-bracket margin KPI cards, and Effective vs. Marginal visual comparison bar).
- [x] T6: Build `src/components/TaxStepBreakdownTable.tsx` + `TaxStepBreakdownTable.module.css` (8-step reconciled waterfall table in `Bs`, `UT`, and reference `USD` with Step 4 Tarifa N° 1 formula chip and accessible scroll container).
- [x] T7: Build `src/components/Tarifa1BracketsTable.tsx` + `Tarifa1BracketsTable.module.css` (all 8 Tarifa N° 1 brackets with active row highlight, `aria-current="true"`, fill indicator, exempt `0 UT` alert state with zero highlighted rows, and accessible scroll container).
- [x] T8: Compose `src/components/TaxBreakdownSection.tsx` + `TaxBreakdownSection.module.css`, wire it below `workspaceGrid` in `src/app/App.tsx`, add the `#desglose-calculo` quick-jump link in `src/components/TaxResultSummaryCard.tsx`, and place inline `<TaxTermHelp />` triggers in `FiscalSummaryBar.tsx`, `DeductionsSection.tsx`, and `RebatesAndCreditsSection.tsx`.
- [x] T9: Add component integration tests in `src/components/TaxBreakdownSection.test.tsx` covering all 8 steps, arithmetic reconciliation, active bracket highlight, exempt `0 UT` state, `0,00%` effective rate on zero income, top bracket `> 6,000 UT`, and Single vs. Itemized reactive updates.
- [x] T10: Add Playwright E2E suite `e2e/tax-breakdown.spec.ts` covering AC1–AC5, mobile `360x800` readability without page-level horizontal overflow, mouse/touch/keyboard contextual help popovers (including `Escape` dismissal), and dark/light theme visual parity.

## Verification Plan

### Unit & Component Tests (`pnpm test`)
- **`src/domain/tax-glossary.test.ts`:** Verifies all 6 required term IDs resolve to non-empty Venezuelan Spanish entries with legal references and accessible trigger labels.
- **`src/domain/tax-breakdown.test.ts`:**
  - Verifies exact 8-step ordering and top-to-bottom arithmetic reconciliation (`reconciliation.taxableEnrichmentDiffUt === 0`, `fiscalYearTaxDiffUt === 0`, `finalBalanceDiffBs === 0`) across tax-payable, tax-credit, zero-tax, single, and itemized scenarios.
  - Verifies `0` annual net enrichment yields `effectiveRatePercent === 0`, `marginalRatePercent === 0`, `isExemptOrNoTaxableIncome === true`, `nextBracketMargin === null`, and zero active brackets (`brackets.every((b) => !b.isActive)`).
  - Verifies income covered by deduction (`700 UT <= 774 UT`) sets `exemptReason: 'covered-by-deduction'` and leaves all 8 brackets unhighlighted.
  - Verifies active bracket matching across brackets 1..8, exact upper boundary (`1,000 UT` -> Bracket 1 with `isAtUpperBoundary: true`, `remainingUt: 0`, `nextBracketId: 2`, `nextBracketRatePercent: 9`), mid-bracket (`2,000 UT` -> Bracket 3, `remainingUt: 0`; `1,750 UT` -> Bracket 3, `remainingUt: 250 UT`, `nextBracketId: 4`, `nextBracketRatePercent: 16`), and top bracket (`> 6,000 UT` -> Bracket 8, `isTopBracket: true`, `nextBracketMargin: null`).
  - Verifies custom `FiscalParameters` (custom UT value and edited Tarifa N° 1 bracket bounds/rates) propagate into all step amounts, formulas, and bracket rows.
- **`src/components/TaxTermHelp.test.tsx`:**
  - Verifies opening on click, displaying term title + explanation + legal reference, closing on `Escape`, and closing on outside click without throwing in jsdom.
- **`src/components/TaxBreakdownSection.test.tsx`:**
  - Verifies all 8 step rows render matching `Bs`, `UT`, and `USD` figures and Step 4 displays the exact Tarifa N° 1 formula.
  - Verifies `0,00%` effective rate renders at `0` income with no `NaN` text anywhere.
  - Verifies `data-active="true"` and `aria-current="true"` appear exclusively on the matching bracket row when `taxableEnrichmentUt > 0`, and on **zero** rows when `taxableEnrichmentUt === 0` (with `"Exento"` alert visible).
  - Verifies switching from Single to Itemized `IslrCalculationResult` updates the applied deduction row, active bracket highlight, remaining UT margin, marginal rate, and effective rate.

### End-to-End Browser Tests (`pnpm test:e2e`)
- **`e2e/tax-breakdown.spec.ts`:**
  - **Zero-income & Exempt state (AC3 & Edge Case):** On initial load (`Bs. 0,00`) and with `700 UT` (`Bs. 30.100,00`), confirms effective rate displays `0,00%` (no `NaN`), `"Exento / Sin enriquecimiento neto gravable"` is visible, and zero Tarifa N° 1 rows carry `data-active="true"`.
  - **Full 8-step reconciliation & Bracket highlight (AC1 & AC2):** Enters `2,524 UT` (`Bs. 108.532,00`, yielding `1,750 UT` taxable in Bracket 3 `12%`, `250 UT` remaining to Bracket 4 `16%`), adds 2 dependents and `Bs. 1.000,00` withholdings, and verifies all 8 rows reconcile with `<TaxResultSummaryCard />`, Bracket 3 is highlighted with `250 UT` margin displayed, and marginal vs. effective rates match. Also tests top bracket (`> 6,000 UT`, e.g., `7,000 UT` income) showing Bracket 8 active and `"Tramo máximo"`.
  - **Reactive Single vs. Itemized switch (AC5):** Enters itemized deductions (`1,000 UT` mortgage + `274 UT` medical) on `2,774 UT` income and toggles `Único` vs. `Detallado`, confirming the breakdown deduction row, active bracket highlight (Bracket 3 `12%` -> Bracket 2 `9%`), remaining UT margin, and effective tax rate update immediately.
  - **Contextual help via mouse, keyboard, and touch viewport (AC4):** Activates `<TaxTermHelp />` triggers via mouse click, keyboard (`Tab` / `Enter` -> visible popover -> `Escape` closes and restores focus), and tap on a `360x800` mobile viewport; verifies concise Spanish explanation is visible and does not trigger horizontal overflow.
  - **Mobile horizontal layout safety (Edge Case):** At `360x800` viewport, confirms both breakdown and Tarifa N° 1 bracket tables remain readable inside scroll regions with `document.documentElement.scrollWidth <= window.innerWidth`.

### Validation Commands
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

### Manual Spot-Checks
- Verify quick-jump link from sticky `<TaxResultSummaryCard />` scrolls cleanly to `#desglose-calculo`.
- Verify dark and light themes (`[data-theme="dark"]` and `[data-theme="light"]`) preserve crisp WCAG AA contrast on active bracket rows, effective/marginal rate bars, and `<cr-popover>` help panels.

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
- **Domain modules created:**
  - `src/domain/tax-glossary.ts` (+ `src/domain/tax-glossary.test.ts`): Pure Venezuelan Spanish glossary entries (`ut`, `sustraendo`, `desgravamen`, `carga-familiar`, `tasa-efectiva`, `tasa-marginal`) with legal references and accessible trigger labels.
  - `src/domain/tax-breakdown.ts` (+ `src/domain/tax-breakdown.test.ts`): Pure `buildTaxBreakdownModel` transforming `IslrCalculationResult` + `FiscalParameters` into 8 top-to-bottom reconciled waterfall steps (`Bs`, `UT`, reference `USD`), 8 Tarifa N° 1 bracket rows with fill/status metadata, effective/marginal rate indicators with zero-income guards, and next-bracket margin (including upper-boundary and top-bracket handling).
- **UI & TypeScript integration:**
  - `src/types/cr-elements.d.ts`: Registered JSX element types for `cr-code`, `cr-link`, and `cr-popover`.
  - `src/components/TaxTermHelp.tsx` + `TaxTermHelp.module.css` (+ `TaxTermHelp.test.tsx`): Reusable `<cr-popover>` contextual help trigger using a native `<button type="button" slot="trigger">` supporting click, touch, keyboard `Enter`/`Space`/`Escape`, and outside-click dismissal.
  - `src/components/TaxRateIndicatorsCard.tsx` + `TaxRateIndicatorsCard.module.css`: Responsive 3-column KPI grid (Effective rate, Marginal rate, Next-bracket margin) and proportional Effective vs. Marginal comparison bar.
  - `src/components/TaxStepBreakdownTable.tsx` + `TaxStepBreakdownTable.module.css`: 8-step reconciled waterfall table in `Bs`, `UT`, and reference `USD` with Step 4 Tarifa N° 1 `<cr-code variant="accent">` formula chip inside a keyboard-focusable `<section>` horizontal scroll region.
  - `src/components/Tarifa1BracketsTable.tsx` + `Tarifa1BracketsTable.module.css`: 8-bracket Tarifa N° 1 semantic table with `data-active="true"` / `aria-current="true"` highlighting, inline fill bars, remaining UT status strip, and explicit `0 UT` exempt `<cr-alert>` state with zero highlighted rows.
  - `src/components/TaxBreakdownSection.tsx` + `TaxBreakdownSection.module.css` (+ `TaxBreakdownSection.test.tsx`): Full-width `#desglose-calculo` breakdown section wired below `workspaceGrid` in `src/app/App.tsx`.
  - Targeted non-breaking integrations: `#desglose-calculo` quick-jump `<cr-link>` in `src/components/TaxResultSummaryCard.tsx`, and inline `<TaxTermHelp />` triggers in `FiscalSummaryBar.tsx` (`ut`), `DeductionsSection.tsx` (`desgravamen`), and `RebatesAndCreditsSection.tsx` (`carga-familiar`).
- **Minor deviations from plan:**
  - Also registered `CrCode` (`cr-code`) in `src/types/cr-elements.d.ts` for strict JSX type-checking of the Step 4 formula chip.
  - Used semantic `<section aria-label="..." tabIndex={0}>` instead of `<div role="region" tabIndex={0}>` for both table scroll containers to satisfy Biome `lint/a11y/useSemanticElements`.
- **Verification commands executed (all passing):**
  - `pnpm typecheck` (0 errors)
  - `pnpm lint` (94 files checked, 0 errors, 0 warnings)
  - `pnpm test` (23 test files, 140 tests passed)
  - `pnpm build` (clean production build)
  - `pnpm test:e2e` (26 Playwright tests passed, including 4 new suites in `e2e/tax-breakdown.spec.ts`)

## Verification Log
- **Date:** 2026-12-01
- **Verdict:** PASS (`done`)
- **Automated Checks Executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — PASS (0 errors)
  - `pnpm lint` (`biome check .`) — PASS (94 files checked, 0 errors, 0 warnings)
  - `pnpm test` (`vitest run`) — PASS (23 test files, 140 tests passed)
  - `pnpm build` (`tsc -b && vite build`) — PASS (clean production bundle)
  - `pnpm test:e2e` (`playwright test`) — PASS (26/26 Chromium E2E tests passed, including all 4 suites in `e2e/tax-breakdown.spec.ts`)
- **Evidence & Audit Summary:**
  - Verified domain purity in `src/domain/tax-glossary.ts` and `src/domain/tax-breakdown.ts` (zero DOM/React/browser imports) and full compliance with ADR-008.
  - Verified all `--cr-*` CSS custom properties against `node_modules/@carlosreyesdev/ui/dist/tokens.css` (0 missing tokens) and all `<cr-popover>`, `<cr-code>`, `<cr-link>`, `<cr-badge>`, and `<cr-alert>` attributes/events/parts against `custom-elements.json`.
  - Verified all 5 acceptance criteria and both edge cases (0 UT exempt state with zero highlighted brackets; 360x800 mobile viewport with zero page-level horizontal overflow).
  - Performed live Chromium spot-checks confirming `<cr-link href="#desglose-calculo">` scrolls accurately to `#desglose-calculo` (`scroll-margin-top: 24px`), popover stays clamped inside a `360px` viewport (`x: 41, width: 294`), and dark/light themes apply proper semantic contrast tokens (`--cr-accent-surface`, `--cr-accent-text`).
  - Zero `Blocker` and zero `Major` findings. Two non-blocking `Minor` observations noted for `US-009` (touch hit-target expansion on `.trigger` for coarse pointers and dedicated `hasTouch: true` E2E tap check).
