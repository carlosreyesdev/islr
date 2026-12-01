# ADR-006: Tarifa N° 1 ISLR Tax Engine, SENIAT Credits Model, and Sticky Two-Column Workspace Layout

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-004, US-005, US-006, US-007, US-008, US-009

## Context
With configurable fiscal parameters (`US-002`) and reactive multi-currency income consolidation (`US-003`) specified, `US-004` introduces the core Venezuelan Resident Individual Annual Definitive ISLR calculation (Tarifa N° 1, Art. 50–61 and Art. 77 of the Venezuelan ISLR Law). It also defines the domain calculation contracts that `US-005` (Single vs. Itemized deduction comparison), `US-006` (step-by-step waterfall, bracket table, and effective/marginal tax rate), `US-007` (local simulation history), and `US-008` (URL sharing and PDF export) will build upon.

Four architectural choices must be resolved cleanly before implementation:
1. **Reconciliation of `UT` vs. `Bs` arithmetic** between progressive Tarifa N° 1 tax calculation and Bolívares-denominated withholdings/advances/credits, plus clean extensibility for `US-005` and `US-006`.
2. **Modeling of withholdings, estimated tax advances, and prior fiscal credits** (`Bs` or `USD` with configurable rate).
3. **Evaluation of the Art. 77 mandatory filing threshold** when annual gross income exceeds `1,500 UT` even if annual net enrichment is `<= 1,000 UT`.
4. **Workspace layout** so users see live tax outcomes immediately as they edit income, dependents, deductions, and withholdings.

## Options Considered

### 1. Tax Engine Currency Reconciliation & Extensibility
1. **Pure regime-agnostic engine (`src/domain/islr.ts`) computing in `UT` through `Impuesto del Ejercicio` and reconciling final balance in `Bs` (Selected):**
   - *Pros:* Matches SENIAT Form DPN-R-25 verbatim: progressive tax and rebates operate in `UT` (`taxableEnrichmentUt`, `taxPerTariffUt`, `fiscalYearTaxUt` floored at `0`), `fiscalYearTaxBs = utToBs(fiscalYearTaxUt, utValueBs)`, and final balance subtracts `Bs`-denominated credits (`roundBs(fiscalYearTaxBs - totalCreditsBs)`), guaranteeing centavo-exact reconciliation (`0,00 Bs` rounding drift) when users enter AR-C withholdings in `Bs`. Accepts a parameterized `AppliedDeduction` (`regime: 'single' | 'itemized'`) so `US-005` evaluates both regimes through the exact same function, and precomputes `matchedBracket`, `marginalRatePercent`, `remainingUtToNextBracket`, and `effectiveRatePercent` for `US-006`.
   - *Cons:* Requires deriving final `UT` payable/credit (`bsToUt`) from the reconciled `Bs` balance (which agrees with raw `UT` subtraction to within `<= 0.0001 UT`).
2. **Compute final payable/credit purely in `UT` and convert back to `Bs`:**
   - *Pros:* Single unit throughout all steps.
   - *Cons:* Introduces `0,01 Bs` round-trip artifacts on direct `Bs` withholdings (`Bs -> UT -> Bs`), contradicting exact `Bs` preservation established in `ADR-005`.

### 2. Withholdings, Advances & Prior Fiscal Credits Input Model
1. **Three distinct SENIAT-aligned optional fields (`withholdings`, `advances`, `priorCredits`) with shared `Bs`/`USD` currency-rate draft contract (Selected):**
   - *Pros:* Aligns directly with SENIAT Form DPN-R-25 (*Retenciones de ISLR / AR-C*, *Anticipos / Declaración estimada*, *Créditos fiscales de ejercicios anteriores*). All fields default to empty (`0 Bs`) so salaried users only fill in Retenciones while independent taxpayers can record advances and prior-year carry-forwards transparently. Reuses `Bs` exact preservation and global reference BCV rate fallback with per-field manual rate override and revert, and serializes as plain JSON for `US-007`/`US-008`.
   - *Cons:* Three inputs instead of one; mitigated by compact layout and brief inline Spanish hints explaining each term.
