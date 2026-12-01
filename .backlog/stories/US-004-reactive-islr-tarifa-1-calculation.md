---
id: US-004
title: Reactive ISLR calculation (Tarifa N° 1) with single deduction, rebates, and withholdings
epic: Reactive Annual Tax Calculation
status: done
priority: high
depends_on: [US-003]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-004: Reactive ISLR calculation (Tarifa N° 1) with single deduction, rebates, and withholdings

## User Story
As a resident individual taxpayer in Venezuela, I want to see in real time how much ISLR I owe (or whether I have a tax credit / am below the mandatory filing threshold) applying Tarifa N° 1, the single deduction, my tax rebates, and prior withholdings, so that I can plan my annual definitive return immediately.

## Scope
- **In scope:**
  - Reactive annual definitive ISLR calculation for Resident Individual Taxpayers under Tarifa N° 1:
    - Annual Net Enrichment (Enriquecimiento Neto Anual) in `Bs` and `UT`.
    - Clear mandatory filing status indicator based on configured thresholds (> 1,000 UT net enrichment or > 1,500 UT gross income by default).
    - Application of the configured Single Deduction / Desgravamen Único (774 UT by default) to compute Taxable Net Enrichment (minimum `0 UT`).
    - Computation of Tax per Tariff (Impuesto Según Tarifa) using the matching Tarifa N° 1 progressive bracket rate and subtrahend.
    - Tax rebates (Rebajas):
      - Personal rebate (10 UT by default, for resident individual taxpayers).
      - Family dependent rebate: integer input for eligible dependents (non-separated spouse, direct ascendants/descendants) multiplied by the configured per-dependent rebate (10 UT each by default).
    - Tax for the Fiscal Year (Impuesto del Ejercicio), floored at `0 UT` after rebates.
    - Input(s) for prior tax withholdings, estimated tax advances, and prior fiscal credits (enterable in `Bs` or `USD` with configurable rate).
    - Prominent final outcome: **Tax Payable (Impuesto a pagar)** or **Tax Credit / Overpayment (Saldo a favor)** displayed in `Bs`, `UT`, and reference `USD`.
- **Out of scope:**
  - Itemized deductions and single-vs-itemized comparison (covered in US-005).
  - Step-by-step waterfall visualization and Tarifa N° 1 bracket breakdown (covered in US-006).
  - Monthly AR-I withholding projections or late-filing penalties/interest.

## Acceptance Criteria
- [x] Given an annual net enrichment less than or equal to 774 UT (with default single deduction), when the reactive calculation runs, then taxable net enrichment is `0 UT` and fiscal year tax is `0 Bs` (never negative).
- [x] Given an annual net enrichment exceeding the single deduction, when Tarifa N° 1 is applied, then `Tax per Tariff = (Taxable Enrichment in UT × Bracket Rate) - Bracket Subtrahend` matches verified test cases across all 8 bracket boundaries.
- [x] Given a positive Tax per Tariff and `N` family dependents (integer ≥ 0), when rebates (`Personal Rebate + N × Dependent Rebate`) are subtracted, then fiscal year tax decreases accordingly and never drops below `0 UT`.
- [x] Given user-entered withholdings/advances/credits, when total credits are less than fiscal year tax, then the remaining **Tax Payable** is shown; when credits exceed fiscal year tax, then the difference is clearly displayed as a **Tax Credit / Balance in Favor**.
- [x] Given an annual net enrichment ≤ 1,000 UT (and gross income ≤ 1,500 UT under default thresholds), when results are displayed, then an informational notice explains that the taxpayer is below the legal threshold for mandatory filing based on the entered figures.
- [x] Given any change to income, dependents, withholdings, or fiscal parameters, when the user edits a value, then all outputs update reactively in real time without requiring a "Calculate" button.

## Edge Cases & Constraints
- Dependent count must only accept non-negative integers (e.g., 0 to 50) and show validation feedback for decimals or negative numbers.
- Tax rebates can reduce fiscal year tax down to `0` but unused rebates never create a refundable balance; by contrast, excess withholdings/advances do create a tax credit / balance in favor.
- Internal arithmetic must avoid visible floating-point artifacts (consistent 2-decimal rounding for `Bs`/`USD` and appropriate precision for `UT`).

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State](../decisions/ADR-004-financial-arithmetic-and-fiscal-parameters-state.md)
- [ADR-005: Client-Side BCV Exchange Rate Lookup, Caching, and Dual-Mode Income State](../decisions/ADR-005-bcv-exchange-rate-client-and-income-model.md)
- [ADR-006: Tarifa N° 1 ISLR Tax Engine, SENIAT Credits Model, and Sticky Two-Column Workspace Layout](../decisions/ADR-006-islr-tax-engine-credits-and-workspace-layout.md)
- [Architecture Overview](../ARCHITECTURE.md)

### Domain Modules & Data Contracts (`src/domain/`)

