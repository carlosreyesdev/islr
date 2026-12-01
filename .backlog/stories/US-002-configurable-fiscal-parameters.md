---
id: US-002
title: Configurable fiscal year parameters
epic: Tax Engine & BCV Conversion
status: done
priority: high
depends_on: [US-001]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-002: Configurable fiscal year parameters

## User Story
As a Venezuelan taxpayer or accountant simulating an annual ISLR return, I want the calculator to preload the current fiscal year's official legal parameters (Unidad Tributaria, Tarifa N° 1 brackets, single deduction, caps, rebates, and filing thresholds) while allowing me to adjust them manually, so that I can obtain accurate results even when the Unidad Tributaria changes or when modeling other fiscal years.

## Scope
- **In scope:**
  - Preconfigured defaults for the active Venezuelan fiscal year (Individual Taxpayer — Tarifa N° 1):
    - Fiscal year and informational reference for the default Unidad Tributaria (UT) Gazette/effective date.
    - Unidad Tributaria (UT) value in Bolívares (`Bs`).
    - Mandatory filing thresholds (1,000 UT annual net enrichment and 1,500 UT annual gross income by default).
    - Single deduction / Desgravamen Único (774 UT by default).
    - Primary residence itemized deduction caps: mortgage interest (1,000 UT by default) and rent (800 UT by default).
    - Personal tax rebate (10 UT by default) and per-dependent family rebate (10 UT by default).
    - Editable Tarifa N° 1 progressive bracket table (8 brackets with UT bounds, percentage rate, and UT subtrahend per Art. 50 of the Venezuelan ISLR Law).
  - Accessible configuration panel/view that preserves all current simulation inputs.
  - Visual indicator whenever one or more parameters differ from the preloaded defaults.
  - One-click "Restore defaults" action to reset all fiscal parameters to the official defaults.
- **Out of scope:**
  - Automated remote fetching of Official Gazette or SENIAT legal updates.
  - Corporate tax parameters (Tarifa N° 2) or Tarifa N° 3.

## Acceptance Criteria
- [x] Given a user opening the calculator for the first time, when they inspect the active fiscal parameters, then the current UT value, all 8 official Tarifa N° 1 brackets (6% to 34% with subtrahends from 0 to 875 UT), 774 UT single deduction, 10 UT personal/dependent rebates, housing caps (1,000 UT interest / 800 UT rent), and filing thresholds (1,000 UT / 1,500 UT) are preloaded.
- [x] Given the fiscal parameters panel, when the user modifies the UT value or any other valid parameter, then the change reactively updates all calculations immediately and displays a visible "Custom parameters" indicator.
- [x] Given one or more modified parameters, when the user triggers "Restore defaults", then every parameter resets to the preloaded official values and the custom-parameters indicator clears.
- [x] Given an invalid parameter value (e.g., UT ≤ 0, negative or > 100% tax rate, or disordered bracket bounds), when the user enters it, then a clear inline validation error is shown and downstream calculations never emit `NaN` or `Infinity`.

## Edge Cases & Constraints
- The UT value must support decimals and consistent numeric formatting without precision loss on large `Bs` amounts.
- When editing Tarifa N° 1 brackets, consecutive bracket bounds must stay monotonic (lower bound < upper bound).
- The effective date / Official Gazette reference of the default UT value must be clearly displayed so users can verify whether a newer UT has been published.

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State](../decisions/ADR-004-financial-arithmetic-and-fiscal-parameters-state.md)
- [Architecture Overview](../ARCHITECTURE.md)

### Verified Official Venezuelan Legal Defaults
All preloaded values correspond to the current Venezuelan ISLR Law (*Decreto con Rango, Valor y Fuerza de Ley de Impuesto sobre la Renta*, Decreto N° 2.163, *Gaceta Oficial Extraordinaria N° 6.210* of 2015-12-30) and the latest official SENIAT Unidad Tributaria adjustment:
- **Fiscal Year (`fiscalYear`):** `2026` (editable integer in `[1995, 2100]`).
- **Unidad Tributaria (`utValueBs`):** `43` (`Bs. 43,00`)
  - **Reference (`utReference`):** `{ gazetteReference: 'Gaceta Oficial N° 43.140 · Providencia SNAT/2025/000048', effectiveDate: '2025-06-02' }`.
- **Mandatory Filing Thresholds (Art. 77):**
  - `filingThresholdNetUt`: `1000` (1,000 UT annual net enrichment)
  - `filingThresholdGrossUt`: `1500` (1,500 UT annual gross income)
