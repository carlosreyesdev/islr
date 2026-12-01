---
id: US-003
title: Income entry in Bs and USD with date-based BCV exchange rate conversion
epic: Tax Engine & BCV Conversion
status: done
priority: high
depends_on: [US-002]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-003: Income entry in Bs and USD with date-based BCV exchange rate conversion

## User Story
As an individual in Venezuela earning income in Bolívares (`Bs`) and/or `USD` throughout the year, I want to enter my income in either currency and have the system automatically convert it to `Bs` using the official BCV exchange rate for the income's date (while letting me adjust the rate manually), so that my taxable base accurately reflects the pertinent exchange rate for each transaction.

## Scope
- **In scope:**
  - Flexible income entry supporting both:
    - Quick annual lump-sum entry (in `Bs` or `USD` with configurable BCV rate).
    - Itemized income entries (e.g., monthly salaries, bonuses, professional fees) where each entry includes an optional description, income date (defaulting to today when inserted), amount, and currency (`Bs` or `USD`).
  - Automatic lookup/suggestion of the official BCV exchange rate corresponding to the entry's date (or insertion date) whenever client-side connectivity and rate data are available.
  - Manual per-entry exchange rate override and a configurable global reference BCV rate (also used for reference USD equivalents of consolidated totals).
  - Clear indicator showing the rate source and effective date per entry (e.g., "Official BCV — YYYY-MM-DD" vs. "Manual rate").
  - Live reactive consolidation of annual total income in `Bs`, equivalent `UT` (using the active UT from US-002), and reference `USD`.
  - Add, edit, duplicate, and delete operations for income entries.
- **Out of scope:**
  - Bulk import from bank statements or direct integration with banks/SENIAT portals.
  - Currencies other than `Bs` and `USD` (e.g., EUR or crypto) in this version.

## Acceptance Criteria
- [x] Given a user adding a `USD` income entry with a specific date (or the default current date), when the entry is created or its date changes, then the system fetches and applies the pertinent official BCV rate for that date (when online and available) and computes its exact equivalent in `Bs`.
- [x] Given an entry with an auto-suggested BCV rate, when the user manually edits the exchange rate field, then the entry immediately recalculates its `Bs` amount using the custom rate and clearly indicates a manual override (with an option to revert to the suggested BCV rate).
- [x] Given an entry recorded directly in `Bs`, when included in the annual total, then its `Bs` value is preserved without conversion rounding distortion and contributes directly to the total in `Bs` and `UT`.
- [x] Given an offline browser or a BCV rate lookup failure/unavailable date (e.g., weekend, holiday, or future date), when the user enters or modifies a `USD` amount, then the app discreetly informs the user (falling back to the nearest prior business-day rate or configurable reference rate) and lets them edit the rate manually without blocking calculation.
- [x] Given multiple mixed `Bs` and `USD` entries, when the user adds, updates, duplicates, or removes any entry, then consolidated totals (`Bs`, `UT`, and reference `USD`) update reactively in real time.

## Edge Cases & Constraints
- Official BCV rates are published for Venezuelan banking business days; when a user selects a weekend or holiday, the UI must clearly indicate which rate date was applied (e.g., previous business day / effective value date) and allow manual override.
- Negative, empty, or non-numeric amounts and out-of-range dates must display clear validation feedback without breaking totals.
- Because the app is purely static frontend (GitHub Pages), BCV rate lookups must operate directly from the browser with reasonable local caching to avoid redundant requests and degrade gracefully offline.

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State](../decisions/ADR-004-financial-arithmetic-and-fiscal-parameters-state.md)
- [ADR-005: Client-Side BCV Exchange Rate Lookup, Caching, and Dual-Mode Income State](../decisions/ADR-005-bcv-exchange-rate-client-and-income-model.md)
- [Architecture Overview](../ARCHITECTURE.md)

### Domain Modules & Data Contracts (`src/domain/`)

1. **`src/domain/numeric.ts` (modify — backward-compatible additions):**
   - `roundRate(value: number): number`: `roundTo(value, 4)` (official BCV USD/Bs rates carry 4 decimal places).
   - `usdToBs(amountUsd: number, rateBsPerUsd: number): number`: Guards `!Number.isFinite(...) || rateBsPerUsd <= 0` (returns `0`), returns `roundBs(amountUsd * roundRate(rateBsPerUsd))`.
   - `bsToUsd(amountBs: number, rateBsPerUsd: number): number | null`: Returns `null` when `!Number.isFinite(amountBs) || !Number.isFinite(rateBsPerUsd) || rateBsPerUsd <= 0`; otherwise returns `roundUsd(amountBs / rateBsPerUsd)`.
   - `formatUsd(value: number): string`: Explicit `'USD '` prefix + `formatNumberEsVe(roundUsd(value), { minDecimals: 2, maxDecimals: 2 })` (e.g., `"USD 1.250,00"`).
   - `formatRate(value: number): string`: Explicit `'Bs. '` prefix + `formatNumberEsVe(roundRate(value), { minDecimals: 2, maxDecimals: 4 })` (e.g., `"Bs. 930,0032"` or `"Bs. 43,00"`).

