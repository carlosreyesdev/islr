# ADR-007: Itemized Deductions Input Model, Housing Mutual Exclusion & Caps, and Regime Comparison Engine

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-005, US-006, US-007, US-008, US-010

## Context
With reactive Tarifa N° 1 tax calculation (`US-004`) and date-based BCV conversion (`US-003`) in place, `US-005` introduces Art. 59 Itemized Deductions (*Desgravamen Detallado*) and automatic side-by-side comparison against the Art. 60 Single Deduction (*Desgravamen Único*, 774 UT default).

Three structural design choices must be resolved cleanly so that `US-005` stays ergonomic, legally faithful to SENIAT Form DPN-R-25, and compatible with downstream `US-006` (breakdown), `US-007` (localStorage persistence), and `US-008` (compact URL sharing):
1. **Input granularity for Art. 59 deduction categories** with date-based `Bs`/`USD` BCV exchange rate handling.
2. **Primary residence housing mutual exclusion** (*Intereses hipotecarios* capped at 1,000 UT vs. *Alquiler de vivienda principal* capped at 800 UT) and draft preservation.
3. **Single vs. Itemized comparison, tie semantics, and active regime selection** driving the live summary and downstream exports.

## Options Considered

### 1. Art. 59 Category Input Granularity
1. **One annual dated `Bs`/`USD` input per Art. 59 category (`education`, `hcmInsurance`, `medicalServices`, plus active housing) (Selected):**
   - *Pros:* Maps 1:1 to SENIAT Form DPN-R-25 (*Anexo de Desgravámenes*), reuses the exact date-based BCV lookup (`lookupBcvRateForDate`), prior-business-day carry-forward, global reference fallback, and manual rate override + revert semantics established in `ADR-005` (`lumpSum` mode), keeps form density low, and serializes into a compact JSON payload safe for `US-008` shareable URLs.
   - *Cons:* Taxpayers with many monthly USD receipts at different BCV dates must aggregate them or use a representative date/rate.
2. **Multi-entry dynamic CRUD receipt list per category:**
   - *Pros:* Allows entering every individual monthly USD invoice with its own BCV date.
   - *Cons:* Significantly heavier UX for the common annual filing case and inflates `US-008` URL payloads.

### 2. Primary Residence Housing Mutual Exclusion & Draft State
1. **Three-state radio group (`none` | `mortgage` | `rent`) with independent preserved drafts and strict active-only evaluation (Selected):**
   - *Pros:* Clean progressive disclosure when the taxpayer has no housing deduction (`none`), enforces explicit WAI-ARIA `radiogroup` mutual exclusion (`<cr-radio-group>`), prevents accidentally reinterpreting a typed mortgage amount as rent when toggling, preserves typed values if the user switches back to compare, and guarantees the inactive housing category strictly contributes `0 Bs / 0 UT` and never emits validation errors.
   - *Cons:* Slightly larger draft object (two `DatedMonetaryDraft` slots instead of one); still negligible in JSON size.
2. **Two-state toggle (`mortgage` | `rent`) sharing one monetary input:**
   - *Pros:* One fewer draft field.
   - *Cons:* Switching between mortgage and rent silently recategorizes an existing monetary value and forces a housing input to remain visible even when unused.

### 3. Single vs. Itemized Comparison & Tie Semantics
1. **Pure `compareDeductionRegimes` wrapper invoking `calculateIslr` twice with 4 explicit comparison states (`itemized` | `single` | `tie-zero-tax` | `tie-equal-tax`) (Selected):**
   - *Pros:* Zero duplicated tax math — both regimes pass through `calculateIslr` (`ADR-006`). Tax savings are measured cleanly on `fiscalYearTaxBs` / `fiscalYearTaxUt` (mathematically identical to `signedBalanceBs` deltas since credits are identical in both regimes, working accurately even when both regimes yield *Saldo a favor*). Explicitly distinguishes `tie-zero-tax` (both `Bs. 0,00` -> `0` savings, no misleading recommendation) and `tie-equal-tax` (identical positive tax -> `0` savings), defaulting `auto` mode to `single` on ties because Art. 60 requires no fiscal invoices/receipts.
   - *Cons:* Requires passing `comparison` metadata alongside `activeResult` to summary/breakdown components.
2. **Compare raw deduction amounts (`totalAllowedUt > singleDeductionUt`) without running both full tax calculations:**
   - *Pros:* Slightly simpler logic.
   - *Cons:* Fails on edge cases where itemized deduction exceeds `774 UT` yet both regimes produce `Bs. 0,00` fiscal year tax (e.g., low income covered by rebates), producing misleading recommendations and unable to show exact tax savings in `Bs`, `USD`, and `UT`.

## Decision
1. Implement `src/domain/itemized-deductions.ts` as a pure domain module defining JSON-serializable `ItemizedDeductionsDraft` (4 Art. 59 categories with `DatedMonetaryDraft` + `housingType: 'none' | 'mortgage' | 'rent'` + `regimeSelection: 'auto' | 'single' | 'itemized'`), date-based BCV expense resolution reusing `lookupBcvRateForDate`, configurable legal housing cap enforcement (`mortgageInterestCapUt` and `rentCapUt` from `FiscalParameters`), and `compareDeductionRegimes` invoking `calculateIslr` for both regimes.
2. Refine `appliedDeductionBs` in `src/domain/islr.ts` to preserve exact `Bs` entered for itemized deductions without `Bs -> UT -> Bs` round-trip drift when `annualNetEnrichmentUt > configuredDeductionUt`.
3. Implement `src/hooks/useDeductions.ts` and compose `<DeductionsSection />` (housing `<cr-radio-group>`, dated `Bs`/`USD` `<DeductionExpenseField />` inputs with inline cap alerts, and side-by-side `<DeductionComparisonPanel />`) in the left inputs column between `<IncomeSection />` and `<RebatesAndCreditsSection />`, matching the legal SENIAT DPN-R-25 sequence.

## Consequences
- `US-006` automatically receives `comparison.activeResult` and `comparison.activeRegime` so the 8-step waterfall, Tarifa N° 1 bracket highlight, and effective tax rate update reactively whenever the user switches between `auto`, `single`, and `itemized`.
- `ItemizedDeductionsDraft` uses only plain JSON-serializable primitives and `useDeductions` exposes `loadDeductionsDraft` and `resetDeductions`, ready for `US-007` (`localStorage` draft/history) and `US-008` (URL state codec).
- Changing `singleDeductionUt`, `mortgageInterestCapUt`, `rentCapUt`, or `utValueBs` inside `<FiscalParametersDrawer />` immediately re-evaluates housing caps, itemized totals, optimal regime recommendation, and exact tax savings.