2. **Single combined "Withholdings & Credits" input field:**
   - *Pros:* Fewer form fields.
   - *Cons:* Obscures SENIAT line-item distinctions in `US-006` breakdowns and `US-008` PDF summaries.

### 3. Art. 77 Mandatory Filing Threshold (`> 1,000 UT` Net OR `> 1,500 UT` Gross)
1. **Default `annualGrossIncome = annualNetEnrichment` + optional toggleable Gross Income override field (Selected):**
   - *Pros:* Zero friction for salaried taxpayers (where gross income equals net enrichment under Art. 31 LISLR), while enabling independent taxpayers whose gross revenue exceeds `1,500 UT` despite `<= 1,000 UT` net enrichment to toggle *"¿Tus ingresos brutos anuales fueron mayores al enriquecimiento neto?"* and receive an accurate mandatory-filing evaluation under Art. 77.
   - *Cons:* Adds one optional switch + conditional monetary input.
2. **Always assume gross income equals net enrichment:**
   - *Pros:* Simpler form.
   - *Cons:* Cannot accurately surface the `> 1,500 UT` gross income filing trigger for independent professionals.

### 4. Desktop Workspace Layout for Reactive Tax Results
1. **Asymmetric 2-column desktop workspace (`>= 1024px`) with sticky right-hand `TaxResultSummaryCard`, stacking to 1 column on `< 1024px` (Selected):**
   - *Pros:* Keeps the live ISLR outcome (*Impuesto a pagar* / *Saldo a favor*, filing obligation status, and key figures) continuously visible while editing income, dependents, withholdings, or itemized deductions (`US-005`), reinforcing real-time reactivity without a "Calculate" button. Stacks cleanly below `1024px` with zero horizontal overflow at `360px`.
   - *Cons:* Requires careful vertical compactness in the sticky card so its primary outcome stays above the fold on standard `1280x800` screens.
2. **Single-column stacked layout on all viewports:**
   - *Pros:* Uniform markup across breakpoints.
   - *Cons:* Forces desktop users to scroll up and down repeatedly to observe reactive tax changes as inputs grow in `US-004`–`US-006`.

## Decision
1. Implement `src/domain/islr.ts` as a pure, zero-side-effect Tarifa N° 1 tax calculation engine accepting `FiscalParameters`, annual net enrichment (and optional gross income), a regime-agnostic `AppliedDeduction`, validated `dependentCount`, and resolved `Bs` credits (`withholdingsBs`, `advancesBs`, `priorCreditsBs`), computing progressive tax in `UT` through `Impuesto del Ejercicio` (floored at `0`) and reconciling the final payable/credit balance in `Bs`.
2. Implement `src/domain/tax-adjustments.ts` and `src/hooks/useTaxAdjustments.ts` using the ADR-004 dual-layer draft/effective validation model for family dependents (strict integer `0..50`), 3 SENIAT-aligned credit fields (`withholdings`, `advances`, `priorCredits`), and an optional Art. 77 gross-income override (`Bs` or `USD` defaulting to the global reference BCV rate with per-field manual override).
3. Structure the `<main>` workspace below `<FiscalSummaryBar />` as a responsive asymmetric 2-column grid (`>= 1024px`: inputs column left + sticky `<TaxResultSummaryCard />` right; `< 1024px`: single stacked column), preserving all existing `US-001`–`US-003` components and semantic `--cr-*` styling.

## Consequences
- `US-005` can evaluate both Single and Itemized deduction regimes by calling `calculateIslr` twice with different `AppliedDeduction` payloads, guaranteeing identical tax math and zero duplicated logic.
- `US-006` can render the full 8-step waterfall, active Tarifa N° 1 bracket highlight, `remainingUtToNextBracket`, `marginalRatePercent`, and `effectiveRatePercent` directly from `IslrCalculationResult`.
- `TaxAdjustmentsDraft` consists exclusively of plain JSON-serializable primitives, ready for `US-007` (`localStorage` history/draft) and `US-008` (URL state codec).
- Unused tax rebates strictly floor `fiscalYearTaxUt` at `0` and never produce a tax credit, whereas excess withholdings/advances/prior credits produce a clearly labeled `tax-credit` (*Saldo a favor*) balance.