2. **`src/domain/bcv-rates.ts` (create — pure, zero browser globals):**
   - Data structures:
     ```ts
     export type IsoDateString = string; // YYYY-MM-DD
     export type BcvProviderId = 'bcv-today' | 'dolarapi';

     export interface BcvRatePoint {
       /** Official BCV validity / value date (Fecha Valor), YYYY-MM-DD */
       date: IsoDateString;
       /** Official USD/Bs exchange rate rounded to 4 decimals (> 0) */
       rateBs: number;
     }

     export interface BcvRateSeries {
       provider: BcvProviderId;
       fetchedAt: string; // ISO-8601 UTC timestamp
       /** Strictly ascending unique effective dates */
       points: readonly BcvRatePoint[];
     }

     export type BcvLookupStatus =
       | 'exact'
       | 'prior-business-day'
       | 'latest-fallback'
       | 'before-history'
       | 'unavailable';

     export interface BcvDateLookupResult {
       status: BcvLookupStatus;
       requestedDate: IsoDateString;
       effectiveDate: IsoDateString | null;
       rateBs: number | null;
     }
     ```
   - Pure exports:
     - `MIN_VALID_YEAR = 1995`, `MAX_VALID_YEAR = 2100`.
     - `isValidIsoDate(value: string): boolean`: Validates `YYYY-MM-DD` syntax, year bounds `[1995, 2100]`, and real Gregorian calendar validity (rejects `"2026-02-30"`, `"2026-13-01"`, etc. via UTC `Date` round-trip).
     - `formatDateEsVe(isoDate: IsoDateString): string`: Formats `"YYYY-MM-DD"` -> `"DD/MM/YYYY"` (returns input unchanged if invalid).
     - `getCaracasTodayIsoDate(now?: Date): IsoDateString`: Uses `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' })` so default dates match Venezuelan banking calendar days regardless of device timezone.
     - `normalizeBcvTodayPayload(raw: unknown): BcvRatePoint[]`: Validates array from `https://bcv.today/api/v1/history.json`, resolves `effective_date ?? date`, keeps finite positive `USD` values (`roundRate`), deduplicates by effective date, and sorts ascending.
     - `normalizeDolarApiPayload(raw: unknown): BcvRatePoint[]`: Validates array from `https://ve.dolarapi.com/v1/historicos/dolares/oficial`, keeps valid `fecha` and finite positive `promedio` (`roundRate`), deduplicates, and sorts ascending.
     - `lookupBcvRateForDate(series: BcvRateSeries | null, requestedDate: IsoDateString): BcvDateLookupResult`:
       - Invalid date or empty/null series -> `status: 'unavailable'`.
       - `requestedDate < first.date` -> `status: 'before-history'`.
       - `requestedDate > last.date` -> `status: 'latest-fallback'` returning `last.date` and `last.rateBs`.
       - Binary search for greatest `points[i].date <= requestedDate`:
         - Exact match -> `status: 'exact'`.
         - Prior business day (weekend or Venezuelan banking holiday) -> `status: 'prior-business-day'` returning `points[i].date` and `points[i].rateBs`.
     - `getLatestBcvRate(series: BcvRateSeries | null): BcvRatePoint | null`.

