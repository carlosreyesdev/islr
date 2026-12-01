---
id: US-005
title: Itemized deductions (Desgravamen Detallado) and automatic Single vs. Itemized comparison
epic: Reactive Annual Tax Calculation
status: done
priority: high
depends_on: [US-004]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-005: Itemized deductions (Desgravamen Detallado) and automatic Single vs. Itemized comparison

## User Story
As an individual taxpayer with deductible annual expenses (education, healthcare, insurance, housing), I want to enter my itemized deductions and automatically see a comparison against the single deduction, so that I can instantly identify which regime minimizes my tax and how much I save.

## Scope
- **In scope:**
  - Itemized deduction (Desgravamen Detallado, Art. 59 Venezuelan ISLR Law) inputs enterable in `Bs` or `USD` (reusing date-based configurable BCV conversion):
    - Education in Venezuela (taxpayer and dependents under 25) — uncapped.
    - Hospitalization, surgery, and maternity insurance premiums (HCM) — uncapped.
    - Medical, dental, and hospitalization services (unreimbursed) — uncapped.
    - Primary residence housing (mutually exclusive choice):
      - Mortgage interest for primary residence acquisition (subject to configurable UT cap, 1,000 UT default), **or**
      - Primary residence rent (subject to configurable UT cap, 800 UT default).
  - Automatic enforcement of legal housing caps with clear inline feedback whenever entered expenses exceed the deductible cap (showing entered vs. allowed amount).
  - Reactive side-by-side comparison (or stacked cards on mobile) of **Single Deduction (Desgravamen Único)** vs. **Itemized Deduction (Desgravamen Detallado)** displaying total deduction (`UT` and `Bs`), taxable enrichment, fiscal year tax, and final balance for both.
  - Automatic highlighting of the optimal option and estimated tax savings in `Bs`, `USD`, and `UT`.
  - Regime selector allowing the user to pick "Automatic (Best option)", "Single Deduction", or "Itemized Deduction" to drive the main summary and exports.
- **Out of scope:**
  - Receipt scanning or storing uploaded invoice files.
  - Validation of provider tax IDs (RIF) for schools, clinics, or insurers.

## Acceptance Criteria
- [x] Given a user entering primary residence housing deductions, when they select "Mortgage interest", then they cannot simultaneously claim "Primary residence rent" (and vice versa), making the legal mutual exclusion explicit.
- [x] Given mortgage interest equivalent to `1,300 UT` (with a `1,000 UT` cap), when itemized deductions are computed, then only `1,000 UT` is applied and the UI clearly notifies the user that the `1,000 UT` legal cap was applied.
- [x] Given primary residence rent equivalent to `950 UT` (with an `800 UT` cap), when itemized deductions are computed, then only `800 UT` is applied and the UI clearly displays the cap notice.
- [x] Given recorded income and deductible expenses, when total itemized deductions exceed the single deduction (774 UT default), then the comparison highlights "Itemized Deduction" as recommended and displays exact tax savings in `Bs`, `USD`, and `UT`; when itemized is less than or equal to single, then it recommends "Single Deduction" (or indicates a tie when resulting tax is identical).
- [x] Given the regime selector, when the user switches between "Automatic", "Single Deduction", and "Itemized Deduction", then the primary result and breakdown immediately update to reflect the active regime.

## Edge Cases & Constraints
- When income is low enough that both regimes yield `0 Bs` of tax, the comparison must show `0` savings without misleading recommendations.
- Display a brief reminder that itemized deductions require retaining supporting fiscal invoices/receipts, whereas the single deduction requires no supporting documentation.
- All `USD` expense entries must respect the same configurable BCV exchange rate handling as income entries.

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State](../decisions/ADR-004-financial-arithmetic-and-fiscal-parameters-state.md)
- [ADR-005: Client-Side BCV Exchange Rate Lookup, Caching, and Dual-Mode Income State](../decisions/ADR-005-bcv-exchange-rate-client-and-income-model.md)
- [ADR-006: Tarifa N° 1 ISLR Tax Engine, SENIAT Credits Model, and Sticky Two-Column Workspace Layout](../decisions/ADR-006-islr-tax-engine-credits-and-workspace-layout.md)
- [ADR-007: Itemized Deductions Input Model, Housing Mutual Exclusion & Caps, and Regime Comparison Engine](../decisions/ADR-007-itemized-deductions-housing-caps-and-regime-comparison.md)
- [Architecture Overview](../ARCHITECTURE.md)

### 1. Domain Modules & Data Contracts (`src/domain/`)

1. **`src/domain/islr.ts`** (modify — minor exact-`Bs` preservation refinement)
   - Refine `appliedDeductionBs` computation in `calculateIslr`:
     ```ts
     const appliedDeductionUt = roundUt(Math.min(annualNetEnrichmentUt, configuredDeductionUt));
     const appliedDeductionBs =
       annualNetEnrichmentUt <= configuredDeductionUt
         ? annualNetEnrichmentBs
         : Math.min(annualNetEnrichmentBs, configuredDeductionBs);
     ```
   - Rationale: Preserves exact `Bs` entered for itemized deductions without `Bs -> UT -> Bs` centavo round-trip drift even when `utValueBs` is customized to large values, while keeping all existing `US-004` Single Deduction outputs identical.