1. **`src/domain/tax-adjustments.ts`** (create — pure, imports only `./numeric`, `./income`)
   - Manages dual-layer draft/effective validation (per ADR-004) for family dependents, the 3 SENIAT-aligned tax credit lines (*Retenciones*, *Anticipos*, *Créditos fiscales anteriores*), and the optional Art. 77 annual gross income override.
   - Constants:
     - `MIN_DEPENDENTS = 0`
     - `MAX_DEPENDENTS = 50`
   - Data structures (all draft types strictly JSON-serializable plain primitives for `US-007` and `US-008`):
     ```ts
     export type TaxCreditFieldKey = 'withholdings' | 'advances' | 'priorCredits';

     export type CreditRateSource =
       | 'not-applicable' // Direct Bs entry — exact preservation, zero conversion
       | 'reference'      // Uses global reference BCV rate from US-003
       | 'manual'         // Explicit per-field manual rate override
       | 'missing';       // USD entry with no valid manual or global reference rate

     export interface MonetaryAdjustmentDraft {
       currency: CurrencyCode; // 'Bs' | 'USD'
       amountDraft: string;
       rateDraft: string;
       isManualRate: boolean;
       lastValidManualRateBs: number | null;
     }

     export interface GrossIncomeOverrideDraft extends MonetaryAdjustmentDraft {
       enabled: boolean;
     }

     export interface TaxAdjustmentsDraft {
       dependentCountDraft: string;
       lastValidDependentCount: number;
       withholdings: MonetaryAdjustmentDraft;
       advances: MonetaryAdjustmentDraft;
       priorCredits: MonetaryAdjustmentDraft;
       grossIncomeOverride: GrossIncomeOverrideDraft;
     }

     export interface MonetaryAdjustmentErrors {
       amount?: string;
       rate?: string;
     }

     export interface ResolvedMonetaryAdjustment {
       currency: CurrencyCode;
       originalAmount: number;
       effectiveRateBs: number | null;
       rateSource: CreditRateSource;
       amountBs: number;
       amountUt: number;
       errors: MonetaryAdjustmentErrors;
       isValid: boolean;
     }

     export interface ResolvedTaxAdjustments {
       dependentCount: number;
       dependentCountError?: string;
       withholdings: ResolvedMonetaryAdjustment;
       advances: ResolvedMonetaryAdjustment;
       priorCredits: ResolvedMonetaryAdjustment;
       totalCreditsBs: number;
       totalCreditsUt: number;
       grossIncomeOverride: {
         enabled: boolean;
         resolved: ResolvedMonetaryAdjustment | null;
       };
       hasErrors: boolean;
     }
     ```
   - Pure exports & validation rules (Venezuelan Spanish `es-VE` inline errors):
     - `createEmptyMonetaryAdjustmentDraft(currency?: CurrencyCode): MonetaryAdjustmentDraft`: Defaults to `currency: 'Bs'`, empty `amountDraft`/`rateDraft`, `isManualRate: false`, `lastValidManualRateBs: null`.
     - `createInitialTaxAdjustmentsDraft(): TaxAdjustmentsDraft`: Initializes `dependentCountDraft: '0'`, `lastValidDependentCount: 0`, empty `withholdings`/`advances`/`priorCredits` (in `'Bs'`), and `grossIncomeOverride` (`enabled: false`, `currency: 'Bs'`).
     - `validateDependentCountDraft(raw: string, fallback: number): { value: number; error?: string }`:
       - Trimmed empty string `""`: resolves cleanly to `0` with no error (prevents error flashes while clearing to retype).
       - Uses `parseInteger(raw)` from `src/domain/numeric.ts`:
         - If `null`: detects decimal separator (`/[.,]/`) to give a targeted message (`"Ingresa un número entero (sin decimales) entre 0 y 50."`) vs. general invalid message (`"Ingresa un número entero válido entre 0 y 50."`), returning `fallback`.
         - If `< MIN_DEPENDENTS`: returns `fallback` with `"La cantidad de cargas familiares no puede ser negativa."`.
         - If `> MAX_DEPENDENTS`: returns `fallback` with `"La cantidad máxima permitida es 50 cargas familiares."`.
         - Otherwise returns `{ value: parsed }`.
     - `resolveMonetaryAdjustment(draft: MonetaryAdjustmentDraft, context: { utValueBs: number; globalReferenceRateBs: number | null }): ResolvedMonetaryAdjustment`:
       - Empty `amountDraft`: resolves to `originalAmount: 0`, `amountBs: 0`, `amountUt: 0`, `isValid: true`.
       - Non-numeric or negative `amountDraft`: emits `"Ingresa un monto numérico válido."` / `"El monto no puede ser negativo."` and contributes `0`.
       - `currency === 'Bs'`: preserves exact `amountBs = roundBs(validAmount)` (`rateSource: 'not-applicable'`, `effectiveRateBs: null`) and `amountUt = bsToUt(amountBs, utValueBs)`.
       - `currency === 'USD'`:
         - When `isManualRate`: validates `parseLocaleNumber(rateDraft) > 0`; if valid uses `roundRate(parsed)` (`rateSource: 'manual'`); if invalid emits `"La tasa de cambio debe ser mayor a 0."` and safely falls back to `lastValidManualRateBs ?? globalReferenceRateBs ?? null`.
         - When automatic (`!isManualRate`): uses `globalReferenceRateBs` (`rateSource: 'reference'`) or `null` (`rateSource: 'missing'`, error `"Sin tasa BCV de referencia. Ingresa una tasa manual."` whenever `validAmount > 0`).
         - Computes `amountBs = effectiveRateBs ? usdToBs(validAmount, effectiveRateBs) : 0` and `amountUt = bsToUt(amountBs, utValueBs)`.
     - `resolveTaxAdjustments(draft: TaxAdjustmentsDraft, context: { utValueBs: number; globalReferenceRateBs: number | null }): ResolvedTaxAdjustments`:
       - Resolves dependents, all 3 credit fields, sums `totalCreditsBs = roundBs(withholdings.amountBs + advances.amountBs + priorCredits.amountBs)`, computes `totalCreditsUt = bsToUt(totalCreditsBs, utValueBs)`, and resolves `grossIncomeOverride` only when `enabled === true`.
       - Guarantees zero `NaN` or `Infinity` across every output field.