3. **`src/domain/income.ts` (create — pure, imports only `./numeric`, `./bcv-rates`, `./fiscal-parameters`):**
   - Data structures (all draft types strictly JSON-serializable plain primitives for `US-007` and `US-008`):
     ```ts
     export type CurrencyCode = 'Bs' | 'USD';
     export type IncomeEntryMode = 'lump-sum' | 'itemized';

     export type AppliedRateSource =
       | 'not-applicable'         // Direct Bs entry — zero currency conversion
       | 'bcv-official'           // Exact official BCV business-day match
       | 'bcv-prior-business-day' // Weekend/holiday carried forward from prior BCV day
       | 'bcv-latest-fallback'    // Future date falling back to latest published BCV rate
       | 'reference-fallback'     // Offline or pre-history date using global reference rate
       | 'manual'                 // Explicit user override
       | 'missing';               // USD entry with no valid BCV, manual, or reference rate

     export interface GlobalReferenceRateState {
       rateDraft: string;
       isManualOverride: boolean;
       lastValidRateBs: number | null;
     }

     export interface IncomeEntryDraft {
       id: string;
       description: string;
       date: IsoDateString;
       currency: CurrencyCode;
       amountDraft: string;
       rateDraft: string;
       isManualRate: boolean;
       lastValidManualRateBs: number | null;
     }

     export interface LumpSumIncomeDraft {
       currency: CurrencyCode;
       date: IsoDateString;
       amountDraft: string;
       rateDraft: string;
       isManualRate: boolean;
       lastValidManualRateBs: number | null;
     }

     export interface IncomeStateDraft {
       mode: IncomeEntryMode;
       globalReferenceRate: GlobalReferenceRateState;
       lumpSum: LumpSumIncomeDraft;
       entries: IncomeEntryDraft[];
     }

     export interface IncomeEntryErrors {
       date?: string;
       amount?: string;
       rate?: string;
     }

     export interface ResolvedIncomeEntry {
       id: string;
       description: string;
       date: IsoDateString;
       currency: CurrencyCode;
       originalAmount: number;
       effectiveRateBs: number | null;
       rateEffectiveDate: IsoDateString | null;
       suggestedBcvRateBs: number | null;
       suggestedBcvEffectiveDate: IsoDateString | null;
       rateSource: AppliedRateSource;
       amountBs: number;
       amountUt: number;
       errors: IncomeEntryErrors;
       isValid: boolean;
     }

     export interface ConsolidatedIncomeSummary {
       mode: IncomeEntryMode;
       activeEntries: readonly ResolvedIncomeEntry[];
       totalIncomeBs: number;
       totalIncomeUt: number;
       referenceTotalUsd: number | null;
       globalReferenceRateBs: number | null;
       globalReferenceRateSource: 'bcv-official' | 'manual' | 'missing';
       globalReferenceRateDate: IsoDateString | null;
       globalReferenceRateError?: string;
       validEntryCount: number;
       invalidEntryCount: number;
       hasErrors: boolean;
       totalDirectBsEntriesBs: number;
       totalConvertedUsdEntriesBs: number;
       totalOriginalUsdAmount: number;
     }
     ```
   - Pure exports & rules:
     - `createInitialIncomeState(today?: IsoDateString): IncomeStateDraft`: Initializes `mode: 'lump-sum'`, default Caracas today date, empty `lumpSum.amountDraft`, empty `entries: []`, and auto-synced `globalReferenceRate`.
     - `createIncomeEntryDraft(options: { id: string; date: IsoDateString; currency?: CurrencyCode; description?: string }): IncomeEntryDraft`: Defaults `currency: 'USD'`, `isManualRate: false`, empty `amountDraft`/`rateDraft`.
     - `resolveGlobalReferenceRate(state: GlobalReferenceRateState, bcvSeries: BcvRateSeries | null)`:
       - When `isManualOverride` is `true`, validates `parseLocaleNumber(rateDraft) > 0`; if invalid, returns Spanish error `"La tasa de referencia debe ser mayor a 0."` and safely falls back to `lastValidRateBs ?? latestBcv?.rateBs ?? null`.
       - When `isManualOverride` is `false`, uses `getLatestBcvRate(bcvSeries)` if available (`source: 'bcv-official'`), else `lastValidRateBs` or `null` (`source: 'missing'`).
     - `resolveIncomeEntry(entry, context: { bcvSeries: BcvRateSeries | null; utValueBs: number; globalReferenceRateBs: number | null; globalReferenceRateDate: IsoDateString | null; allowEmptyAmount?: boolean }): ResolvedIncomeEntry`:
       - **Date validation:** When `currency === 'USD'` or date is non-empty, verifies `isValidIsoDate(entry.date)`; invalid/out-of-range dates attach `errors.date = 'Ingresa una fecha válida entre 1995 y 2100.'` without throwing.
       - **Amount validation:**
         - Empty string: if `allowEmptyAmount` is `true`, treated as `0` with no error; otherwise attaches `errors.amount = 'Ingresa un monto.'` and contributes `0`.
         - Non-numeric: attaches `errors.amount = 'Ingresa un monto numérico válido.'` and contributes `0`.
         - Negative (`< 0`): attaches `errors.amount = 'El monto no puede ser negativo.'` and contributes `0`.
       - **`currency === 'Bs'`:** Preserves exact `amountBs = roundBs(validAmount)` with zero USD conversion (`rateSource: 'not-applicable'`, `effectiveRateBs: null`), computes `amountUt = bsToUt(amountBs, utValueBs)`.
       - **`currency === 'USD'`:**
         - Always runs `lookupBcvRateForDate(bcvSeries, entry.date)` when date is valid to populate `suggestedBcvRateBs` and `suggestedBcvEffectiveDate` (enabling `"Revertir a BCV"` whenever overridden).
         - If `entry.isManualRate`: validates `rateDraft > 0`; if valid, uses `roundRate(parsed)` with `rateSource: 'manual'`; if invalid, attaches `errors.rate = 'La tasa de cambio debe ser mayor a 0.'` and falls back to `lastValidManualRateBs ?? suggestedBcvRateBs ?? globalReferenceRateBs ?? null` (never `NaN`/`Infinity`).
         - If automatic: maps lookup `'exact' -> 'bcv-official'`, `'prior-business-day' -> 'bcv-prior-business-day'`, `'latest-fallback' -> 'bcv-latest-fallback'`; on `'before-history'` or `'unavailable'`, falls back to `globalReferenceRateBs` (`rateSource: 'reference-fallback'`) or `null` (`rateSource: 'missing'` with `errors.rate = 'Sin tasa BCV disponible. Ingresa una tasa manual.'`).
         - Computes `amountBs = effectiveRateBs ? usdToBs(validAmount, effectiveRateBs) : 0` and `amountUt = bsToUt(amountBs, utValueBs)`.
     - `consolidateIncome(state: IncomeStateDraft, bcvSeries: BcvRateSeries | null, fiscalParameters: FiscalParameters, options?: { allowEmptyLumpSum?: boolean }): ConsolidatedIncomeSummary`:
       - Resolves `globalReferenceRate` first, then resolves only the active mode (`lumpSum` as a single virtual entry when `mode === 'lump-sum'`, or `entries` when `mode === 'itemized'`).
       - Sums `totalIncomeBs = roundBs(...)`, computes `totalIncomeUt = bsToUt(totalIncomeBs, fiscalParameters.utValueBs)`, and `referenceTotalUsd = bsToUsd(totalIncomeBs, globalReferenceRateBs)`.
       - Guarantees zero `NaN` or `Infinity` across every numeric output field.