2. **`src/domain/itemized-deductions.ts`** (create — pure, imports strictly from `./bcv-rates`, `./fiscal-parameters`, `./income`, `./islr`, `./numeric`)
   - Manages Art. 59 Itemized Deductions (*Desgravamen Detallado*), date-based `Bs`/`USD` BCV conversion, configurable legal housing caps, and Single vs. Itemized regime comparison.
   - Data structures (all draft types strictly plain JSON-serializable primitives for `US-007` and `US-008`):
     ```ts
     export type DeductionRegimeSelection = 'auto' | 'single' | 'itemized';
     export type HousingDeductionType = 'none' | 'mortgage' | 'rent';
     export type UncappedDeductionCategoryKey = 'education' | 'hcmInsurance' | 'medicalServices';
     export type HousingDeductionCategoryKey = 'mortgage' | 'rent';
     export type ItemizedDeductionFieldKey =
       | UncappedDeductionCategoryKey
       | HousingDeductionCategoryKey;

     export interface DatedMonetaryDraft {
       currency: CurrencyCode; // 'Bs' | 'USD'
       date: IsoDateString;
       amountDraft: string;
       rateDraft: string;
       isManualRate: boolean;
       lastValidManualRateBs: number | null;
     }

     export interface ItemizedDeductionsDraft {
       regimeSelection: DeductionRegimeSelection;
       education: DatedMonetaryDraft;
       hcmInsurance: DatedMonetaryDraft;
       medicalServices: DatedMonetaryDraft;
       housingType: HousingDeductionType;
       mortgage: DatedMonetaryDraft;
       rent: DatedMonetaryDraft;
     }

     export interface DatedMonetaryErrors {
       date?: string;
       amount?: string;
       rate?: string;
     }

     export interface ResolvedDeductionField {
       currency: CurrencyCode;
       date: IsoDateString;
       originalAmount: number;
       effectiveRateBs: number | null;
       rateEffectiveDate: IsoDateString | null;
       suggestedBcvRateBs: number | null;
       suggestedBcvEffectiveDate: IsoDateString | null;
       rateSource: AppliedRateSource;
       amountBs: number;
       amountUt: number;
       errors: DatedMonetaryErrors;
       isValid: boolean;
     }

     export interface ResolvedHousingDeduction {
       type: HousingDeductionType;
       activeField: ResolvedDeductionField | null;
       capUt: number;
       capBs: number;
       enteredBs: number;
       enteredUt: number;
       allowedBs: number;
       allowedUt: number;
       excessBs: number;
       excessUt: number;
       isCapped: boolean;
     }

     export interface ResolvedItemizedDeductions {
       education: ResolvedDeductionField;
       hcmInsurance: ResolvedDeductionField;
       medicalServices: ResolvedDeductionField;
       housing: ResolvedHousingDeduction;
       totalEnteredBs: number;
       totalEnteredUt: number;
       totalAllowedBs: number;
       totalAllowedUt: number;
       totalEnteredUsd: number | null;
       totalAllowedUsd: number | null;
       hasAnyEnteredAmount: boolean;
       hasErrors: boolean;
     }

     export interface ItemizedDeductionsContext {
       bcvSeries: BcvRateSeries | null;
       fiscalParameters: FiscalParameters;
       globalReferenceRateBs: number | null;
       globalReferenceRateDate: IsoDateString | null;
     }

     export type ComparisonRecommendation =
       | 'itemized'
       | 'single'
       | 'tie-zero-tax'
       | 'tie-equal-tax';

     export interface DeductionComparisonInput {
       fiscalParameters: FiscalParameters;
       annualNetEnrichmentBs: number;
       annualGrossIncomeBs?: number | null;
       itemizedDeductions: ResolvedItemizedDeductions;
       regimeSelection: DeductionRegimeSelection;
       dependentCount: number;
       credits: TaxCreditsBreakdown;
       globalReferenceRateBs: number | null;
     }

     export interface DeductionComparisonResult {
       regimeSelection: DeductionRegimeSelection;
       activeRegime: DeductionRegime;
       optimalRegime: DeductionRegime;
       recommendation: ComparisonRecommendation;
       isTie: boolean;
       isSuboptimalManualSelection: boolean;
       singleResult: IslrCalculationResult;
       itemizedResult: IslrCalculationResult;
       activeResult: IslrCalculationResult;
       savingsBs: number;
       savingsUt: number;
       savingsUsd: number | null;
       manualSelectionPenaltyBs: number;
       manualSelectionPenaltyUt: number;
       manualSelectionPenaltyUsd: number | null;
       deductionDeltaUt: number;
       deductionDeltaBs: number;
     }
     ```
   - Exported pure functions:
     - `createEmptyDatedMonetaryDraft(today?: IsoDateString, currency?: CurrencyCode): DatedMonetaryDraft` (defaults to `currency: 'Bs'`, `date: today ?? getCaracasTodayIsoDate()`).
     - `createInitialItemizedDeductionsDraft(today?: IsoDateString): ItemizedDeductionsDraft` (`regimeSelection: 'auto'`, `housingType: 'none'`, all 5 drafts initialized cleanly).
     - `resolveDeductionField(draft: DatedMonetaryDraft, context: ItemizedDeductionsContext): ResolvedDeductionField`:
       - Empty `amountDraft` resolves to `0 Bs / 0 UT` with `isValid: true`.
       - Non-numeric or negative `amountDraft` sets `errors.amount` (Spanish inline copy matching `income.ts`) and resolves safely to `0`.
       - When `currency === 'Bs'`: skips date validation, preserves exact `roundBs`, `rateSource: 'not-applicable'`.
       - When `currency === 'USD'`: validates `date` via `isValidIsoDate`; resolves rate in identical priority order to `resolveIncomeEntry` (`isManualRate` -> `lookupBcvRateForDate` (`exact` -> `'bcv-official'`, `prior-business-day` -> `'bcv-prior-business-day'`, `latest-fallback` -> `'bcv-latest-fallback'`) -> `globalReferenceRateBs` -> `'reference-fallback'` -> `'missing'`). When `rateSource === 'missing'`, sets `errors.rate` only if `validAmount > 0` so empty USD fields do not show spurious offline errors.
     - `resolveItemizedDeductions(draft: ItemizedDeductionsDraft, context: ItemizedDeductionsContext): ResolvedItemizedDeductions`:
       - Resolves `education`, `hcmInsurance`, `medicalServices`.
       - Evaluates ONLY the active `draft.housingType`:
         - `'none'`: `activeField: null`, `capUt: 0`, `capBs: 0`, `enteredBs: 0`, `allowedBs: 0`, `isCapped: false`.
         - `'mortgage'`: resolves `draft.mortgage`, applies `capUt = roundUt(Math.max(0, fiscalParameters.mortgageInterestCapUt))` (`1,000 UT` default) and `capBs = utToBs(capUt, utValueBs)`.
         - `'rent'`: resolves `draft.rent`, applies `capUt = roundUt(Math.max(0, fiscalParameters.rentCapUt))` (`800 UT` default) and `capBs = utToBs(capUt, utValueBs)`.
         - Cap enforcement rule: `isCapped = enteredUt > capUt || enteredBs > capBs`. When capped, `allowedUt = capUt`, `allowedBs = capBs`, `excessUt = roundUt(Math.max(0, enteredUt - allowedUt))`, `excessBs = roundBs(Math.max(0, enteredBs - allowedBs))`. When not capped, `allowedBs = enteredBs`, `allowedUt = enteredUt`, `excessBs = 0`, `excessUt = 0`.
       - Consolidates `totalEnteredBs` / `totalAllowedBs` by summing exact `Bs` values (active housing only — inactive housing strictly contributes `0`), deriving `totalEnteredUt = bsToUt(totalEnteredBs, utValueBs)`, `totalAllowedUt = bsToUt(totalAllowedBs, utValueBs)`, and optional reference `USD` totals via `bsToUsd`.
       - `hasErrors` checks only `education`, `hcmInsurance`, `medicalServices`, and `housing.activeField` (errors on an inactive housing draft are ignored).
     - `compareDeductionRegimes(input: DeductionComparisonInput): DeductionComparisonResult`:
       - Calls `calculateIslr` twice:
         1. `singleResult` with `{ regime: 'single', amountUt: fiscalParameters.singleDeductionUt }`.
         2. `itemizedResult` with `{ regime: 'itemized', amountUt: itemizedDeductions.totalAllowedUt, amountBs: itemizedDeductions.totalAllowedBs }`.
       - Compares `singleResult.fiscalYearTaxBs` vs. `itemizedResult.fiscalYearTaxBs`:
         - Both `=== 0` -> `recommendation: 'tie-zero-tax'`, `optimalRegime: 'single'`, `isTie: true`, `savingsBs: 0`, `savingsUt: 0`, `savingsUsd: globalReferenceRateBs !== null ? 0 : null`.
         - `itemizedTaxBs < singleTaxBs` -> `recommendation: 'itemized'`, `optimalRegime: 'itemized'`, `isTie: false`, `savingsBs = roundBs(singleTaxBs - itemizedTaxBs)`, `savingsUt = roundUt(Math.max(0, singleResult.fiscalYearTaxUt - itemizedResult.fiscalYearTaxUt))`, `savingsUsd = bsToUsd(savingsBs, globalReferenceRateBs)`.
         - `singleTaxBs < itemizedTaxBs` -> `recommendation: 'single'`, `optimalRegime: 'single'`, `isTie: false`, `savingsBs = roundBs(itemizedTaxBs - singleTaxBs)`, `savingsUt = roundUt(Math.max(0, itemizedResult.fiscalYearTaxUt - singleResult.fiscalYearTaxUt))`, `savingsUsd = bsToUsd(savingsBs, globalReferenceRateBs)`.
         - Equal and `> 0` -> `recommendation: 'tie-equal-tax'`, `optimalRegime: 'single'`, `isTie: true`, `savingsBs: 0`, `savingsUt: 0`, `savingsUsd: globalReferenceRateBs !== null ? 0 : null`.
       - Resolves `activeRegime = regimeSelection === 'auto' ? optimalRegime : regimeSelection` and `activeResult = activeRegime === 'itemized' ? itemizedResult : singleResult`.
       - Flags `isSuboptimalManualSelection = !isTie && regimeSelection !== 'auto' && activeRegime !== optimalRegime` and populates `manualSelectionPenalty*`.
       - Computes `deductionDeltaUt = roundUt(itemizedDeductions.totalAllowedUt - fiscalParameters.singleDeductionUt)` and `deductionDeltaBs = roundBs(itemizedDeductions.totalAllowedBs - utToBs(fiscalParameters.singleDeductionUt, utValueBs))`.