- **Single Deduction / Desgravamen Único (Art. 60):**
  - `singleDeductionUt`: `774` (774 UT)
- **Primary Residence Housing Deduction Caps (Art. 59 num. 4):**
  - `mortgageInterestCapUt`: `1000` (1,000 UT mortgage interest)
  - `rentCapUt`: `800` (800 UT primary residence rent)
- **Tax Rebates (Art. 61):**
  - `personalRebateUt`: `10` (10 UT personal rebate for resident individual taxpayers)
  - `dependentRebateUt`: `10` (10 UT per eligible family dependent)
- **Tarifa N° 1 Progressive Brackets (Art. 50 — 8 brackets):**

| Bracket (`id`) | `lowerBoundUt` | `upperBoundUt` | `ratePercent` | `subtrahendUt` |
| :---: | :---: | :---: | :---: | :---: |
| 1 | `0` | `1000` | `6` | `0` |
| 2 | `1000` | `1500` | `9` | `30` |
| 3 | `1500` | `2000` | `12` | `75` |
| 4 | `2000` | `2500` | `16` | `155` |
| 5 | `2500` | `3000` | `20` | `255` |
| 6 | `3000` | `4000` | `24` | `375` |
| 7 | `4000` | `6000` | `29` | `575` |
| 8 | `6000` | `null` | `34` | `875` |

### Domain Modules & Data Contracts (`src/domain/`)

1. **`src/domain/numeric.ts`** (pure, zero dependencies, no browser globals)
   - `roundTo(value: number, decimals: number): number`: Half-away-from-zero rounding with finite guard (returns `0` on non-finite input, normalizes `-0` to `0`, avoids IEEE-754 boundary drift such as `1.005 * 100`).
   - `roundBs(value: number): number` (`roundTo(value, 2)`), `roundUsd(value: number): number` (`roundTo(value, 2)`), `roundUt(value: number): number` (`roundTo(value, 4)`).
   - `bsToUt(amountBs: number, utValueBs: number): number` and `utToBs(amountUt: number, utValueBs: number): number`: Guard `!Number.isFinite(...)` and `utValueBs <= 0`, returning `0` instead of `NaN`/`Infinity`.
   - `parseLocaleNumber(raw: string): number | null`:
     - Trims whitespace; rejects empty strings and non-numeric tokens.
     - Supports single `,` or `.` decimal separator (`/^[+-]?\d+([.,]\d+)?$/`) and `es-VE` thousands+decimal notation (`/^[+-]?\d{1,3}(\.\d{3})*(,\d+)?$/`).
     - Rejects ambiguous/malformed strings (`"1.2.3"`, `"12,3,4"`, `"NaN"`, `"Infinity"`, `"1e5"`).
   - `parseInteger(raw: string): number | null`: Strictly matches `/^[+-]?\d+$/` and checks `Number.isSafeInteger`.
   - Deterministic `es-VE` display formatters using cached `Intl.NumberFormat('es-VE', ...)`:
     - `formatNumberEsVe(value: number, options?: { minDecimals?: number; maxDecimals?: number }): string`
     - `formatBs(value: number): string` -> `"Bs. 43,00"` (explicit `"Bs. "` prefix to avoid ICU `"Bs.S"` vs `"Bs."` discrepancies across environments).
     - `formatUt(value: number, options?: { minDecimals?: number; maxDecimals?: number }): string` -> e.g. `"774 UT"` or `"1.000,50 UT"`.
     - `formatPercent(value: number, decimals?: number): string` -> e.g. `"6%"` or `"6,00%"`.
     - `formatDraftNumber(value: number): string`: Formats numbers for editable inputs without thousands separators using `,` for decimals (e.g., `43` -> `"43"`, `43.5` -> `"43,5"`).