### Client-Side BCV Service (`src/services/bcv-rates.ts`)
- Storage & HTTP constants:
  - `BCV_CACHE_STORAGE_KEY = 'islr:bcv-rates-v1'`
  - `BCV_CACHE_TTL_MS = 6 * 60 * 60 * 1000` (6 hours)
  - `BCV_FETCH_TIMEOUT_MS = 8000`
  - `BCV_TODAY_HISTORY_URL = 'https://bcv.today/api/v1/history.json'`
  - `DOLARAPI_HISTORY_URL = 'https://ve.dolarapi.com/v1/historicos/dolares/oficial'`
- Compact cache representation (`schemaVersion: 1`, `points: [IsoDateString, number][]` — < 25 KB in `localStorage`).
- Exports:
  - `readCachedBcvSeries(storage?)`: Guarded with `try/catch`; validates schema and discards corrupted data safely.
  - `writeCachedBcvSeries(series, storage?)`: Guarded with `try/catch`; returns `boolean` and silently degrades on `QuotaExceededError` or disabled storage.
  - `isBcvSeriesFresh(series, nowMs?, ttlMs?)`: Checks `fetchedAt` age against TTL.
  - `fetchBcvRateSeries({ fetchFn?, signal?, timeoutMs? })`: Attempts `bcv.today` first, automatically failing over to `ve.dolarapi.com` on network/timeout/HTTP/parse errors. Uses `AbortController` per request and respects external `signal`.
  - `loadBcvRateSeries({ forceRefresh?, storage?, fetchFn?, signal?, nowMs? })`:
    1. Returns fresh cache immediately (`origin: 'cache-fresh'`, zero network traffic) unless `forceRefresh` is `true`.
    2. Otherwise fetches live series, updates cache, and returns `origin: 'network'`.
    3. On fetch failure, returns stale cache if present (`origin: 'cache-stale'` with discreet Spanish notice) or `{ series: null, origin: 'unavailable', errorMessage }`.

### React Hooks (`src/hooks/`)
1. **`src/hooks/useBcvRates.ts` (create):**
   - Loads BCV series on mount with `AbortController` cleanup.
   - Exposes `{ series, status: 'loading' | 'ready' | 'stale' | 'offline', latestRate, noticeMessage, refresh }`.
   - Never blocks editing while loading or offline.
2. **`src/hooks/useIncomeEntries.ts` (create):**
   - Manages `IncomeStateDraft`, `isLumpSumTouched`, and memoized `ConsolidatedIncomeSummary` computed reactively from `(draft, bcvSeries, fiscalParameters)`.
   - Exposes:
     - `state`, `summary`
     - `setMode(mode)`: Switches active mode while preserving both `lumpSum` and `entries` drafts; when entering `'itemized'` with an empty list, seeds 1 ready-to-edit entry dated to Caracas today (`currency: state.lumpSum.currency`).
     - `setGlobalReferenceRate(rawValue)` / `revertGlobalReferenceRate()`
     - `updateLumpSum(patch)` / `revertLumpSumRate()`
     - `addEntry(initial?)`: Appends a new entry dated to Caracas today (`crypto.randomUUID?.() ?? fallback`).
     - `updateEntry(id, patch)`: Updates description/date/currency/amount/rate; editing `rateDraft` sets `isManualRate: true`; changing `date` while `isManualRate === false` immediately updates the displayed BCV rate.
     - `revertEntryRateToBcv(id)`: Clears manual override (`isManualRate: false`, `rateDraft: ''`) so the entry immediately reverts to the official BCV rate for its date.
     - `duplicateEntry(id)`: Clones the target entry with a fresh `id` directly beneath it.
     - `removeEntry(id)`: Removes the target entry cleanly.
     - `loadIncomeState(next)` / `resetIncomeState()`: Clean hydration/reset hooks for `US-007` and `US-008`.