2. **`src/domain/islr.ts`** (create — pure, imports only `./numeric`, `./fiscal-parameters`)
   - Core Venezuelan Resident Individual Tarifa N° 1 tax engine designed for `US-004`, directly reusable by `US-005` (Single vs. Itemized comparison) and `US-006` (step-by-step waterfall & bracket table).
   - Data structures:
     ```ts
     export type DeductionRegime = 'single' | 'itemized';

     export interface AppliedDeductionInput {
       regime: DeductionRegime;
       amountUt: number;
       /** Optional exact Bs amount (used by US-005 itemized deductions); falls back to utToBs(amountUt, utValueBs) */
       amountBs?: number;
     }

     export interface TaxCreditsBreakdown {
       withholdingsBs: number;
       advancesBs: number;
       priorCreditsBs: number;
     }

     export interface IslrCalculationInput {
       fiscalParameters: FiscalParameters;
       annualNetEnrichmentBs: number;
       /** Optional Art. 77 gross income override in Bs; defaults to annualNetEnrichmentBs */
       annualGrossIncomeBs?: number | null;
       /** Optional regime-agnostic deduction; defaults to single deduction (fiscalParameters.singleDeductionUt) */
       deduction?: AppliedDeductionInput;
       dependentCount: number;
       credits: TaxCreditsBreakdown;
       globalReferenceRateBs: number | null;
     }

     export type FilingObligationReason =
       | 'no-income'
       | 'below-threshold'
       | 'mandatory-net'
       | 'mandatory-gross'
       | 'mandatory-both';

     export interface FilingObligationStatus {
       isMandatory: boolean;
       reason: FilingObligationReason;
       exceedsNetThreshold: boolean;
       exceedsGrossThreshold: boolean;
       netThresholdUt: number;
       grossThresholdUt: number;
       annualNetEnrichmentUt: number;
       annualGrossIncomeUt: number;
     }

     export type TaxOutcomeStatus = 'tax-payable' | 'tax-credit' | 'zero';

     export interface IslrCalculationResult {
       fiscalYear: number;
       utValueBs: number;
       globalReferenceRateBs: number | null;

       // Step 1: Income / Enrichment
       annualNetEnrichmentBs: number;
       annualNetEnrichmentUt: number;
       annualNetEnrichmentUsd: number | null;
       annualGrossIncomeBs: number;
       annualGrossIncomeUt: number;
       filingObligation: FilingObligationStatus;

       // Step 2: Deduction (US-004 single; US-005 itemized-ready)
       deductionRegime: DeductionRegime;
       configuredDeductionUt: number;
       configuredDeductionBs: number;
       appliedDeductionUt: number;
       appliedDeductionBs: number;

       // Step 3: Taxable Net Enrichment
       taxableEnrichmentUt: number;
       taxableEnrichmentBs: number;
       taxableEnrichmentUsd: number | null;

       // Step 4: Tarifa N° 1 Progressive Calculation
       matchedBracket: TaxBracket | null;
       marginalRatePercent: number;
       remainingUtToNextBracket: number | null;
       taxPerTariffUt: number;
       taxPerTariffBs: number;
       taxPerTariffUsd: number | null;

       // Step 5: Tax Rebates (Art. 61 — never create refundable credit)
       dependentCount: number;
       personalRebateUt: number;
       personalRebateBs: number;
       dependentRebateUt: number;
       dependentRebateBs: number;
       totalRebatesUt: number;
       totalRebatesBs: number;
       appliedRebatesUt: number;
       appliedRebatesBs: number;
       unusedRebatesUt: number;

       // Step 6: Fiscal Year Tax (Impuesto del Ejercicio, floored at 0)
       fiscalYearTaxUt: number;
       fiscalYearTaxBs: number;
       fiscalYearTaxUsd: number | null;
       effectiveRatePercent: number;

       // Step 7: Withholdings, Advances & Prior Fiscal Credits
       withholdingsBs: number;
       advancesBs: number;
       priorCreditsBs: number;
       totalCreditsBs: number;
       totalCreditsUt: number;
       totalCreditsUsd: number | null;

       // Step 8: Final Outcome (reconciled in Bs, expressed in Bs, UT, and reference USD)
       outcome: TaxOutcomeStatus;
       creditsCoveredTax: boolean;
       signedBalanceBs: number; // > 0 tax payable, < 0 tax credit, 0 settled
       taxPayableBs: number;
       taxPayableUt: number;
       taxPayableUsd: number | null;
       taxCreditBs: number;
       taxCreditUt: number;
       taxCreditUsd: number | null;
     }
     ```
   - Pure exports & exact mathematical specification:
     - `matchTarifa1Bracket(taxableEnrichmentUt: number, brackets: readonly TaxBracket[]): TaxBracket | null`:
       - Returns `null` when `!Number.isFinite(taxableEnrichmentUt) || taxableEnrichmentUt <= 0 || brackets.length === 0`.
       - Returns the first bracket in ascending order satisfying `bracket.upperBoundUt === null || taxableEnrichmentUt <= bracket.upperBoundUt` (exact Art. 50 legal boundary semantics: `(0, 1000]`, `(1000, 1500]`, `(1500, 2000]`, `(2000, 2500]`, `(2500, 3000]`, `(3000, 4000]`, `(4000, 6000]`, `(6000, +∞)`).
     - `evaluateFilingObligation(...)`:
       - `exceedsNetThreshold = annualNetEnrichmentUt > fiscalParameters.filingThresholdNetUt` (strictly `>` per Art. 77).
       - `exceedsGrossThreshold = annualGrossIncomeUt > fiscalParameters.filingThresholdGrossUt`.
       - Classifies `reason` into `'no-income'`, `'below-threshold'`, `'mandatory-net'`, `'mandatory-gross'`, or `'mandatory-both'`.
     - `calculateIslr(input: IslrCalculationInput): IslrCalculationResult`:
       1. Sanitize inputs with finite/non-negative guards (`Math.max(0, ...)`).
       2. `annualNetEnrichmentBs = roundBs(safeNetBs)`; `annualNetEnrichmentUt = bsToUt(annualNetEnrichmentBs, utValueBs)`.
       3. `annualGrossIncomeBs = input.annualGrossIncomeBs != null ? roundBs(Math.max(annualNetEnrichmentBs, safeGrossBs)) : annualNetEnrichmentBs`; `annualGrossIncomeUt = bsToUt(annualGrossIncomeBs, utValueBs)`.
          *(Note: If the user enters a custom gross income smaller than net enrichment, `effectiveGrossBs = roundBs(safeGrossBs)` is still evaluated honestly without crashing; the UI also warns if gross < net.)*
       4. Deduction:
          - Default when `input.deduction` omitted: `{ regime: 'single', amountUt: fiscalParameters.singleDeductionUt }`.
          - `configuredDeductionUt = roundUt(Math.max(0, deduction.amountUt))`.
          - `configuredDeductionBs = deduction.amountBs != null ? roundBs(Math.max(0, deduction.amountBs)) : utToBs(configuredDeductionUt, utValueBs)`.
          - `appliedDeductionUt = roundUt(Math.min(annualNetEnrichmentUt, configuredDeductionUt))`.
          - `appliedDeductionBs = utToBs(appliedDeductionUt, utValueBs)`.
       5. Taxable Net Enrichment:
          - `taxableEnrichmentUt = roundUt(Math.max(0, annualNetEnrichmentUt - configuredDeductionUt))`.
          - `taxableEnrichmentBs = utToBs(taxableEnrichmentUt, utValueBs)`.
       6. Tarifa N° 1:
          - `matchedBracket = matchTarifa1Bracket(taxableEnrichmentUt, fiscalParameters.brackets)`.
          - If `matchedBracket === null`: `taxPerTariffUt = 0`, `marginalRatePercent = 0`, `remainingUtToNextBracket = null`.
          - Else:
            - `taxPerTariffUt = roundUt(Math.max(0, taxableEnrichmentUt * (matchedBracket.ratePercent / 100) - matchedBracket.subtrahendUt))`.
            - `marginalRatePercent = matchedBracket.ratePercent`.
            - `remainingUtToNextBracket = matchedBracket.upperBoundUt !== null ? roundUt(Math.max(0, matchedBracket.upperBoundUt - taxableEnrichmentUt)) : null`.
          - `taxPerTariffBs = utToBs(taxPerTariffUt, utValueBs)`.
       7. Tax Rebates (Art. 61):
          - `safeDependents = Math.min(MAX_DEPENDENTS, Math.max(0, Math.trunc(safeDependentCount)))`.
          - `personalRebateUt = roundUt(fiscalParameters.personalRebateUt)`.
          - `dependentRebateUt = roundUt(safeDependents * fiscalParameters.dependentRebateUt)`.
          - `totalRebatesUt = roundUt(personalRebateUt + dependentRebateUt)`.
          - `appliedRebatesUt = roundUt(Math.min(taxPerTariffUt, totalRebatesUt))`.
          - `unusedRebatesUt = roundUt(Math.max(0, totalRebatesUt - taxPerTariffUt))`.
          - Convert each rebate amount to `Bs` via `utToBs`.
       8. Fiscal Year Tax (`Impuesto del Ejercicio`):
          - `fiscalYearTaxUt = roundUt(Math.max(0, taxPerTariffUt - totalRebatesUt))`.
          - `fiscalYearTaxBs = utToBs(fiscalYearTaxUt, utValueBs)`.
          - `effectiveRatePercent = annualNetEnrichmentUt > 0 ? roundTo((fiscalYearTaxUt / annualNetEnrichmentUt) * 100, 2) : 0`.
       9. Withholdings, Advances & Prior Credits (reconciled in `Bs`):
          - `totalCreditsBs = roundBs(withholdingsBs + advancesBs + priorCreditsBs)`.
          - `totalCreditsUt = bsToUt(totalCreditsBs, utValueBs)`.
       10. Final Outcome:
           - `signedBalanceBs = roundBs(fiscalYearTaxBs - totalCreditsBs)`.
           - If `signedBalanceBs > 0`: `outcome = 'tax-payable'`, `taxPayableBs = signedBalanceBs`, `taxCreditBs = 0`.
           - Else if `signedBalanceBs < 0`: `outcome = 'tax-credit'`, `taxPayableBs = 0`, `taxCreditBs = roundBs(Math.abs(signedBalanceBs))`.
           - Else: `outcome = 'zero'`, `taxPayableBs = 0`, `taxCreditBs = 0`, `creditsCoveredTax = fiscalYearTaxBs > 0 && totalCreditsBs > 0`.
           - Derive `taxPayableUt = bsToUt(taxPayableBs, utValueBs)`, `taxCreditUt = bsToUt(taxCreditBs, utValueBs)`, and all `*Usd` reference fields via `bsToUsd(..., globalReferenceRateBs)`.