2. **`src/domain/fiscal-parameters.ts`** (pure, imports only `./numeric`)
   - Types:
     ```ts
     export interface TaxBracket {
       id: number;
       lowerBoundUt: number;
       upperBoundUt: number | null;
       ratePercent: number;
       subtrahendUt: number;
     }

     export interface UtReferenceMetadata {
       gazetteReference: string;
       effectiveDate: string; // ISO YYYY-MM-DD
     }

     export interface FiscalParameters {
       fiscalYear: number;
       utValueBs: number;
       utReference: UtReferenceMetadata;
       filingThresholdNetUt: number;
       filingThresholdGrossUt: number;
       singleDeductionUt: number;
       mortgageInterestCapUt: number;
       rentCapUt: number;
       personalRebateUt: number;
       dependentRebateUt: number;
       brackets: readonly TaxBracket[];
     }

     export type FiscalScalarField =
       | 'fiscalYear'
       | 'utValueBs'
       | 'filingThresholdNetUt'
       | 'filingThresholdGrossUt'
       | 'singleDeductionUt'
       | 'mortgageInterestCapUt'
       | 'rentCapUt'
       | 'personalRebateUt'
       | 'dependentRebateUt';

     export interface TaxBracketDraft {
       id: number;
       lowerBoundUt: string;
       upperBoundUt: string;
       ratePercent: string;
       subtrahendUt: string;
     }

     export interface FiscalParametersDraft {
       fiscalYear: string;
       utValueBs: string;
       filingThresholdNetUt: string;
       filingThresholdGrossUt: string;
       singleDeductionUt: string;
       mortgageInterestCapUt: string;
       rentCapUt: string;
       personalRebateUt: string;
       dependentRebateUt: string;
       brackets: TaxBracketDraft[];
     }

     export interface TaxBracketFieldErrors {
       lowerBoundUt?: string;
       upperBoundUt?: string;
       ratePercent?: string;
       subtrahendUt?: string;
     }

     export interface FiscalParametersValidationErrors {
       fields: Partial<Record<FiscalScalarField, string>>;
       brackets: Record<number, TaxBracketFieldErrors>;
     }

     export interface FiscalParametersValidationResult {
       isValid: boolean;
       errors: FiscalParametersValidationErrors;
       effectiveParameters: FiscalParameters;
     }
     ```
   - Exports:
     - `OFFICIAL_FISCAL_PARAMETERS: FiscalParameters` (deeply frozen constant with the verified defaults above).
     - `createDefaultFiscalParameters(): FiscalParameters` (returns a fresh mutable clone).
     - `toFiscalParametersDraft(params: FiscalParameters): FiscalParametersDraft`.
     - `updateDraftScalar(draft: FiscalParametersDraft, field: FiscalScalarField, rawValue: string): FiscalParametersDraft`.
     - `updateDraftBracketField(draft: FiscalParametersDraft, index: number, field: 'upperBoundUt' | 'ratePercent' | 'subtrahendUt', rawValue: string): FiscalParametersDraft`:
       - When `field === 'upperBoundUt'` and `index < draft.brackets.length - 1`, automatically links `brackets[index + 1].lowerBoundUt = rawValue` so consecutive bounds stay contiguous with zero accidental gaps.
     - `validateFiscalParametersDraft(draft: FiscalParametersDraft, fallback: FiscalParameters): FiscalParametersValidationResult`:
       - Scalar rules (inline error messages in Venezuelan Spanish `es-VE`):
         - `fiscalYear`: integer between `1995` and `2100`.
         - `utValueBs`: finite number `> 0` (`"El valor de la UT debe ser mayor a 0."`).
         - All UT thresholds, deductions, caps, and rebates: finite number `>= 0` (`"El valor debe ser un número mayor o igual a 0."`).
       - Bracket rules (all 8 brackets):
         - Bracket 0: `lowerBoundUt === 0`.
         - Brackets 0..6: `upperBoundUt` finite, `> 0`, and strictly greater than `lowerBoundUt` (`"El límite superior debe ser mayor al límite inferior."`).
         - Brackets 1..7: `lowerBoundUt` finite, `>= 0`, and equal to previous bracket's valid `upperBoundUt` (monotonically contiguous).
         - Bracket 7 (last): `upperBoundUt === null`.
         - Every bracket: `ratePercent` finite in `[0, 100]` (`"La tasa debe estar entre 0% y 100%."`), `subtrahendUt` finite `>= 0` (`"El sustraendo no puede ser negativo."`).
       - Safety merge into `effectiveParameters`:
         - Valid scalar fields update immediately on `effectiveParameters`; invalid scalar fields keep their value from `fallback`.
         - `brackets` updates atomically only when all 8 brackets pass validation; otherwise `effectiveParameters.brackets` retains `fallback.brackets`.
     - `isValidFiscalParameters(value: unknown): value is FiscalParameters`: Runtime structural & invariant guard (reusable for US-007 `localStorage` and US-008 URL hydration).
     - `isFiscalParametersCustomized(params: FiscalParameters, defaults?: FiscalParameters): boolean`: Exact deep numeric comparison of all configurable fields and all 8 brackets against `OFFICIAL_FISCAL_PARAMETERS`.
     - `hasValidationErrors(errors: FiscalParametersValidationErrors): boolean`.