### UI Components & Shell Integration
> **Component API verification rule:** Before implementing, verify exact props, JS-only properties (`options` on `<cr-segmented-control>`), slots, `::part()` hooks, and `cr-*` event payloads (`cr-change`, `cr-input`, `cr-click`) for `<cr-segmented-control>`, `<cr-input>`, `<cr-stat>`, `<cr-empty-state>`, `<cr-spinner>`, `<cr-badge>`, `<cr-alert>`, `<cr-button>`, and `<cr-icon-button>` against `node_modules/@carlosreyesdev/ui/custom-elements.json` and extend `src/types/cr-elements.d.ts` accordingly. If `<cr-input>` does not expose `type="date"`, render a native `<input type="date">` wrapped with matching `--cr-*` label/hint/error tokens so browser date pickers work seamlessly on desktop and mobile.

- **`src/types/cr-elements.d.ts` (modify):** Add JSX declarations and event handlers for `<cr-segmented-control>`, `<cr-stat>`, `<cr-empty-state>`, `<cr-spinner>`, and any new attributes/events verified in `custom-elements.json`.
- **`src/components/BcvReferenceBar.tsx` & `BcvReferenceBar.module.css` (create):**
  - Compact hairline panel showing BCV sync status (`"BCV oficial · DD/MM/AAAA"`, loading `<cr-spinner>`, `"Caché local"`, or `"Sin conexión BCV"`), editable **Tasa BCV de referencia (Bs/USD)** `<cr-input>`, conditional `"Usar BCV vigente"` ghost button when manually overridden, and refresh `<cr-icon-button label="Actualizar tasa BCV">`.
  - Renders a discreet `<cr-alert variant="warning">` whenever `status === 'offline' || status === 'stale'` explaining the fallback behavior without blocking manual entry.
- **`src/components/IncomeTotalsCard.tsx` & `IncomeTotalsCard.module.css` (create):**
  - Responsive 3-column KPI grid (1-column on mobile `< 640px`) using `<cr-stat>`:
    1. **Ingresos anuales (Bs):** `formatBs(summary.totalIncomeBs)`
    2. **Equivalente en UT:** `formatUt(summary.totalIncomeUt, { maxDecimals: 2 })` (noting active UT from US-002)
    3. **Equivalente referencial (USD):** `summary.referenceTotalUsd !== null ? formatUsd(summary.referenceTotalUsd) : '—'` (noting global reference rate)
  - Optional concise monospace summary line in itemized mode showing count of entries, direct `Bs` subtotal, and converted `USD` subtotal.
- **`src/components/IncomeEntryRow.tsx` & `IncomeEntryRow.module.css` (create):**
  - Sharp `0px` hairline card (`1px solid var(--cr-border)`) for each itemized entry:
    - Optional description (`<cr-input label="Descripción (opcional)" placeholder="Ej. Salario marzo, honorarios">`),
    - Income date (`Fecha`, defaults to today in `America/Caracas`),
    - Currency toggle (`Bs` | `USD` via `<cr-segmented-control>`),
    - Amount (`Monto` with inline validation error),
    - Conditional `USD` conversion row: editable exchange rate (`Tasa Bs/USD` prefilled with the effective BCV rate), explicit source `<cr-badge>` (`"BCV oficial · DD/MM/AAAA"`, `"BCV día hábil anterior · DD/MM/AAAA"`, `"BCV más reciente · DD/MM/AAAA"`, `"Tasa de referencia"`, `"Tasa manual"`, or `"Tasa requerida"`), and one-click `"Revertir a BCV"` ghost button whenever `isManualRate && suggestedBcvRateBs !== null`,
    - Live monospace contribution readout (`Bs. X.XXX,XX` · `XX,XX UT`; notes `"Sin conversión (monto directo en Bs)"` for `Bs` rows),
    - Accessible duplicate (`"Duplicar ingreso"`) and delete (`"Eliminar ingreso"`) `<cr-icon-button>` actions.
- **`src/components/IncomeSection.tsx` & `IncomeSection.module.css` (create):**
  - Section header with `<cr-heading level={2}>Ingresos del ejercicio</cr-heading>` and `<cr-segmented-control>` switching between `"Monto anual"` (`lump-sum`) and `"Ingresos detallados"` (`itemized`).
  - Embeds `<BcvReferenceBar />`, mode-specific entry surface (quick lump-sum card or itemized toolbar + `<IncomeEntryRow />` list / `<cr-empty-state>`), and `<IncomeTotalsCard />`.