### 2. Hook & State Management (`src/hooks/`)

1. **`src/hooks/useDeductions.ts`** (create)
   - Signature:
     ```ts
     export type DatedMonetaryPatch = Partial<
       Pick<DatedMonetaryDraft, 'currency' | 'date' | 'amountDraft' | 'rateDraft'>
     >;

     export interface UseDeductionsResult {
       draft: ItemizedDeductionsDraft;
       resolved: ResolvedItemizedDeductions;
       setRegimeSelection: (selection: DeductionRegimeSelection) => void;
       setHousingType: (housingType: HousingDeductionType) => void;
       updateField: (field: ItemizedDeductionFieldKey, patch: DatedMonetaryPatch) => void;
       revertFieldRateToBcv: (field: ItemizedDeductionFieldKey) => void;
       loadDeductionsDraft: (next: ItemizedDeductionsDraft) => void;
       resetDeductions: () => void;
     }

     export function useDeductions(
       bcvSeries: BcvRateSeries | null,
       fiscalParameters: FiscalParameters,
       globalReferenceRateBs: number | null,
       globalReferenceRateDate: IsoDateString | null,
       initialDraft?: ItemizedDeductionsDraft,
     ): UseDeductionsResult
     ```
   - Editing `rateDraft` sets `isManualRate: true` and updates `lastValidManualRateBs` when positive.
   - `revertFieldRateToBcv(field)` clears `rateDraft: ''` and resets `isManualRate: false`.
   - `setHousingType` switches `'none' | 'mortgage' | 'rent'` without mutating the inactive housing draft.
   - `loadDeductionsDraft` and `resetDeductions` expose clean seams for `US-007` and `US-008`.