### State Hook (`src/hooks/useFiscalParameters.ts`)
- Encapsulates the dual-layer state (`parameters` + `draft` + `errors`):
  ```ts
  export interface UseFiscalParametersResult {
    parameters: FiscalParameters;
    draft: FiscalParametersDraft;
    errors: FiscalParametersValidationErrors;
    hasErrors: boolean;
    isCustomized: boolean;
    setScalarField: (field: FiscalScalarField, rawValue: string) => void;
    setBracketField: (
      index: number,
      field: 'upperBoundUt' | 'ratePercent' | 'subtrahendUt',
      rawValue: string,
    ) => void;
    restoreDefaults: () => void;
    loadParameters: (next: FiscalParameters) => void;
  }
  ```
- Updates `parameters` immediately whenever valid edits occur; never emits `NaN` or `Infinity`.
- `restoreDefaults()` resets `parameters` and `draft` to `createDefaultFiscalParameters()` and clears all errors and `isCustomized`.
- `loadParameters(next)` validates `next` via `isValidFiscalParameters` and replaces both `parameters` and `draft` cleanly (ready for US-007/US-008).

### UI Components & Shell Integration
> **Component API verification rule:** During implementation, verify exact props, slots, `::part()` hooks, and `cr-*` event payloads for `<cr-drawer>`, `<cr-input>`, `<cr-button>`, `<cr-badge>`, `<cr-alert>`, `<cr-card>`, `<cr-divider>`, `<cr-heading>`, and `<cr-text>` against `node_modules/@carlosreyesdev/ui/custom-elements.json` and extend `src/types/cr-elements.d.ts` with any newly used elements/events (such as `oncr-input`, `oncr-change`, `oncr-close`, `oncr-open`).

- **`src/types/cr-elements.d.ts` (modify):**
  - Add typed JSX intrinsic definitions and custom event handlers (`oncr-input`, `oncr-change`, `oncr-close`, `oncr-open`) for `<cr-drawer>`, `<cr-input>`, `<cr-button>`, `<cr-stat>` (and any other newly imported `<cr-*>` elements).
- **`src/app/constants.ts` (modify):**
  - Derive `DEFAULT_FISCAL_YEAR` from `OFFICIAL_FISCAL_PARAMETERS.fiscalYear` so there is a single source of truth.
- **`src/components/AppHeader.tsx` (modify):**
  - Accept `fiscalYear: number` (now driven reactively by `parameters.fiscalYear`) and `isCustomized: boolean`.
  - Render `<cr-badge variant="warning" size="sm" dot>Parámetros personalizados</cr-badge>` next to the fiscal year badge whenever `isCustomized` is `true`.
- **`src/components/FiscalSummaryBar.tsx` & `src/components/FiscalSummaryBar.module.css` (create):**
  - Compact high-contrast bar at the top of `<main>` using `<cr-card variant="outlined" padding="md">`, `<cr-text>`, `<cr-badge>`, `<cr-button>`.
  - Displays:
    - Active UT in `Roboto Mono` (`UT vigente: Bs. 43,00`) and reactive `Desgravamen único` equivalent (`774 UT · Bs. 33.282,00`).
    - Official Gazette reference (`Gaceta Oficial N° 43.140 · Vigente desde 02/06/2025`, noting when the UT value has been customized).
    - Status badge: `"Parámetros personalizados"` (`variant="warning"`) when `isCustomized`, or `"Valores oficiales"` (`variant="mint"`) when default; plus `"Valores con error"` (`variant="danger"`) if `hasErrors` while drawer is closed.
    - `"Configurar parámetros"` outline button (opens the drawer) and quick `"Restaurar"` ghost button when `isCustomized || hasErrors`.