### React Hook (`src/hooks/useTaxAdjustments.ts`)
- Manages `TaxAdjustmentsDraft` and returns memoized `ResolvedTaxAdjustments` computed reactively from `(draft, fiscalParameters.utValueBs, globalReferenceRateBs)`:
  ```ts
  export interface UseTaxAdjustmentsResult {
    draft: TaxAdjustmentsDraft;
    resolved: ResolvedTaxAdjustments;
    setDependentCountDraft: (rawValue: string) => void;
    incrementDependents: () => void;
    decrementDependents: () => void;
    updateCreditField: (
      field: TaxCreditFieldKey,
      patch: Partial<Pick<MonetaryAdjustmentDraft, 'currency' | 'amountDraft' | 'rateDraft'>>,
    ) => void;
    revertCreditFieldRate: (field: TaxCreditFieldKey) => void;
    setGrossIncomeOverrideEnabled: (enabled: boolean) => void;
    updateGrossIncomeOverride: (
      patch: Partial<Pick<MonetaryAdjustmentDraft, 'currency' | 'amountDraft' | 'rateDraft'>>,
    ) => void;
    revertGrossIncomeOverrideRate: () => void;
    loadAdjustmentsDraft: (next: TaxAdjustmentsDraft) => void;
    resetAdjustments: () => void;
  }
  ```
- Updates `lastValidDependentCount` and `lastValidManualRateBs` whenever valid inputs are entered; invalid inputs preserve last valid values and surface inline errors without producing `NaN`.
- `loadAdjustmentsDraft` and `resetAdjustments` provide clean hydration/reset hooks for `US-007` and `US-008`.