### 3. TypeScript Declarations (`src/types/`)

1. **`src/types/cr-elements.d.ts`** (modify)
   - Add JSX intrinsic element definitions verified against `node_modules/@carlosreyesdev/ui/custom-elements.json`:
     - `'cr-progress': CrElementProps<CrProgress>`
     - `'cr-radio': CrElementProps<CrRadio, { 'oncr-radio-select'?: (event: CustomEvent<{ value: string }>) => void }>`
     - `'cr-radio-group': CrElementProps<CrRadioGroup, { 'oncr-change'?: (event: CustomEvent<{ value: string }>) => void }>`

### 4. UI Components & Composition (`src/components/`, `src/app/`)

All styling strictly uses `--cr-*` semantic design tokens, sharp `0px` geometry (`--cr-radius-control`), hairline `1px` borders (`--cr-border`), `Roboto Mono` (`font-variant-numeric: tabular-nums`) for numeric values, and per-component `@carlosreyesdev/ui/<component>` imports. All UI copy is in Venezuelan Spanish (`es-VE`).

1. **`src/components/DeductionExpenseField.tsx` + `src/components/DeductionExpenseField.module.css`** (create)
   - Reusable Art. 59 dated monetary field card (`data-deduction-field={name}`).
   - Reuses `CURRENCY_SEGMENT_OPTIONS`, `RateSourceBadge`, `getRateSourceNote`, and `readCrEventValue` from `./IncomeEntryRow`.
   - Renders:
     - Header with label, optional legal-limit badge (`Sin tope` or `Tope {formatUt(capUt)}`), and right-aligned tabular readout (`Bs. X · Y UT`; when capped, highlights applied deductible amount).
     - `Bs | USD` `<cr-segmented-control>` + `<cr-input name={`${name}-amount`} inputMode="decimal" />`.
     - When `draft.currency === 'USD'`: native `<input type="date" name={`${name}-date`} min="1995-01-01" max="2100-12-31" />` (`Fecha de tasa BCV`) + `<cr-input name={`${name}-rate`} size="sm" />` + `<RateSourceBadge />` + `"Revertir a BCV"` `<cr-button variant="ghost" size="sm">` (when `isManualRate && suggestedBcvRateBs !== null`) + helper note.
     - Optional `capInfo` feedback (for active `mortgage` or `rent` field):
       - When `capInfo.capUt > 0 && resolved.amountBs > 0`: renders `<cr-progress value={Math.min(capInfo.allowedUt, capInfo.capUt)} max={capInfo.capUt} label="Uso del tope legal" showValue />`.
       - When `capInfo.isCapped`: renders prominent `<cr-alert variant="warning" heading={`Tope legal aplicado (${formatUt(capInfo.capUt)})`}>` explicitly showing **Ingresado** (`enteredUt` / `enteredBs`), **Deducible aplicado** (`allowedUt` / `allowedBs`), and **Excedente no deducible** (`excessUt` / `excessBs`).