- **`src/components/FiscalParametersDrawer.tsx` & `src/components/FiscalParametersDrawer.module.css` (create):**
  - Imports `@carlosreyesdev/ui/drawer`, `@carlosreyesdev/ui/input`, `@carlosreyesdev/ui/button`, `@carlosreyesdev/ui/alert`, `@carlosreyesdev/ui/badge`, `@carlosreyesdev/ui/divider`, `@carlosreyesdev/ui/heading`, `@carlosreyesdev/ui/text`.
  - Controlled `<cr-drawer open={open} placement="right" heading="Parámetros fiscales" oncr-close={onClose}>` (keeps all workspace form inputs mounted and preserved).
  - Contains:
    1. **Legal Reference & Status Alerts:**
       - `<cr-alert variant="info" heading="Referencia oficial precargada">` showing `Bs. 43,00` (`Gaceta Oficial N° 43.140 · Providencia SNAT/2025/000048`, effective `02/06/2025`) with guidance to confirm whether SENIAT has published a newer UT.
       - Conditional `<cr-alert variant="danger" heading="Revisa los campos marcados">` when `hasErrors` is `true`, clarifying that invalid values are not applied to calculations.
       - Conditional `<cr-alert variant="warning" heading="Parámetros personalizados activos">` when `isCustomized && !hasErrors`.
    2. **Section 1 — Unidad Tributaria y umbrales de declaración:**
       - Responsive 2-column grid (1-column on mobile): `Ejercicio fiscal`, `Valor de la Unidad Tributaria (UT)`, `Umbral enriquecimiento neto obligatorio (UT)`, `Umbral ingresos brutos obligatorio (UT)`.
       - Each UT field displays its live `Bs` equivalent in the `hint` prop (computed via `utToBs` from `effectiveParameters.utValueBs`) and its inline `error` message when invalid.
    3. **Section 2 — Desgravámenes, topes de vivienda y rebajas:**
       - Responsive 2-column grid: `Desgravamen único (UT)`, `Tope intereses vivienda principal (UT)`, `Tope alquiler vivienda principal (UT)`, `Rebaja personal (UT)`, `Rebaja por carga familiar (UT)`.
       - Each field shows live `Bs` equivalent in `hint` and inline `error` when invalid.
    4. **Section 3 — Tarifa N° 1 (Art. 50 Ley de ISLR — 8 tramos):**
       - Responsive 8-bracket editor:
         - Displays `Tramo 1`..`Tramo 8`, read-only linked lower bound (`0 UT` for bracket 1; `> {prevUpper} UT` for brackets 2–8), editable `Hasta (UT)` (brackets 1–7; `"En adelante"` static indicator for bracket 8), editable `Tasa (%)`, and editable `Sustraendo (UT)`.
         - Desktop (`>= 640px`): structured hairline grid rows; mobile (`< 640px`): compact stacked bracket cards with `1px solid var(--cr-border)` and zero horizontal overflow at `>= 360px`.
         - Inline `error` prop on each `<cr-input>` surfaces disordered bounds, out-of-range rates, or negative subtrahends immediately.
    5. **Drawer Footer (`slot="footer"`):**
       - `<cr-button variant="outline" disabled={!isCustomized && !hasErrors} oncr-click={onRestoreDefaults}>Restaurar valores oficiales</cr-button>`
       - `<cr-button variant="primary" oncr-click={onClose}>Cerrar</cr-button>`
- **`src/components/WorkspacePlaceholder.tsx` (modify):**
  - Accept `parameters: FiscalParameters` and render a live reactive read-only overview of active fiscal figures (`UT`, `Desgravamen único` in `UT` & `Bs`, filing thresholds in `UT` & `Bs`, rebates in `UT` & `Bs`, and active Tarifa N° 1 rate range) until US-003/US-004 replace it with income and calculation panels. This proves end-to-end reactivity immediately in US-002 without waiting for US-003.
- **`src/app/App.tsx` (modify):**
  - Wire `useFiscalParameters()` and drawer `isDrawerOpen` state to `<AppHeader />`, `<FiscalSummaryBar />`, `<WorkspacePlaceholder />`, and `<FiscalParametersDrawer />`.