### UI Components & Workspace Layout
> **Component API verification rule:** Before implementing, verify exact props, JS-only properties (`options` on `<cr-segmented-control>`), slots, `::part()` hooks, and `cr-*` event payloads (`cr-input`, `cr-change`, `cr-click`) for `<cr-switch>`, `<cr-stat>`, `<cr-alert>`, `<cr-badge>`, `<cr-card>`, `<cr-input>`, `<cr-segmented-control>`, `<cr-divider>`, `<cr-button>`, and `<cr-icon-button>` against `node_modules/@carlosreyesdev/ui/custom-elements.json`, and update `src/types/cr-elements.d.ts` accordingly.

- **`src/types/cr-elements.d.ts` (modify):**
  - Add typed JSX declaration and `oncr-change` event typing for `<cr-switch>` (and verify any newly used props on `<cr-stat>` / `<cr-alert>`).
- **`src/components/CurrencyAmountField.tsx` & `src/components/CurrencyAmountField.module.css` (create):**
  - Reusable sharp-bordered (`0px` radius, `1px solid var(--cr-border)`) monetary input widget supporting `Bs` / `USD` via `<cr-segmented-control>`, amount `<cr-input>` with Spanish inline validation error, and conditional `USD` rate row (prefilled with global reference BCV rate, editable manual override with `"Tasa manual"` / `"Tasa de referencia"` / `"Tasa requerida"` `<cr-badge>`, one-click `"Usar tasa BCV"` ghost button when overridden, and live `Bs` + `UT` equivalent readout in `Roboto Mono`).
  - Directly reusable for the 3 credit fields, optional gross income override, and upcoming `US-005` itemized deductions.
- **`src/components/RebatesAndCreditsSection.tsx` & `src/components/RebatesAndCreditsSection.module.css` (create):**
  - Structured inside `<cr-card variant="outlined" padding="lg">` with two crisp subsections separated by `<cr-divider />`:
    1. **Rebajas de impuesto (Art. 61):**
       - Read-only summary row for **Rebaja personal** (resident individual taxpayer: `{personalRebateUt} UT · {formatBs(personalRebateBs)}`).
       - **Cargas familiares** control: `<cr-input inputmode="numeric" label="Cargas familiares elegibles" hint="Cónyuge no separado de bienes, ascendientes o descendientes directos (0 a 50).">` paired with accessible decrement (`"Reducir carga familiar"`) and increment (`"Agregar carga familiar"`) `<cr-icon-button>` steppers, inline validation error for decimals/negatives/`> 50`, and live subtotal (`N × 10 UT = XX UT · Bs. X.XXX,XX`).
       - Discreet note clarifying that rebates reduce fiscal year tax down to `0` and unused rebates do not generate a refundable balance.
    2. **Retenciones, anticipos y créditos fiscales:**
       - 3 `<CurrencyAmountField />` instances:
         - **Retenciones de ISLR del ejercicio** (*"Ej. total retenido en nómina según comprobante AR-C o retenciones de clientes."*),
         - **Anticipos pagados / declaración estimada** (*"Pagos adelantados durante el año fiscal o anticipo por enajenación de inmuebles."*),
         - **Créditos fiscales de ejercicios anteriores** (*"Saldo a favor pendiente de declaraciones definitivas previas."*).
       - Live monospace subtotal row showing **Total créditos aplicables** (`Bs` and `UT`).
    3. **Umbral de ingresos brutos (opcional — Art. 77):**
       - Compact `<cr-switch>` toggle: *"¿Tus ingresos brutos anuales fueron mayores al enriquecimiento neto?"* (off by default).
       - When enabled, renders a `<CurrencyAmountField />` for **Ingresos brutos anuales** with brief Art. 77 hint (*"Aplica principalmente a trabajadores independientes con costos/gastos deducibles antes del enriquecimiento neto."*) and non-blocking warning if entered gross income is lower than net enrichment.
- **`src/components/TaxResultSummaryCard.tsx` & `src/components/TaxResultSummaryCard.module.css` (create):**
  - Prominent sticky live result panel rendered in `<aside aria-label="Resumen del cálculo de ISLR">` using `<cr-card variant="elevated" padding="lg">` (zero `"Calcular"` button — updates reactively on every keystroke).
  - Sections from top to bottom:
    1. **Header & Active Regime Badge:** `<cr-heading level={2} size="md">Resultado estimado ISLR</cr-heading>` + `<cr-badge variant="outline" size="sm">Desgravamen único ({configuredDeductionUt} UT)</cr-badge>`.
    2. **Art. 77 Mandatory Filing Status (`<cr-alert>`):**
       - When `!filingObligation.isMandatory`: `<cr-alert variant="info" heading="Por debajo del umbral obligatorio de declaración">` explaining that with `{annualNetEnrichmentUt} UT` net enrichment (and `{annualGrossIncomeUt} UT` gross income), the taxpayer does not exceed the configured Art. 77 thresholds (`> {netThresholdUt} UT` net or `> {grossThresholdUt} UT` gross); if `taxCreditBs > 0`, adds a brief note that they may still file to document their balance in favor.
       - When `filingObligation.isMandatory`: `<cr-alert variant="warning" heading="Obligado a declarar ISLR">` specifying which threshold(s) were exceeded (`net`, `gross`, or both).
    3. **Hero Final Outcome Block (high-contrast `Roboto Mono` readout):**
       - `outcome === 'tax-payable'`: Prominent label **"Impuesto a pagar"** (`<cr-badge variant="danger" dot>Saldo a pagar</cr-badge>`), primary figure `formatBs(taxPayableBs)`, secondary `UT` (`formatUt(taxPayableUt, { maxDecimals: 2 })`) and reference `USD` (`taxPayableUsd !== null ? formatUsd(taxPayableUsd) : '—'`).
       - `outcome === 'tax-credit'`: Prominent label **"Saldo a favor"** (`<cr-badge variant="mint" dot>Crédito fiscal</cr-badge>`), primary figure `formatBs(taxCreditBs)`, secondary `UT` and reference `USD`, plus concise note explaining excess withholdings/advances carry forward as fiscal credit.
       - `outcome === 'zero'`: Prominent label **"Sin impuesto a pagar"** (`<cr-badge variant="mint" dot>Exento / Saldado</cr-badge>`), primary figure `Bs. 0,00` (`0 UT` / `USD 0,00`), noting whether income was covered by the single deduction, rebates (with unused rebates noted as non-refundable), or withholdings/credits.
    4. **Compact Reactive Summary Lines (tabular `Roboto Mono` alignment, `Bs` + `UT`):**
       - Enriquecimiento neto anual
       - Menos: Desgravamen único (`774 UT` default)
       - Enriquecimiento neto gravable
       - Impuesto según Tarifa N° 1 (with active bracket badge, e.g., `Tramo 2 · 9%`, or `Sin impuesto`)
       - Menos: Rebajas (personal + cargas familiares)
       - **Impuesto del ejercicio**
       - Menos: Retenciones, anticipos y créditos
       *(Clean visual anchor that `US-006` will expand into the full interactive waterfall and 8-bracket table without duplicating logic.)*