2. **`src/components/DeductionComparisonPanel.tsx` + `src/components/DeductionComparisonPanel.module.css`** (create)
   - Renders the reactive Single vs. Itemized comparison block (`data-testid="deduction-comparison"`):
     - **Recommendation & Savings Banner** (`aria-live="polite"`):
       - `recommendation === 'itemized'`: Mint-accented summary highlighting **Desgravamen detallado** as recommended with exact tax savings in **`Bs`**, **`UT`**, and **`USD`** (or `—` when no reference rate).
       - `recommendation === 'single'`: Mint-accented summary highlighting **Desgravamen único** as recommended with exact tax savings vs. itemized in **`Bs`**, **`UT`**, and **`USD`** (plus a clear note when `hasAnyItemizedExpense === false` indicating how many `UT`/`Bs` of expenses are needed to exceed the single deduction).
       - `recommendation === 'tie-zero-tax'`: Neutral info banner stating **Empate sin impuesto (Bs. 0,00 en ambos regímenes)** with explicit `Bs. 0,00` / `0 UT` / `USD 0,00` savings (or `—` if no rate) and clarifying that no savings exist and Single Deduction requires no invoices.
       - `recommendation === 'tie-equal-tax'`: Neutral info banner stating **Empate técnico (mismo impuesto en ambos regímenes)** with explicit `Bs. 0,00` savings and noting Single Deduction requires no invoices.
       - When `comparison.isSuboptimalManualSelection`: `<cr-alert variant="warning">` showing extra tax cost (`manualSelectionPenaltyBs` / `UT` / `USD`) and a 1-click `<cr-button variant="outline" size="sm">` *"Usar automático"* (`onSelectRegime('auto')`).
     - **Side-by-Side Comparison Cards** (2-column CSS Grid on `>= 640px`, stacked 1-column on `< 640px`):
       - **Desgravamen único** (`data-regime-card="single"`) vs. **Desgravamen detallado** (`data-regime-card="itemized"`).
       - Badges: `<cr-badge variant="mint" size="sm" dot>Recomendado</cr-badge>` on optimal card (omitted on ties), and `<cr-badge variant="violet" size="sm">Activo</cr-badge>` on `activeRegime` card.
       - Four aligned tabular rows per card:
         1. *Desgravamen total* (`configuredDeductionUt` + `configuredDeductionBs`)
         2. *Enriquecimiento neto gravable* (`taxableEnrichmentUt` + `taxableEnrichmentBs`)
         3. *Impuesto del ejercicio* (`fiscalYearTaxBs` + `fiscalYearTaxUt`)
         4. *Saldo final* (*Impuesto a pagar* / *Saldo a favor* / *Sin impuesto a pagar* in `Bs` + `UT`)

3. **`src/components/DeductionsSection.tsx` + `src/components/DeductionsSection.module.css`** (create)
   - Main section (`<section aria-labelledby="deductions-section-heading">`) inside `<cr-card variant="outlined" padding="lg">`.
   - Header:
     - `<cr-heading id="deductions-section-heading" level={2} size="md">Desgravámenes (Art. 59 y 60)</cr-heading>`
     - Concise helper description.
     - **Regime Selector**: `<cr-segmented-control label="Régimen de desgravamen" options={[{ value: 'auto', label: 'Automático' }, { value: 'single', label: 'Único' }, { value: 'itemized', label: 'Detallado' }]} value={draft.regimeSelection} oncr-change={...} />`.
   - Body:
     - **Documentation Reminder**: `<cr-alert variant="info" heading="Respaldo documental">` explaining that itemized deductions require retaining valid Venezuelan fiscal invoices/receipts, whereas the single deduction (`formatUt(fiscalParameters.singleDeductionUt)`) requires no supporting documentation.
     - **Itemized Deductions Subsection (Art. 59)**:
       - Summary strip showing `Total detallado aplicable` (`totalAllowedBs` · `totalAllowedUt`) and threshold delta (`Supera el único por +X UT` or `Faltan X UT para superar el único`).
       - Three uncapped `<DeductionExpenseField />` inputs:
         1. `education`: *Institutos docentes en Venezuela* (`Sin tope`)
         2. `hcmInsurance`: *Primas de seguros HCM* (`Sin tope`)
         3. `medicalServices`: *Servicios médicos, odontológicos y de hospitalización* (`Sin tope`)
       - **Primary Residence Housing Block (Mutually Exclusive)**:
         - `<cr-radio-group name="housingType" label="Vivienda principal (mutuamente excluyente)" value={draft.housingType} orientation="vertical" oncr-change={...}>` with 3 `<cr-radio>` options:
           - `none`: *No declarar gastos de vivienda principal*
           - `mortgage`: *Intereses de préstamo hipotecario de vivienda principal (tope {formatUt(fiscalParameters.mortgageInterestCapUt)})*
           - `rent`: *Alquiler de vivienda principal (tope {formatUt(fiscalParameters.rentCapUt)})*
         - Explicit inline mutual-exclusion legal note (*"Solo puedes deducir intereses hipotecarios o alquiler de vivienda principal, nunca ambos en el mismo ejercicio (Art. 59)."*).
         - Conditionally renders ONLY the active `<DeductionExpenseField />` (`mortgage` with `mortgageInterestCapUt` capInfo OR `rent` with `rentCapUt` capInfo).
     - `<cr-divider />`
     - **`<DeductionComparisonPanel />`**.