## Implementation Subtasks
- [x] T1: Create `src/domain/numeric.ts` with deterministic rounding (`roundTo`, `roundBs`, `roundUsd`, `roundUt`), safe `bsToUt` / `utToBs` conversions, `es-VE` locale number/integer parsers (`parseLocaleNumber`, `parseInteger`), and consistent formatters (`formatBs`, `formatUt`, `formatPercent`, `formatDraftNumber`).
- [x] T2: Create `src/domain/fiscal-parameters.ts` with official Venezuelan ISLR defaults (`OFFICIAL_FISCAL_PARAMETERS` with UT `Bs. 43,00` per G.O. N° 43.140 / SNAT/2025/000048, 8 Tarifa N° 1 brackets, `774 UT` single deduction, housing caps, rebates, filing thresholds), draft helpers (`toFiscalParametersDraft`, `updateDraftScalar`, `updateDraftBracketField`), dual-layer validator (`validateFiscalParametersDraft`), structural guard (`isValidFiscalParameters`), and customization detection (`isFiscalParametersCustomized`).
- [x] T3: Implement `src/hooks/useFiscalParameters.ts` exposing reactive `parameters`, `draft`, `errors`, `hasErrors`, `isCustomized`, `setScalarField`, `setBracketField`, `restoreDefaults`, and `loadParameters`.
- [x] T4: Inspect `node_modules/@carlosreyesdev/ui/custom-elements.json` for `<cr-drawer>`, `<cr-input>`, and `<cr-button>` APIs and update `src/types/cr-elements.d.ts` with typed props and `oncr-*` event handlers.
- [x] T5: Implement `src/components/FiscalSummaryBar.tsx` and `src/components/FiscalSummaryBar.module.css` showing active UT, Official Gazette reference, reactive Bs equivalent, custom-parameters indicator badge, and drawer/restore triggers.
- [x] T6: Implement `src/components/FiscalParametersDrawer.tsx` and `src/components/FiscalParametersDrawer.module.css` using `<cr-drawer>` with legal reference banner, scalar parameter groups with live Bs hints, responsive 8-bracket Tarifa N° 1 editor with inline validation errors, and footer restore/close actions.
- [x] T7: Wire `useFiscalParameters()` into `src/app/App.tsx`, update `src/app/constants.ts`, `src/components/AppHeader.tsx` (reactive fiscal year & custom indicator), and `src/components/WorkspacePlaceholder.tsx` (reactive active fiscal figures preview).
- [x] T8: Write unit tests in `src/domain/numeric.test.ts` and `src/domain/fiscal-parameters.test.ts` covering decimal precision, large `Bs` amounts, `es-VE` parsing/formatting, official defaults, linked bracket updates, disordered/invalid inputs, `NaN`/`Infinity` prevention, and customization detection.
- [x] T9: Write hook & component tests in `src/hooks/useFiscalParameters.test.ts` and `src/components/FiscalParametersDrawer.test.tsx` plus Playwright E2E tests in `e2e/fiscal-parameters.spec.ts` verifying all US-002 acceptance criteria across desktop (`1280px`) and mobile (`360px`) viewports.

## Verification Plan

### Automated Unit & Domain Tests (Vitest)
- `src/domain/numeric.test.ts`:
  - `roundTo` handles half-away-from-zero boundaries (`1.005 -> 1.01`), large `Bs` figures (`999_999_999.995 -> 1_000_000_000`), `-0 -> 0`, and non-finite inputs (`NaN`, `Infinity` -> `0`).
  - `bsToUt` and `utToBs` support decimal UT values (e.g., `43.5`, `0.4`) and large `Bs` values without floating-point artifacts, and return `0` when `utValueBs <= 0`.
  - `parseLocaleNumber` accepts `"43"`, `"43,50"`, `"43.50"`, `"1.500,25"` and rejects `""`, `"abc"`, `"1.2.3"`, `"12,3,4"`, `"Infinity"`.
  - `formatBs`, `formatUt`, `formatPercent`, and `formatDraftNumber` produce deterministic `es-VE` output.
- `src/domain/fiscal-parameters.test.ts`:
  - **AC1:** Verifies `OFFICIAL_FISCAL_PARAMETERS` preloads `utValueBs === 43`, `utReference` (`G.O. N° 43.140`, `2025-06-02`), all 8 Tarifa N° 1 brackets (`6%`..`34%`, subtrahends `0`..`875 UT`), `singleDeductionUt === 774`, `personalRebateUt === 10`, `dependentRebateUt === 10`, `mortgageInterestCapUt === 1000`, `rentCapUt === 800`, `filingThresholdNetUt === 1000`, `filingThresholdGrossUt === 1500`.
  - **AC2 & AC3:** Verifies `isFiscalParametersCustomized` returns `false` for defaults, `true` when any scalar or bracket field changes, and `false` after restoring defaults.
  - **AC4:** Verifies `validateFiscalParametersDraft` returns clear Spanish inline errors and preserves safe `effectiveParameters` (zero `NaN`/`Infinity`) for:
    - `utValueBs <= 0` (`"0"`, `"-5"`, `""`)
    - negative or `> 100` bracket rate (`"-1"`, `"101"`)
    - negative subtrahend, negative caps/rebates/thresholds
    - disordered bracket bounds (e.g., bracket 2 `upperBoundUt = 900` when bracket 1 `upperBoundUt = 1000`, or bracket 1 `upperBoundUt = 0`)
    - non-integer / out-of-range fiscal year.
  - Verifies atomic bracket fallback (when one bracket is invalid, `effectiveParameters.brackets` retains the last valid 8-bracket table).