- **`src/app/App.tsx` (modify):**
  - Wires `useBcvRates()` and `useIncomeEntries(bcv.series, fiscal.parameters)` alongside `useFiscalParameters()`.
  - Renders `<IncomeSection />` directly below `<FiscalSummaryBar />`, keeping fiscal parameter edits in `<FiscalParametersDrawer />` reactively synchronized with all `UT` totals without resetting income inputs.

## Implementation Subtasks
- [x] T1: Extend `src/domain/numeric.ts` with `roundRate`, `usdToBs`, `bsToUsd`, `formatUsd`, and `formatRate` (preserving all US-002 helpers and finite guards).
- [x] T2: Create `src/domain/bcv-rates.ts` with ISO date validation, `formatDateEsVe`, `getCaracasTodayIsoDate`, payload normalizers (`normalizeBcvTodayPayload`, `normalizeDolarApiPayload`), binary-search `lookupBcvRateForDate` (handling exact, prior business day, latest fallback, before-history, unavailable), and `getLatestBcvRate`.
- [x] T3: Create `src/services/bcv-rates.ts` implementing dual-provider HTTP fetching (`bcv.today` primary -> `ve.dolarapi.com` fallback, 8 s `AbortController` timeout), compact `localStorage` caching (`islr:bcv-rates-v1`, 6 h TTL), and `loadBcvRateSeries` with stale-cache and offline fallback.
- [x] T4: Create `src/domain/income.ts` with serializable `IncomeStateDraft`, `resolveGlobalReferenceRate`, `resolveIncomeEntry` (exact `Bs` preservation, date-based BCV lookup, manual override + revert metadata, inline validation errors), and `consolidateIncome` (`Bs`, `UT`, reference `USD`).
- [x] T5: Implement `src/hooks/useBcvRates.ts` and `src/hooks/useIncomeEntries.ts` managing BCV loading/refresh lifecycle, dual-mode switching without data loss, entry CRUD + duplicate + revert-to-BCV, and memoized reactive consolidation.
- [x] T6: Verify `@carlosreyesdev/ui` APIs in `node_modules/@carlosreyesdev/ui/custom-elements.json` for `<cr-segmented-control>`, `<cr-stat>`, `<cr-empty-state>`, `<cr-spinner>`, and `<cr-input>` (`type="date"` support), and update `src/types/cr-elements.d.ts`.
- [x] T7: Build `src/components/BcvReferenceBar.tsx` (+ CSS Module) and `src/components/IncomeTotalsCard.tsx` (+ CSS Module).
- [x] T8: Build `src/components/IncomeEntryRow.tsx` (+ CSS Module) and `src/components/IncomeSection.tsx` (+ CSS Module) covering both Quick Lump-Sum and Itemized modes with responsive layout (`>= 360px`).
- [x] T9: Wire `useBcvRates` and `useIncomeEntries` into `src/app/App.tsx`, connecting `<IncomeSection />` with active `FiscalParameters` from US-002.
- [x] T10: Write unit tests in `src/domain/numeric.test.ts` (additions), `src/domain/bcv-rates.test.ts`, `src/services/bcv-rates.test.ts`, and `src/domain/income.test.ts`.
- [x] T11: Write hook, component, and E2E tests in `src/hooks/useIncomeEntries.test.ts`, `src/components/IncomeSection.test.tsx`, and `e2e/income-bcv.spec.ts` (using deterministic Playwright `page.route` mocking for BCV API success, failover, weekend dates, and offline mode).

## Verification Plan

### Automated Unit & Service Tests (Vitest)
- `src/domain/numeric.test.ts`:
  - Verifies `roundRate` (4 decimals, half-away-from-zero), `usdToBs`, `bsToUsd` (returns `null` on `<= 0` or non-finite rate), `formatUsd` (`"USD 1.250,00"`), and `formatRate` (`"Bs. 930,0032"`).
- `src/domain/bcv-rates.test.ts`:
  - Validates `isValidIsoDate` (accepts leap day `"2024-02-29"`, rejects `"2026-02-30"`, `"1990-01-01"`, `"2105-01-01"`, malformed strings).
  - Validates `normalizeBcvTodayPayload` (uses `effective_date`, deduplicates weekend carry-forwards, sorts ascending, skips malformed/non-positive entries) and `normalizeDolarApiPayload`.
  - Validates `lookupBcvRateForDate` across all 5 statuses:
    - exact business day -> `'exact'`,
    - Saturday/Sunday or holiday gap -> `'prior-business-day'` with Friday's `effectiveDate`,
    - future date beyond series tail -> `'latest-fallback'`,
    - date earlier than series head -> `'before-history'`,
    - null/empty series or invalid date -> `'unavailable'`.