4. **`src/components/TaxResultSummaryCard.tsx` + `src/components/TaxResultSummaryCard.module.css`** (modify)
   - Keep `result: IslrCalculationResult` prop (backwards-compatible) and add optional `comparison?: DeductionComparisonResult`.
   - Display active regime mode clarity in header badge (`Automático · Único` / `Automático · Detallado` / `Manual · Único` / `Manual · Detallado` or concise badge pair).
   - When `comparison` is provided:
     - If `!comparison.isTie && comparison.savingsBs > 0 && comparison.activeRegime === 'itemized' && !comparison.isSuboptimalManualSelection`: display compact mint callout (`Ahorro con desgravamen detallado: Bs. X · Y UT`).
     - If `comparison.isSuboptimalManualSelection`: display compact warning callout (`Selección manual: +Bs. X sobre el régimen óptimo`).

5. **`src/app/App.tsx`** (modify)
   - Wire `useDeductions(bcv.series, parameters, income.summary.globalReferenceRateBs, income.summary.globalReferenceRateDate)`.
   - Replace direct `calculateIslr(...)` call with `compareDeductionRegimes(...)` memoized on `parameters`, `income.summary`, `deductions.resolved`, `deductions.draft.regimeSelection`, and `adjustments.resolved`.
   - Render `<DeductionsSection />` in `inputsColumn` directly between `<IncomeSection />` and `<RebatesAndCreditsSection />`.
   - Pass `result={comparison.activeResult}` and `comparison={comparison}` to `<TaxResultSummaryCard />`.

### 5. Key Control Flows & Edge Cases
- **Mutual exclusion enforcement (AC1):** Selecting `mortgage` renders only the Mortgage input and sets `housing.type = 'mortgage'`; `rent` is unmounted and excluded from all totals and validation checks. Switching to `rent` does the inverse while preserving typed drafts safely. Switching to `none` excludes both (`0 Bs / 0 UT`).
- **Housing cap reactivity (AC2 & AC3):** Caps read dynamically from `fiscalParameters.mortgageInterestCapUt` (`1,000 UT` default) and `fiscalParameters.rentCapUt` (`800 UT` default). Updating caps or `utValueBs` in `<FiscalParametersDrawer />` immediately recalculates `isCapped`, `allowedUt`, `allowedBs`, `excessUt`, and comparison savings.
- **USD expense BCV conversion (Edge Case 3):** Switching any deduction category to `USD` reveals the date picker (`Fecha de tasa BCV`) and rate input backed by `lookupBcvRateForDate` (exact day, prior business day for weekends/holidays, latest fallback for future dates, global reference fallback, manual override + `"Revertir a BCV"`).
- **Zero-tax tie handling (Edge Case 1):** When both regimes yield `Bs. 0,00` fiscal year tax (including low income `<= 774 UT` or income where rebates absorb tariff tax), `recommendation === 'tie-zero-tax'`, `savingsBs === 0`, `savingsUt === 0`, `savingsUsd === 0` (or `null` without rate), and no misleading savings recommendation is rendered.
- **Suboptimal manual override (AC5):** Selecting `'single'` or `'itemized'` manually immediately drives `<TaxResultSummaryCard />` (and future `US-006` breakdown / `US-008` exports), while `<DeductionComparisonPanel />` still highlights which regime is mathematically optimal and warns of any extra tax incurred.

## Implementation Subtasks
- [x] T1: Refine `appliedDeductionBs` exact-`Bs` preservation in `src/domain/islr.ts` and verify existing `src/domain/islr.test.ts` passes with added exact-`Bs` itemized test coverage.
- [x] T2: Create pure domain module `src/domain/itemized-deductions.ts` implementing `ItemizedDeductionsDraft`, `resolveDeductionField` (date-based BCV lookup + exact `Bs` preservation), `resolveItemizedDeductions` (mutually exclusive housing + configurable UT caps), and `compareDeductionRegimes` (invoking `calculateIslr` for both regimes with 4-state tie/savings classification).
- [x] T3: Write comprehensive unit tests in `src/domain/itemized-deductions.test.ts` covering uncapped categories, housing mutual exclusion, exact cap boundary & overflow (1,300 UT mortgage -> 1,000 UT; 950 UT rent -> 800 UT; custom caps; USD capped expenses), USD BCV exact/weekend/future/manual/offline rate resolution, all 4 comparison states (`itemized`, `single`, `tie-zero-tax`, `tie-equal-tax`), manual suboptimal override, and savings under `Saldo a favor`.
- [x] T4: Create `src/hooks/useDeductions.ts` and unit tests in `src/hooks/useDeductions.test.ts` verifying draft initialization, regime switching, housing mutual exclusion with draft preservation, field updates, manual rate override/revert, `loadDeductionsDraft`, and `resetDeductions`.
- [x] T5: Update `src/types/cr-elements.d.ts` with verified JSX typings for `cr-radio-group`, `cr-radio`, and `cr-progress` from `custom-elements.json`.
- [x] T6: Build `src/components/DeductionExpenseField.tsx` and `src/components/DeductionExpenseField.module.css` supporting `Bs`/`USD` switching, date-based BCV lookup & revert, tabular readouts, `<cr-progress>` cap bar, and `<cr-alert variant="warning">` cap-exceeded notice.
- [x] T7: Build `src/components/DeductionComparisonPanel.tsx` and `src/components/DeductionComparisonPanel.module.css` rendering the recommendation/savings banner (`Bs`, `USD`, `UT`), tie states, suboptimal manual-override warning with `"Usar automático"` action, and responsive side-by-side (stacked on mobile) Single vs. Itemized comparison cards.
- [x] T8: Build `src/components/DeductionsSection.tsx` and `src/components/DeductionsSection.module.css` composing the regime `<cr-segmented-control>`, Art. 59/60 documentation reminder alert, 3 uncapped deduction fields, mutually exclusive housing `<cr-radio-group>` (`none` | `mortgage` | `rent`), and `<DeductionComparisonPanel />`.
- [x] T9: Update `src/components/TaxResultSummaryCard.tsx`, `src/components/TaxResultSummaryCard.module.css`, and `src/app/App.tsx` to wire `useDeductions` and `compareDeductionRegimes`, mount `<DeductionsSection />` between `<IncomeSection />` and `<RebatesAndCreditsSection />`, and surface active regime/savings metadata in the sticky summary card.
- [x] T10: Add component and integration tests in `src/components/DeductionsSection.test.tsx`, update `src/components/TaxResultSummaryCard.test.tsx` and `src/app/App.test.tsx` to cover AC1–AC5 and all edge cases.
- [x] T11: Add Playwright E2E test suite `e2e/itemized-deductions.spec.ts` verifying AC1–AC5, USD date-based BCV conversion on expenses, zero-tax tie behavior, custom housing cap reactivity via Fiscal Parameters Drawer, and mobile (`360px`) zero horizontal overflow; run full verification suite.