### Automated Hook & Component Tests (Vitest + Testing Library)
- `src/hooks/useFiscalParameters.test.ts`:
  - Modifying valid `utValueBs` updates `parameters.utValueBs` immediately and flips `isCustomized` to `true`.
  - Entering an invalid `utValueBs` (`"0"`) sets `errors.fields.utValueBs`, keeps `parameters.utValueBs` at the last valid positive number, and never produces `NaN`/`Infinity`.
  - Calling `restoreDefaults()` resets all fields, clears all errors, and sets `isCustomized` to `false`.
- `src/components/FiscalParametersDrawer.test.tsx`:
  - Renders official UT Gazette reference and all preloaded parameter fields and 8 Tarifa N° 1 brackets.
  - Editing `utValueBs` fires reactive updates to `Bs` equivalents and displays `"Parámetros personalizados"`.
  - Entering invalid UT, rate `> 100%`, or disordered bracket bounds displays inline error messages without crashing or displaying `NaN`.
  - Clicking `"Restaurar valores oficiales"` resets all fields and clears the custom indicator.

### Automated Browser E2E Tests (Playwright against built `dist/`)
- `e2e/fiscal-parameters.spec.ts`:
  - **AC1:** Opens app, inspects fiscal summary bar and opens the `"Parámetros fiscales"` drawer; confirms `Bs. 43,00`, Official Gazette N° 43.140 (`02/06/2025`), all 8 Tarifa N° 1 brackets, `774 UT`, `10 UT` rebates, `1.000 UT` / `800 UT` caps, and `1.000 UT` / `1.500 UT` thresholds are preloaded.
  - **AC2:** Changes UT value to `"50"` (and tests decimal `"43,5"`), verifies immediate reactive update of displayed `Bs` equivalents (e.g., `774 UT -> Bs. 38.700,00`) and visible `"Parámetros personalizados"` badge in both the summary bar and header.
  - **AC3:** Clicks `"Restaurar valores oficiales"`, confirms UT returns to `Bs. 43,00`, `Bs` equivalents reset (`Bs. 33.282,00`), and `"Parámetros personalizados"` indicator clears.
  - **AC4:** Enters `0` for UT, `120` for a bracket rate, and a disordered upper bound (`800` on bracket 2 while bracket 1 ends at `1000`); confirms inline validation errors appear and zero `NaN`/`Infinity` text exists anywhere on the page.
  - **Responsive & State Preservation:** Verifies the drawer renders cleanly with zero horizontal overflow at `360x800` and `1280x800` viewports and closes cleanly via Escape or `"Cerrar"`.

### Validation Commands
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

### Manual Checks
- Open `pnpm preview` in both dark and light modes across desktop and `360px` mobile DevTools; verify drawer readability, focus trapping/restore on open/close, sharp `--cr-*` styling on bracket inputs, and Spanish copy clarity.

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
- **Domain modules:**
  - `src/domain/numeric.ts`: Implemented zero-dependency half-away-from-zero rounding (`roundTo`, `roundBs`, `roundUsd`, `roundUt`), finite/positive-guarded `bsToUt` and `utToBs`, unambiguous `es-VE` locale parsing (`parseLocaleNumber`, `parseInteger`), and deterministic formatters (`formatNumberEsVe`, `formatBs`, `formatUt`, `formatPercent`, `formatDraftNumber`).
  - `src/domain/fiscal-parameters.ts`: Defined deeply frozen `OFFICIAL_FISCAL_PARAMETERS` (UT `Bs. 43,00` per G.O. N° 43.140 / Providencia SNAT/2025/000048 effective `2025-06-02`, all 8 official Tarifa N° 1 brackets, `774 UT` single deduction, housing caps, rebates, filing thresholds), draft helpers with linked consecutive bracket bounds, dual-layer validation (`validateFiscalParametersDraft`) with atomic bracket fallback, runtime structural guard (`isValidFiscalParameters`), customization detector (`isFiscalParametersCustomized`), and ISO-to-`es-VE` date helper (`formatEffectiveDateEsVe`).