- **`src/styles/layout.module.css` & `src/app/App.tsx` (modify):**
  - Add `.workspaceGrid` in `src/styles/layout.module.css`:
    - Mobile/tablet (`< 1024px`): single-column grid (`grid-template-columns: minmax(0, 1fr)`), gap `var(--cr-space-6)`.
    - Desktop (`>= 1024px`): asymmetric 2-column grid (`grid-template-columns: minmax(0, 1.35fr) minmax(320px, 0.85fr)`, `align-items: start`), with `.resultsColumn { position: sticky; top: var(--cr-space-4); }`.
  - Wire `useTaxAdjustments(fiscal.parameters.utValueBs, income.summary.globalReferenceRateBs)` and `useMemo(() => calculateIslr(...), [...])` inside `src/app/App.tsx`, connecting `<IncomeSection />`, `<RebatesAndCreditsSection />`, and `<TaxResultSummaryCard />` reactively with `<FiscalSummaryBar />` and `<FiscalParametersDrawer />`.

## Implementation Subtasks
- [x] T1: Create `src/domain/tax-adjustments.ts` with serializable `TaxAdjustmentsDraft`, strict dependent-count validation (`0..50` integer), reusable `resolveMonetaryAdjustment` (`Bs` exact preservation + `USD` reference/manual rate conversion), and `resolveTaxAdjustments`.
- [x] T2: Create `src/domain/islr.ts` implementing `matchTarifa1Bracket`, `evaluateFilingObligation`, and `calculateIslr` (covering single deduction + US-005 regime-agnostic deduction seam, all 8 Tarifa N° 1 brackets, Art. 61 rebates floored at `0`, Bs-reconciled withholdings/advances/credits, tax payable vs. balance in favor, and US-006 derived metrics).
- [x] T3: Implement `src/hooks/useTaxAdjustments.ts` managing dependent count (input + stepper actions), 3 SENIAT credit fields, optional Art. 77 gross income override, and memoized `ResolvedTaxAdjustments`.
- [x] T4: Verify `@carlosreyesdev/ui` APIs in `node_modules/@carlosreyesdev/ui/custom-elements.json` for `<cr-switch>`, `<cr-stat>`, `<cr-alert>`, `<cr-badge>`, `<cr-input>`, `<cr-segmented-control>`, and `<cr-icon-button>`, and update `src/types/cr-elements.d.ts`.
- [x] T5: Build reusable `src/components/CurrencyAmountField.tsx` (+ CSS Module) supporting `Bs`/`USD` switching, inline validation errors, global reference BCV rate fallback, per-field manual rate override, one-click revert, and live `Bs`/`UT` readout.
- [x] T6: Build `src/components/RebatesAndCreditsSection.tsx` (+ CSS Module) covering personal rebate readout, family dependents input + steppers, the 3 SENIAT credit fields (Retenciones, Anticipos, Créditos anteriores), and the optional Art. 77 gross income override switch.
- [x] T7: Build `src/components/TaxResultSummaryCard.tsx` (+ CSS Module) displaying the Art. 77 filing obligation alert, prominent hero outcome (**Impuesto a pagar** / **Saldo a favor** / **Sin impuesto a pagar**) in `Bs`, `UT`, and reference `USD`, and compact reactive waterfall summary lines.
- [x] T8: Update `src/styles/layout.module.css` with the responsive asymmetric 2-column sticky workspace layout (`>= 1024px` 2-col, `< 1024px` 1-col) and wire `useTaxAdjustments`, `calculateIslr`, `<RebatesAndCreditsSection />`, and `<TaxResultSummaryCard />` in `src/app/App.tsx`.
- [x] T9: Write comprehensive unit tests in `src/domain/tax-adjustments.test.ts` and `src/domain/islr.test.ts` covering all 8 Tarifa N° 1 bracket boundaries, deduction floor, rebate floor (unused rebates never creating a tax credit), withholdings/advances/credits producing payable vs. balance in favor, Art. 77 net & gross filing thresholds, and floating-point / rounding edge cases.
- [x] T10: Write hook, component, and E2E tests in `src/hooks/useTaxAdjustments.test.ts`, `src/components/TaxResultSummaryCard.test.tsx`, `src/components/RebatesAndCreditsSection.test.tsx`, and `e2e/islr-calculation.spec.ts`.

## Verification Plan