## Verification Plan

### Automated Unit & Component Tests (Vitest + Testing Library)
1. **`src/domain/islr.test.ts`**: Verify exact `Bs` itemized deduction preservation alongside all existing Tarifa N° 1 tests.
2. **`src/domain/itemized-deductions.test.ts`**:
   - AC1: Housing mutual exclusion (`none` | `mortgage` | `rent`) — inactive housing draft contributes `0 Bs / 0 UT` and its errors are ignored.
   - AC2: Mortgage interest `1,300 UT` (`Bs. 55.900,00` at `43 Bs/UT`) caps at `1,000 UT` (`Bs. 43.000,00`), `isCapped: true`, `excessUt: 300`, `excessBs: 12.900,00`; exact `1,000 UT` is not capped.
   - AC3: Primary residence rent `950 UT` (`Bs. 40.850,00` at `43 Bs/UT`) caps at `800 UT` (`Bs. 34.400,00`), `isCapped: true`, `excessUt: 150`, `excessBs: 6.450,00`; exact `800 UT` is not capped.
   - Custom housing caps (`mortgageInterestCapUt`, `rentCapUt`, `0 UT` cap) and `USD`-entered capped housing expenses.
   - Edge Case 3: `USD` deduction date-based BCV lookup (`bcv-official`, `bcv-prior-business-day` on weekends, `bcv-latest-fallback` on future dates, `reference-fallback`, `manual` override + fallback on invalid manual rate, `missing` offline behavior).
   - AC4: Itemized `> 774 UT` recommends `'itemized'` with exact `savingsBs`, `savingsUt`, `savingsUsd`; itemized `< 774 UT` recommends `'single'` with exact savings; itemized `=== 774 UT` returns `'tie-equal-tax'` with `0` savings.
   - Edge Case 1: Low income (`<= 774 UT` or rebate-zeroed tax) where both regimes yield `Bs. 0,00` returns `'tie-zero-tax'` with `0` savings (`savingsBs: 0`, `savingsUt: 0`, `savingsUsd: 0`).
   - AC5: Switching `regimeSelection` (`'auto'`, `'single'`, `'itemized'`) switches `activeRegime`, `activeResult`, and `isSuboptimalManualSelection` accurately.
3. **`src/hooks/useDeductions.test.ts`**: State transitions, housing draft preservation on toggle, manual rate override/revert, `loadDeductionsDraft`, and `resetDeductions`.
4. **`src/components/DeductionsSection.test.tsx` & `src/app/App.test.tsx`**:
   - Mutual exclusion radio group renders only Mortgage or Rent input (never both simultaneously).
   - Inline warning alerts render with entered vs. applied cap figures for 1,300 UT mortgage and 950 UT rent.
   - Documentation reminder for fiscal invoices vs. single deduction is visible.
   - Regime selector (`Automático` / `Único` / `Detallado`) updates `<TaxResultSummaryCard />` and `<DeductionComparisonPanel />` reactively.