- **State hook & types:**
  - `src/hooks/useFiscalParameters.ts`: Managed atomic `{ parameters, draft, errors }` state with immediate reactive updates on valid edits, safe fallback on invalid inputs, `restoreDefaults()`, and `loadParameters()`.
  - `src/types/cr-elements.d.ts`: Added JSX intrinsic types and typed `oncr-*` custom event handlers for `<cr-button>`, `<cr-drawer>`, `<cr-input>`, and `<cr-stat>` verified against `node_modules/@carlosreyesdev/ui/custom-elements.json` and component `.d.ts` files.
- **UI & shell integration:**
  - `src/components/FiscalSummaryBar.tsx` + `.module.css`: Implemented compact top-of-`<main>` summary bar with active UT, reactive `Desgravamen único` in `UT` and `Bs`, Gazette reference, status badges (`Valores oficiales` / `Parámetros personalizados` / `Valores con error`), and drawer/restore triggers.
  - `src/components/FiscalParametersDrawer.tsx` + `.module.css`: Implemented controlled `<cr-drawer>` panel (`--cr-drawer-size: 720px`, `100vw` max on narrow screens) with official Gazette banner, live `Bs` hints on all UT inputs, responsive 8-bracket Tarifa N° 1 editor with inline errors, and footer restore/close buttons.
  - Updated `src/app/App.tsx`, `src/app/constants.ts`, `src/components/AppHeader.tsx`, `src/components/WorkspacePlaceholder.tsx`, and `src/styles/layout.module.css` to wire reactive fiscal parameters into `<AppHeader />`, `<FiscalSummaryBar />`, and `<WorkspacePlaceholder />` (`<cr-stat>` reactive overview).
- **Tests & checks executed:**
  - Added `src/domain/numeric.test.ts`, `src/domain/fiscal-parameters.test.ts`, `src/hooks/useFiscalParameters.test.ts`, `src/components/FiscalParametersDrawer.test.tsx`, and `e2e/fiscal-parameters.spec.ts`.
  - `pnpm typecheck` — passed (0 errors).
  - `pnpm lint` — passed (32 files checked, 0 issues).
  - `pnpm test` — passed (6 test files, 37 tests).
  - `pnpm build` — passed (`tsc -b && vite build`).
  - `pnpm test:e2e` — passed (11 Playwright tests in Chromium across `app-shell.spec.ts` and `fiscal-parameters.spec.ts`).
- **Notes / minor deviations:**
  - Moved `<main id="main-content">` ownership from `WorkspacePlaceholder.tsx` to `App.tsx` so `<FiscalSummaryBar />` and `<WorkspacePlaceholder />` live together inside the single `<main>` landmark.

## Verification Log
- **Date:** 2026-12-01
- **Verdict:** PASS (`done`)
- **Automated Checks:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — PASS (0 errors)
  - `pnpm lint` (`biome check .`) — PASS (32 files checked, 0 issues)
  - `pnpm test` (`vitest run`) — PASS (6 test files, 37 tests passed)
  - `pnpm build` (`tsc -b && vite build`) — PASS (clean production bundle in `dist/`)
  - `pnpm test:e2e` (`playwright test`) — PASS (11/11 Chromium tests passed across `app-shell.spec.ts` and `fiscal-parameters.spec.ts`)
- **Additional Runtime & Architectural Audit:**
  - Verified pure domain boundary in `src/domain/` (zero React, DOM, `window`, `localStorage`, or `fetch` imports).
  - Verified zero hardcoded colors in CSS modules and 100% valid `--cr-*` design tokens against `node_modules/@carlosreyesdev/ui/dist/tokens.css`.
  - Verified in headless Chromium at `360x800` in both `dark` and `light` themes: zero horizontal overflow on document, drawer panel, and drawer body (`scrollWidth === clientWidth === 359`), and clean focus restoration back to `CR-BUTTON` on `Escape`.
- **Findings:**
  - **Blocker:** None.
  - **Major:** None.
  - **Minor:**
    1. `src/components/FiscalParametersDrawer.tsx`: `inputMode` attributes set on `<cr-input>` hosts are not forwarded to the inner Shadow DOM `<input>` because `@carlosreyesdev/ui` `CrInput` does not currently expose an `inputMode` property (harmless; mobile numeric keyboard ergonomics can be revisited in US-009 or an upstream library update).
    2. `e2e/fiscal-parameters.spec.ts`: Mobile overflow assertion checks `document.documentElement.scrollWidth`; adding an explicit check for `.body` inside `<cr-drawer>`'s ShadowRoot would tighten regression detection (manually confirmed `359 <= 359` in this verification).