### Automated Unit Tests (Vitest)
- `src/domain/islr.test.ts`:
  - **AC1 (Single deduction floor):** Net enrichment of `0 UT`, `500 UT`, and exact `774 UT` (`Bs. 33.282,00` at `UT = 43`) yields `taxableEnrichmentUt = 0`, `matchedBracket = null`, `taxPerTariffUt = 0`, `fiscalYearTaxUt = 0`, `fiscalYearTaxBs = 0`, `outcome = 'zero'`.
  - **AC2 (All 8 Tarifa N° 1 bracket boundaries):** Verified deterministic test cases covering every bracket boundary and interior point (using `singleDeductionUt = 774`, `utValueBs = 43`):
    - Taxable `1.000 UT` (Net `1.774 UT`): Bracket 1 (`6%`, sub `0`) -> `taxPerTariffUt = 60 UT`
    - Taxable `1.000,01 UT`: Bracket 2 (`9%`, sub `30`) -> `60,0009 UT`
    - Taxable `1.500 UT`: Bracket 2 (`9%`, sub `30`) -> `105 UT`
    - Taxable `2.000 UT`: Bracket 3 (`12%`, sub `75`) -> `165 UT`
    - Taxable `2.500 UT`: Bracket 4 (`16%`, sub `155`) -> `245 UT`
    - Taxable `3.000 UT`: Bracket 5 (`20%`, sub `255`) -> `345 UT`
    - Taxable `4.000 UT`: Bracket 6 (`24%`, sub `375`) -> `585 UT`
    - Taxable `6.000 UT`: Bracket 7 (`29%`, sub `575`) -> `1.165 UT`
    - Taxable `6.000,01 UT`: Bracket 8 (`34%`, sub `875`) -> `1.165,0034 UT`
    - Taxable `10.000 UT`: Bracket 8 (`34%`, sub `875`) -> `2.525 UT`
  - **AC3 (Rebates & non-refundable floor):**
    - Positive tax with `0`, `1`, `3` dependents reduces `fiscalYearTaxUt` by `10 + N * 10 UT`.
    - When `totalRebatesUt > taxPerTariffUt` (e.g., `taxPerTariffUt = 13.56 UT`, `2` dependents -> `30 UT` rebates): `fiscalYearTaxUt = 0`, `fiscalYearTaxBs = 0`, `appliedRebatesUt = 13.56`, `unusedRebatesUt = 16.44`, `outcome = 'zero'`, `taxCreditBs = 0` (unused rebates never create a balance in favor).
  - **AC4 (Withholdings, advances & prior credits):**
    - Credits `< fiscalYearTaxBs`: `outcome = 'tax-payable'`, `taxPayableBs = roundBs(fiscalYearTaxBs - totalCreditsBs)`, `taxCreditBs = 0`.
    - Credits `> fiscalYearTaxBs`: `outcome = 'tax-credit'`, `taxCreditBs = roundBs(totalCreditsBs - fiscalYearTaxBs)`, `taxPayableBs = 0`.
    - Credits `=== fiscalYearTaxBs` (when tax `> 0`): `outcome = 'zero'`, `creditsCoveredTax = true`.
    - `fiscalYearTaxBs === 0` with `withholdingsBs = 500`: `outcome = 'tax-credit'`, `taxCreditBs = 500` (withheld money is refundable/creditable even when tax is 0).
  - **AC5 (Art. 77 mandatory filing threshold):**
    - Net `<= 1.000 UT` and gross `<= 1.500 UT` (including exact boundary `1.000 UT` net / `1.500 UT` gross): `isMandatory = false`, `reason = 'below-threshold'`.
    - Net `1.000,01 UT`: `isMandatory = true`, `reason = 'mandatory-net'`.
    - Net `900 UT` with gross override `1.600 UT`: `isMandatory = true`, `reason = 'mandatory-gross'`.
    - Net `2.000 UT` (gross `>= 2.000 UT`): `isMandatory = true`, `reason = 'mandatory-both'`.
  - **Custom parameters & arithmetic safety:** Verifies custom UT value, custom bracket subtrahends/rates, `globalReferenceRateBs = null` (produces `null` USD without `NaN`), and absence of floating-point display drift.
- `src/domain/tax-adjustments.test.ts`:
  - Rejects negative (`"-1"`), decimal (`"1.5"`, `"2,5"`), out-of-range (`"51"`), and non-numeric (`"abc"`) dependent counts with Spanish inline errors while preserving `lastValidDependentCount`.
  - Preserves exact `Bs` amounts for `withholdings`, `advances`, and `priorCredits`; converts `USD` amounts using global reference rate or manual rate override; flags missing/invalid rates without producing `NaN`/`Infinity`.

### Automated Hook & Component Tests (Vitest + Testing Library)
- `src/hooks/useTaxAdjustments.test.ts`:
  - Verifies stepper increment/decrement clamped to `[0, 50]`, credit field `Bs`/`USD` conversion & manual rate revert, gross income override toggle, and reactive `UT` updates when `utValueBs` changes.
- `src/components/RebatesAndCreditsSection.test.tsx`:
  - Verifies personal rebate display, dependent count validation error rendering (decimals/negatives), 3 credit inputs with `Bs`/`USD` toggle, and optional gross income switch revealing the gross income field.
- `src/components/TaxResultSummaryCard.test.tsx`:
  - Verifies rendering of below-threshold informational `<cr-alert>` vs. mandatory filing `<cr-alert>`, hero **Impuesto a pagar** vs. **Saldo a favor** vs. **Sin impuesto a pagar** in `Bs`, `UT`, and reference `USD`, and non-refundable rebate explanation when `unusedRebatesUt > 0`.