- `src/services/bcv-rates.test.ts`:
  - Returns fresh cache without invoking `fetch`.
  - Fetches `bcv.today` on cache miss and writes compact `schemaVersion: 1` tuple payload to `localStorage`.
  - Automatically fails over to `ve.dolarapi.com` when `bcv.today` rejects, times out, or returns HTTP 500 / malformed JSON.
  - Returns stale cache (`origin: 'cache-stale'`) when both providers fail and stale cache exists; returns `origin: 'unavailable'` when both fail with empty cache.
  - Survives throwing `localStorage` (`QuotaExceededError` / disabled storage) without uncaught exceptions.
- `src/domain/income.test.ts`:
  - **AC1:** USD entry on a business day resolves exact official BCV rate (`rateSource: 'bcv-official'`) and computes `roundBs(amount * rate)`.
  - **AC2:** Editing an entry's rate switches `rateSource` to `'manual'`, recalculates `amountBs` immediately, and preserves `suggestedBcvRateBs` / `suggestedBcvEffectiveDate` for one-click revert.
  - **AC3:** Direct `Bs` entry preserves exact entered `Bs` amount (`12345.67 -> 12345.67`, zero conversion distortion) and computes `amountUt` from active `utValueBs`.
  - **AC4:** Weekend/holiday resolves `'bcv-prior-business-day'` with prior effective date; future date resolves `'bcv-latest-fallback'`; offline/unavailable falls back to `globalReferenceRateBs` (`'reference-fallback'`) or flags `'missing'` with non-blocking error.
  - **AC5:** Mixed `Bs` + `USD` itemized entries consolidate accurately into `totalIncomeBs`, `totalIncomeUt`, and `referenceTotalUsd`; switching between `'lump-sum'` and `'itemized'` only sums the active mode without double-counting.
  - **Edge cases:** Negative, empty, non-numeric amounts, invalid rates (`0`, `"-10"`), and out-of-range dates emit clear Spanish inline errors while totals stay finite (zero `NaN`/`Infinity`).

### Automated Hook & Component Tests (Vitest + Testing Library)
- `src/hooks/useIncomeEntries.test.ts`:
  - Verifies adding, updating, duplicating, removing entries, changing dates to trigger new BCV rate resolution, manual rate override + `revertEntryRateToBcv`, mode switching preserving drafts, and reactive `UT` recalculation when `FiscalParameters.utValueBs` changes.
- `src/components/IncomeSection.test.tsx`:
  - Renders Quick Lump-Sum and Itemized modes, rate source badges (`"BCV oficial"`, `"BCV día hábil anterior"`, `"Tasa manual"`), `"Revertir a BCV"` action, inline validation feedback, and live consolidated KPIs.

### Automated Browser E2E Tests (Playwright against built `dist/`)
- `e2e/income-bcv.spec.ts` (intercepts `bcv.today` and `ve.dolarapi.com` via `page.route` for 100% deterministic CI runs):
  - **AC1:** Switches to `"Ingresos detallados"`, enters a `USD` entry with a business-day date, verifies the mocked official BCV rate applies automatically with `"BCV oficial · DD/MM/AAAA"` badge and accurate `Bs` equivalent; changes the date to another business day and confirms the rate and `Bs` amount update immediately.
  - **AC2:** Manually edits the entry's exchange rate, confirms `"Tasa manual"` badge and immediate `Bs` recalculation, then clicks `"Revertir a BCV"` and confirms reversion to the official rate.
  - **AC3:** Adds a direct `Bs` entry (e.g., `15.432,75 Bs`), verifies exact `Bs` preservation and direct contribution to `Bs` and `UT` totals.
  - **AC4:** Selects a weekend date and confirms `"BCV día hábil anterior"` with Friday's effective date; simulates both APIs failing (offline) and verifies discreet non-blocking notice + manual rate entry works without blocking totals; tests primary failover (`bcv.today` 500 -> `ve.dolarapi.com` 200).
  - **AC5:** Duplicates and deletes entries in a mixed `Bs`/`USD` list and verifies consolidated `Bs`, `UT`, and reference `USD` KPIs update reactively; also modifies UT in `<FiscalParametersDrawer />` (US-002 integration) and confirms `UT` totals update live without clearing entries.
  - **Responsive:** Verifies zero horizontal overflow at `360x800` and `1280x800` viewports in both dark and light themes.

### Validation Commands
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