### End-to-End Browser Tests (Playwright — `e2e/itemized-deductions.spec.ts`)
1. **AC1 & AC2 (Mortgage mutual exclusion & 1,000 UT cap):** Select *Intereses hipotecarios*, verify *Alquiler* input is absent, enter `Bs. 55.900,00` (`1.300 UT`), assert `1.000 UT` cap notice and applied amount (`Bs. 43.000,00`), then switch to *Alquiler* and verify Mortgage is no longer applied.
2. **AC3 (Rent 800 UT cap):** Select *Alquiler de vivienda principal*, enter `Bs. 40.850,00` (`950 UT`), assert `800 UT` cap notice and applied amount (`Bs. 34.400,00`).
3. **AC4 & AC5 (Comparison, savings in Bs/USD/UT, and regime selector):** With `2,774 UT` (`Bs. 119.282,00`) income and `1,274 UT` itemized expenses (`1,000 UT` mortgage + `274 UT` medical), verify Itemized is highlighted as recommended with exact savings in `Bs`, `UT`, and `USD`; toggle regime selector between `Automático`, `Único`, and `Detallado` and verify sticky `<TaxResultSummaryCard />` updates immediately (including suboptimal manual override warning and `"Usar automático"` recovery).
4. **Edge Cases (USD BCV date lookup on expenses + zero-tax tie + responsive `360px`):**
   - Enter a `USD` education expense on a weekend date and verify `BCV día hábil anterior` badge + manual override + `"Revertir a BCV"`.
   - Enter low income (`<= 774 UT`) with high itemized deductions and verify zero-tax tie banner (`Bs. 0,00` savings, no misleading recommendation).
   - Verify documentation reminder copy is visible and `360px` mobile viewport stacks comparison cards cleanly with zero horizontal overflow (`scrollWidth <= clientWidth`).

### Validation Commands
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
- **Domain layer:**
  - Refined `appliedDeductionBs` in `src/domain/islr.ts` to preserve exact `Bs` entered for itemized deductions without `Bs -> UT -> Bs` round-trip drift, with unit tests added to `src/domain/islr.test.ts`.
  - Created `src/domain/itemized-deductions.ts` and `src/domain/itemized-deductions.test.ts` (15 unit tests) implementing Art. 59 dated `Bs`/`USD` deduction resolution (reusing date-based BCV lookup), mutually exclusive primary residence housing (`none` | `mortgage` | `rent`) with configurable legal UT caps (`mortgageInterestCapUt`, `rentCapUt`), and `compareDeductionRegimes` evaluating Single vs. Itemized via `calculateIslr` across all 4 recommendation/tie states (`itemized`, `single`, `tie-zero-tax`, `tie-equal-tax`).
- **State & typings:**
  - Created `src/hooks/useDeductions.ts` and `src/hooks/useDeductions.test.ts` (4 unit tests) managing regime selection, draft-preserving housing switches, manual USD rate override/revert, `loadDeductionsDraft`, and `resetDeductions`.
  - Added JSX declarations for `cr-progress`, `cr-radio`, and `cr-radio-group` in `src/types/cr-elements.d.ts` verified against `custom-elements.json`.
- **UI components & app wiring:**
  - Created `src/components/DeductionExpenseField.tsx` (+ CSS Module) with `Bs`/`USD` switching, date-based BCV conversion + revert, `<cr-progress>` legal cap usage bar, and `<cr-alert variant="warning">` cap-exceeded breakdown (entered vs. allowed vs. non-deductible excess).
  - Created `src/components/DeductionComparisonPanel.tsx` (+ CSS Module) with semantic `<dl>` savings grid (`Bs`, `UT`, `USD`), 4-state recommendation/tie banners, suboptimal manual-override warning with 1-click `"Usar automático"`, and responsive side-by-side / mobile-stacked Single vs. Itemized comparison cards.
  - Created `src/components/DeductionsSection.tsx` (+ CSS Module) and `src/components/DeductionsSection.test.tsx` (5 component tests). Styled `.housingRadio::part(base) { width: 100%; }` so full-row clicks on `<cr-radio>` inside vertical `<cr-radio-group>` register cleanly across all label lengths.
  - Updated `src/components/TaxResultSummaryCard.tsx` (+ CSS Module & test) and `src/app/App.tsx` (+ test) to wire `useDeductions` and `compareDeductionRegimes`, mount `<DeductionsSection />` between `<IncomeSection />` and `<RebatesAndCreditsSection />`, and surface active mode (`Automático`/`Manual`) and savings/penalty callouts.
- **Verification checks executed:**
  - `pnpm typecheck` — passed (`tsc -b --noEmit`)
  - `pnpm lint` — passed (`biome check .`, 77 files, 0 errors)
  - `pnpm test` — passed (19 test files, 125 tests)
  - `pnpm build` — passed (`tsc -b && vite build`)
  - `pnpm test:e2e` — passed (22 Playwright Chromium tests including `e2e/itemized-deductions.spec.ts`)

## Verification Log
- **Date:** 2026-12-01
- **Verdict:** PASS (`done`)
- **Automated Checks:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — PASS
  - `pnpm lint` (`biome check .`, 77 files) — PASS
  - `pnpm test` (Vitest: 19 test files, 125 tests) — PASS
  - `pnpm build` (`tsc -b && vite build`) — PASS
  - `pnpm test:e2e` (Playwright Chromium: 22 tests including `e2e/itemized-deductions.spec.ts`) — PASS
- **Audit Summary:**
  - All 5 acceptance criteria and all 3 edge cases (zero-tax tie with `Bs. 0,00` savings, Art. 59 vs. Art. 60 fiscal documentation reminder, and USD date-based BCV conversion with prior-business-day carry-forward and manual override/revert) verified via code inspection, unit/component tests, and headless Chromium E2E tests.
  - Domain purity (`src/domain/itemized-deductions.ts`, `src/domain/islr.ts`), ADR-007 compliance, semantic `--cr-*` token usage, and responsive `360px` mobile stacking with zero horizontal overflow confirmed. Zero blockers or major issues found.