### Automated Browser E2E Tests (Playwright against built `dist/`)
- `e2e/islr-calculation.spec.ts` (mocking BCV API via `page.route` for determinism):
  - **AC1 & AC5:** Enters income equivalent to `700 UT` (`Bs. 30.100,00` at default `UT = 43`), verifies `taxableEnrichment = 0 UT`, `fiscalYearTax = Bs. 0,00`, and visible informational notice indicating the taxpayer is below the mandatory filing threshold.
  - **AC2 & AC6 (Live reactivity — no Calculate button):** Enters `2.774 UT` (`Bs. 119.282,00`, giving `2.000 UT` taxable in Bracket 3 at `12%` minus `75 UT` = `165 UT` tax per tariff), verifies immediate real-time update to `155 UT` (`Bs. 6.665,00`) after the `10 UT` personal rebate without clicking any Calculate button.
  - **AC3 & Dependent validation:** Enters `"1.5"` in dependents -> verifies inline Spanish error without breaking the live total; updates dependents to `3` -> verifies fiscal year tax drops by `30 UT` (`Bs. 1.290,00`) immediately; tests high dependents on low taxable income to confirm tax floors at `Bs. 0,00` and does not show a false *Saldo a favor*.
  - **AC4 (Payable vs. Balance in Favor):** Enters `Bs. 2.000,00` in Retenciones (AR-C) -> verifies reduced **Impuesto a pagar**; raises Retenciones + Anticipos above fiscal year tax -> verifies hero switches immediately to **Saldo a favor** in `Bs`, `UT`, and reference `USD` (including testing a `USD` credit entry with custom rate).
  - **Cross-story reactivity (US-002 + US-003 + US-004):** Opens `<FiscalParametersDrawer />`, changes `UT` from `43` to `50`, and verifies `TaxResultSummaryCard` updates `UT`, bracket, and `Bs` payable reactively in real time while preserving all entered income, dependents, and withholdings.
  - **Responsive layout:** Verifies 2-column sticky layout at `1280x800` and clean stacked layout with zero horizontal overflow at `360x800` in both dark and light modes.

### Validation Commands
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

### Manual Checks
- Verify with `pnpm dev` that editing income, dependents, withholdings, or fiscal parameters updates the sticky right-hand summary smoothly on desktop (`1280px`) and stacked layout on mobile (`360px`) in both dark and light themes.
- Spot-check a full calculation by hand against SENIAT DPN-R-25 formulas (e.g., `Bs. 119.282,00` net enrichment, `UT = Bs. 43,00`, `2` dependents, `Bs. 3.000,00` AR-C withholdings) to verify every displayed figure reconciles to the exact centavo.

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes

- **Domain modules created:**
  - `src/domain/tax-adjustments.ts`: Dual-layer draft/effective validation for family dependents (strict integer `0..50`), 3 SENIAT-aligned credit lines (`withholdings`, `advances`, `priorCredits`), and optional Art. 77 gross income override with exact `Bs` preservation and `USD` global reference/manual rate conversion.
  - `src/domain/islr.ts`: Pure Venezuelan Resident Individual Tarifa N° 1 calculation engine (`matchTarifa1Bracket`, `evaluateFilingObligation`, `calculateIslr`) operating in `UT` through `Impuesto del Ejercicio` (floored at `0`), reconciling final payable/credit balance in `Bs`, and exposing regime-agnostic deduction seams for `US-005` and bracket/effective-rate outputs for `US-006`.
- **Hook created:**
  - `src/hooks/useTaxAdjustments.ts`: Manages dependent count (input + clamped steppers), credit fields with manual override/revert, optional Art. 77 gross income override, and memoized `ResolvedTaxAdjustments`.
- **UI components & workspace layout:**
  - Verified `@carlosreyesdev/ui` APIs against `custom-elements.json` and `dist/components/switch/switch.d.ts`, adding typed `<cr-switch>` JSX & `oncr-change` (`{ checked: boolean }`) declarations to `src/types/cr-elements.d.ts`.
  - Created `src/components/CurrencyAmountField.tsx` (+ CSS Module), `src/components/RebatesAndCreditsSection.tsx` (+ CSS Module), and `src/components/TaxResultSummaryCard.tsx` (+ CSS Module).
  - Updated `src/styles/layout.module.css` with the responsive asymmetric 2-column sticky workspace (`>= 1024px` 2-col, `< 1024px` 1-col) and wired reactive ISLR calculation in `src/app/App.tsx`, replacing the obsolete `src/components/WorkspacePlaceholder.tsx`.
- **Minor deviation:**
  - Scoped the `USD` radio selector in `e2e/income-bcv.spec.ts` to the lump-sum currency radiogroup (`Moneda del monto anual`) to avoid strict-mode ambiguity now that the 3 credit inputs also render `Bs`/`USD` segmented controls.
- **Verification commands executed (all passing):**
  - `pnpm typecheck` (`tsc -b --noEmit`)
  - `pnpm lint` (`biome check .` — 65 files, 0 issues)
  - `pnpm test` (`vitest run` — 16 test files, 98 tests passed)
  - `pnpm build` (`tsc -b && vite build`)
  - `pnpm test:e2e` (`playwright test` — 19 E2E tests passed across all suites)

## Verification Log

- **Date:** 2026-12-01
- **Verdict:** PASS (`done`) — Commit audited: `7d01ee5`
- **Automated Checks Executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — PASS
  - `pnpm lint` (`biome check .`) — PASS (65 files, 0 errors/warnings)
  - `pnpm test` (`vitest run`) — PASS (16 test files, 98 tests passed)
  - `pnpm build` (`tsc -b && vite build`) — PASS
  - `pnpm test:e2e` (`playwright test`) — PASS (19 E2E tests passed across `app-shell`, `fiscal-parameters`, `income-bcv`, and `islr-calculation`)
- **Audit Summary:**
  - All 6 acceptance criteria verified against code, unit/component/E2E tests, and hand-checked SENIAT DPN-R-25 figures (`Bs. 119.282,00`, `UT = Bs. 43,00`, `2` dependents, `Bs. 3.000,00` AR-C -> `Bs. 2.805,00` payable).
  - Domain purity verified (`src/domain/islr.ts` and `src/domain/tax-adjustments.ts` have zero DOM/React/service imports), zero hardcoded colors or undefined `--cr-*` tokens in CSS Modules, and zero leftover debug logs.
  - **Findings:** 0 Blockers, 0 Majors, 2 Minors (`src/components/TaxResultSummaryCard.module.css:90` uses literal `0.7rem` instead of `--cr-text-xs`; `src/domain/islr.ts:255` derives `appliedDeductionBs` via `utToBs` which may warrant exact `Bs` capping when `US-005` passes itemized `amountBs`).