### Manual Checks
- Run `pnpm dev` online and verify live fetch against `bcv.today` (and test blocking `bcv.today` in browser DevTools Network tab to confirm seamless failover to `ve.dolarapi.com`).
- Toggle DevTools Network -> Offline after initial load and confirm instant date lookups from `localStorage` cache (`islr:bcv-rates-v1`), then clear `localStorage` while offline to verify clean manual-rate fallback.
- Check mobile ergonomics (`360px` width) for date inputs, currency toggles, rate badges, and KPI cards in both dark and light modes.

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
- **Domain & Service Layer:**
  - Extended `src/domain/numeric.ts` with `roundRate`, `usdToBs`, `bsToUsd`, `formatUsd`, and `formatRate`.
  - Created `src/domain/bcv-rates.ts` with Gregorian ISO date validation (`[1995, 2100]`), `formatDateEsVe`, `getCaracasTodayIsoDate`, `bcv.today` and `ve.dolarapi.com` payload normalizers, `getLatestBcvRate`, and `O(log n)` binary-search `lookupBcvRateForDate`.
  - Created `src/services/bcv-rates.ts` implementing dual-provider HTTP fetching (`bcv.today` primary -> `ve.dolarapi.com` fallback, 8 s `AbortController` timeout), compact `localStorage` caching (`islr:bcv-rates-v1`, 6 h TTL), and graceful stale-cache/offline degradation.
  - Created `src/domain/income.ts` with JSON-serializable dual-mode (`lump-sum` | `itemized`) drafts, global reference rate resolution, exact `Bs` preservation, date-based BCV lookup with manual override/revert metadata, inline Spanish validation errors, and reactive consolidation (`Bs`, `UT`, reference `USD`).
- **Hooks & UI:**
  - Created `src/hooks/useBcvRates.ts` and `src/hooks/useIncomeEntries.ts`.
  - Verified `@carlosreyesdev/ui` APIs against `custom-elements.json` and extended `src/types/cr-elements.d.ts` with `<cr-segmented-control>`, `<cr-empty-state>`, and `<cr-spinner>`. Because `<cr-input>` does not expose `type="date"`, native `<input type="date">` elements styled with `--cr-*` design tokens were used for date fields.
  - Built `src/components/BcvReferenceBar.tsx` (+ CSS Module), `src/components/IncomeTotalsCard.tsx` (+ CSS Module), `src/components/IncomeEntryRow.tsx` (+ CSS Module), and `src/components/IncomeSection.tsx` (+ CSS Module), and wired them into `src/app/App.tsx` alongside `useFiscalParameters()`.
- **Tests & Adjustments:**
  - Added unit, service, hook, and component tests in `src/domain/numeric.test.ts`, `src/domain/bcv-rates.test.ts`, `src/services/bcv-rates.test.ts`, `src/domain/income.test.ts`, `src/hooks/useIncomeEntries.test.ts`, and `src/components/IncomeSection.test.tsx`.
  - Added deterministic Playwright E2E coverage in `e2e/income-bcv.spec.ts` using `page.route` mocks for BCV success, failover, weekend prior-business-day carry-forward, offline manual entry, US-002 UT sync, and dark/light responsive overflow checks.
  - Scoped two header theme-toggle locators in `e2e/app-shell.spec.ts` to `page.getByRole('banner').locator('cr-icon-button')` to resolve Playwright strict-mode ambiguity introduced by the new `<cr-icon-button>` in `BcvReferenceBar`.
- **Checks Executed:**
  - `pnpm typecheck`: passed
  - `pnpm lint`: passed (51 files checked, 0 errors)
  - `pnpm test`: passed (11 test files, 70 tests)
  - `pnpm build`: passed
  - `pnpm test:e2e`: passed (15 Playwright tests across `app-shell`, `fiscal-parameters`, and `income-bcv`)

## Verification Log
- **Date:** 2026-12-01
- **Verdict:** PASS (`done`)
- **Automated Checks:**
  - `pnpm typecheck` — passed (`tsc -b --noEmit`, 0 errors)
  - `pnpm lint` — passed (`biome check .`, 51 files checked, 0 errors)
  - `pnpm test` — passed (`vitest run`, 11 test files, 70 tests passed)
  - `pnpm build` — passed (`tsc -b && vite build`, static bundle built cleanly)
  - `pnpm test:e2e` — passed (`playwright test`, 15/15 Chromium E2E tests passed across `app-shell`, `fiscal-parameters`, and `income-bcv`)
- **Audit Summary:**
  - Verified all 5 acceptance criteria across pure domain modules (`src/domain/numeric.ts`, `src/domain/bcv-rates.ts`, `src/domain/income.ts`), BCV caching/failover service (`src/services/bcv-rates.ts`), hooks (`src/hooks/useBcvRates.ts`, `src/hooks/useIncomeEntries.ts`), UI components (`BcvReferenceBar`, `IncomeTotalsCard`, `IncomeEntryRow`, `IncomeSection`), and Playwright browser flows.
  - Confirmed architectural boundaries: `src/domain/` contains zero browser globals or React imports; US-003 CSS modules use semantic `--cr-*` tokens exclusively with zero hardcoded color values; no leftover debug logs or TODOs.
  - Confirmed zero horizontal overflow at `360x800` and `1280x800` in both dark and light themes, plus live UT synchronization with `FiscalParametersDrawer` (US-002).
  - Findings: 0 Blocker, 0 Major, 1 Minor (optional future test addition: explicit `AbortController` timeout-triggered failover unit test in `src/services/bcv-rates.test.ts`).
