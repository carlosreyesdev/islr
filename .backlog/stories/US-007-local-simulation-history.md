---
id: US-007
title: Local simulation history and browser draft persistence
epic: Productivity, Persistence & Portability
status: done
priority: medium
depends_on: [US-005]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-007: Local simulation history and browser draft persistence

## User Story
As a taxpayer or accountant comparing multiple tax scenarios, I want my active work to auto-save in the browser and be able to save, name, reload, duplicate, and delete simulations in a local history, so that I never lose progress on page refresh and can easily compare scenarios without creating an account.

## Scope
- **In scope:**
  - Automatic local persistence of the active working draft in `localStorage` so reloading or reopening the tab restores the user's state.
  - "New simulation / Clear" action (with confirmation when data exists) to reset the active draft cleanly.
  - Save current simulation to local history with a custom name (or sensible default including fiscal year and timestamp), capturing full state: income entries, itemized deductions, rebates, withholdings, selected regime, BCV rates used, and fiscal parameters.
  - History panel/list displaying each saved simulation's name, save date, fiscal year, total income, and final result (tax payable or balance in favor).
  - Per-item actions: load into calculator, rename, duplicate, and delete (with confirmation or undo).
- **Out of scope:**
  - Cloud sync or user accounts.
  - Bulk JSON/CSV file import/export (candidate for future iterations).

## Acceptance Criteria
- [x] Given a user who entered data into the calculator, when they reload the page or reopen the tab in the same browser, then their full working draft is restored accurately.
- [x] Given an active simulation, when the user triggers "Save simulation" with a custom name (or accepts the default), then the simulation appears in the local history with its summary and timestamp.
- [x] Given a saved simulation in history, when the user loads it, then all calculator inputs, entries, exchange rates, and fiscal parameters are restored to that snapshot and produce the exact same calculation result.
- [x] Given a saved simulation, when the user duplicates, renames, or deletes it, then the change updates the UI immediately and persists across page reloads.
- [x] Given a user triggering "New simulation / Clear", when they confirm, then the active draft resets to a clean state without deleting saved simulations from history.

## Edge Cases & Constraints
- Persisted payloads must include a `schemaVersion` field to safely handle future schema migrations without crashing on older stored snapshots.
- If `localStorage` is disabled, full (`QuotaExceededError`), or contains corrupted JSON, the app must recover gracefully with a clear notice instead of failing to boot.
- Include a brief privacy note in the history panel clarifying that all data is stored locally in the user's browser and never sent to a custom backend.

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
- [ADR-009: Local Simulation Persistence, Snapshot BCV Rate Anchoring, and History Drawer UX](../decisions/ADR-009-local-simulation-persistence-bcv-anchoring-and-history-ux.md)
- [Architecture Overview](../ARCHITECTURE.md)

### 1. Domain Module & Data Contracts (`src/domain/simulation.ts`)

Create **`src/domain/simulation.ts`** (pure TypeScript — zero DOM, `window`, `localStorage`, or React imports; imports strictly from `./bcv-rates`, `./fiscal-parameters`, `./income`, `./islr`, `./itemized-deductions`, `./numeric`, `./tax-adjustments`). This module serves as the canonical serialization and validation contract shared with `US-008` (URL sharing).

```ts
export const SIMULATION_SCHEMA_VERSION = 1 as const;
export const MAX_SIMULATION_NAME_LENGTH = 120;
export const MAX_SAVED_SIMULATIONS = 100;

export interface SimulationBcvSnapshot {
  /** Resolved global reference rate at capture time (null if unavailable) */
  referenceRateBs: number | null;
  /** Official BCV effective date of the reference rate (null if manual or unavailable) */
  referenceRateDate: IsoDateString | null;
  /** Distinct historical BCV points used by entries/deductions/reference, sorted ascending by date */
  dateRates: BcvRatePoint[];
  /**
   * Optional per-field resolved rates ONLY for automatic USD fields whose rateSource was
   * 'bcv-latest-fallback' or 'reference-fallback', keyed by:
   * 'lumpSum' | `entry:${id}` | `deduction:${fieldKey}`
   */
  fallbackFieldRates?: Record<string, number>;
}

export interface SimulationSnapshot {
  schemaVersion: typeof SIMULATION_SCHEMA_VERSION;
  fiscalParameters: FiscalParameters;
  income: IncomeStateDraft;
  deductions: ItemizedDeductionsDraft;
  adjustments: TaxAdjustmentsDraft;
  bcvRates: SimulationBcvSnapshot;
}

export interface SavedSimulationSummary {
  fiscalYear: number;
  utValueBs: number;
  totalIncomeBs: number;
  totalIncomeUt: number;
  totalIncomeUsd: number | null;
  activeRegime: DeductionRegime;
  outcome: TaxOutcomeStatus;
  taxPayableBs: number;
  taxCreditBs: number;
  finalBalanceUsd: number | null;
  effectiveTaxRatePercent: number;
}

export interface SavedSimulation {
  id: string;
  name: string;
  createdAt: string; // ISO-8601 timestamp
  updatedAt: string; // ISO-8601 timestamp
  snapshot: SimulationSnapshot;
  summary: SavedSimulationSummary;
}

export interface DraftStorageEnvelope {
  schemaVersion: typeof SIMULATION_SCHEMA_VERSION;
  updatedAt: string;
  activeSimulationId: string | null;
  activeSimulationName: string | null;
  snapshot: SimulationSnapshot;
}

export interface HistoryStorageEnvelope {
  schemaVersion: typeof SIMULATION_SCHEMA_VERSION;
  items: SavedSimulation[];
}

export type StorageParseStatus =
  | 'ok'
  | 'partial'
  | 'corrupted'
  | 'unsupported-version';

export interface ParseStorageResult<T> {
  status: StorageParseStatus;
  data: T | null;
  skippedCount?: number;
}
```

#### Key Pure Functions in `src/domain/simulation.ts`
1. **`buildSimulationSnapshot(input)`**:
   - Accepts `{ fiscalParameters, income, incomeSummary, deductions, resolvedDeductions, adjustments }`.
   - Deep-clones `fiscalParameters` (`cloneFiscalParameters`), `income` (including `entries` array), `deductions`, and `adjustments`.
   - Builds `bcvRates`:
     - Records `referenceRateBs: incomeSummary.globalReferenceRateBs` and `referenceRateDate: incomeSummary.globalReferenceRateDate`.
     - Collects every valid `{ date: rateEffectiveDate, rateBs: effectiveRateBs }` pair from:
       - `incomeSummary.globalReferenceRateDate` / `incomeSummary.globalReferenceRateBs` (when `globalReferenceRateSource === 'bcv-official'`)
       - All `incomeSummary.activeEntries`
       - `resolvedDeductions.education`, `hcmInsurance`, `medicalServices`, `housing.activeField`
     - Deduplicates by `date` and sorts ascending by `date`.
     - Populates `fallbackFieldRates` ONLY for non-manual USD fields whose `rateSource` is `'bcv-latest-fallback'` or `'reference-fallback'`.
2. **`buildSavedSimulationSummary(result: IslrCalculationResult, incomeSummary: ConsolidatedIncomeSummary): SavedSimulationSummary`**:
   - Extracts `fiscalYear`, `utValueBs`, `totalIncomeBs` (`result.annualNetEnrichmentBs`), `totalIncomeUt` (`result.annualNetEnrichmentUt`), `totalIncomeUsd` (`incomeSummary.referenceTotalUsd`), `activeRegime` (`result.deductionRegime`), `outcome` (`result.outcome`), `taxPayableBs`, `taxCreditBs`, `finalBalanceUsd` (`result.outcome === 'tax-payable' ? result.taxPayableUsd : result.outcome === 'tax-credit' ? result.taxCreditUsd : (result.globalReferenceRateBs ? 0 : null)`), and `effectiveTaxRatePercent`.
3. **`hasSimulationData(snapshot)`**:
   - Returns `true` if the user has customized fiscal parameters (`isFiscalParametersCustomized`) OR entered any non-default income (non-empty `lumpSum.amountDraft`, manual lump-sum/global rate, or in `itemized` mode any entry with non-empty `amountDraft`/`description`/`isManualRate` or `entries.length > 1`), OR entered any itemized deduction amount/manual rate, `housingType !== 'none'`, or `regimeSelection !== 'auto'`, OR entered dependents (`!== '' && !== '0'`), any credit amount/manual rate, or enabled/populated `grossIncomeOverride`.
4. **`mergeBcvSeriesWithSnapshot(liveSeries: BcvRateSeries | null, snapshotPoints: readonly BcvRatePoint[]): BcvRateSeries | null`**:
   - If `snapshotPoints.length === 0`, returns `liveSeries`.
   - If `liveSeries === null`, returns a synthetic `BcvRateSeries` (`provider: 'bcv-today'`, `fetchedAt: ''`, `points` sorted & deduplicated from `snapshotPoints`) so offline or pre-fetch renders resolve historical dates immediately with zero flicker.
   - If both exist, merges `snapshotPoints` into `liveSeries.points` for any date absent from `liveSeries`, preserving strict ascending date order.
5. **`prepareLoadedSimulation(snapshot: SimulationSnapshot, liveBcvSeries: BcvRateSeries | null)`**:
   - Returns `{ fiscalParameters, income, deductions, adjustments, snapshotBcvPoints }` ready to hydrate all 4 hooks and reproduce the **exact** calculation result:
     - Computes `effectiveSeries = mergeBcvSeriesWithSnapshot(liveBcvSeries, snapshot.bcvRates.dateRates)`.
     - Clones all 4 state slices.
     - If `!income.globalReferenceRate.isManualOverride` and `snapshot.bcvRates.referenceRateBs !== null`:
       - Checks `liveLatestRateBs = getLatestBcvRate(effectiveSeries)?.rateBs ?? null`.
       - If `liveLatestRateBs !== snapshot.bcvRates.referenceRateBs`, pins `income.globalReferenceRate` to `{ rateDraft: formatDraftNumber(snapshot.bcvRates.referenceRateBs), isManualOverride: true, lastValidRateBs: snapshot.bcvRates.referenceRateBs }`.
     - For any key in `snapshot.bcvRates.fallbackFieldRates`:
       - Checks whether looking up that field's date on `effectiveSeries` yields a different rate than the saved fallback rate; if so, pins that specific field's `rateDraft` / `isManualRate = true` / `lastValidManualRateBs = savedRate`.
     - Historical business-day entries (`bcv-official`, `bcv-prior-business-day`) remain `isManualRate: false` and resolve identically via `effectiveSeries`.
6. **Strict Schema Validation & Migration Seam:**
   - `migrateSimulationSnapshot(raw: unknown): SimulationSnapshot | null` (handles `schemaVersion === 1`; structured switch ready for future versions; returns `null` for unsupported future/unknown versions).
   - `validateSimulationSnapshot(raw: unknown): SimulationSnapshot | null`:
     - Validates `fiscalParameters` via `isValidFiscalParameters`.
     - Validates every nested object/array in `income`, `deductions`, `adjustments`, and `bcvRates` with strict type guards (`'Bs' | 'USD'`, `'lump-sum' | 'itemized'`, `'auto' | 'single' | 'itemized'`, `'none' | 'mortgage' | 'rent'`, string fields, finite positive/null numeric fields, valid `IsoDateString` points, unique non-empty entry IDs).
   - `parseDraftStorageEnvelope(rawJson: string): ParseStorageResult<DraftStorageEnvelope>`:
     - Safely `JSON.parse`s inside `try/catch`; differentiates `'corrupted'`, `'unsupported-version'` (numeric `schemaVersion !== 1`), and `'ok'`.
   - `parseHistoryStorageEnvelope(rawJson: string): ParseStorageResult<HistoryStorageEnvelope>`:
     - Safely `JSON.parse`s; checks `schemaVersion === 1` and `Array.isArray(items)`.
     - Validates each `SavedSimulation` individually; if some items are valid and some malformed, returns `{ status: 'partial', data: { schemaVersion: 1, items: validItems }, skippedCount }`. If all items are invalid when `items.length > 0` or JSON/envelope is broken, returns `{ status: 'corrupted', data: null }`.
7. **Naming, Duplication & Timestamp Helpers:**
   - `formatDefaultSimulationName(fiscalYear: number, now?: Date): string` -> e.g. `"Simulación ISLR 2025 · 01/12/2026 14:30"` formatted in `America/Caracas` (`es-VE` DD/MM/YYYY HH:mm, 24h).
   - `formatSavedTimestampEsVe(isoTimestamp: string): string` -> `"01/12/2026 · 14:30"` (or fallback string if invalid).
   - `sanitizeSimulationName(rawName: string, fallbackName: string): string` -> trims, collapses whitespace, enforces `MAX_SIMULATION_NAME_LENGTH`, falls back to `fallbackName` if empty.
   - `createDuplicateSimulationName(sourceName: string, existingNames: readonly string[]): string` -> generates `"<name> (copia)"`, `"<name> (copia 2)"`, etc., truncated safely to `MAX_SIMULATION_NAME_LENGTH`.

---

### 2. Storage Service (`src/services/simulation-storage.ts`)

Create **`src/services/simulation-storage.ts`** isolating all `window.localStorage` reads/writes/removals behind explicit result objects (following `src/services/theme.ts` and `src/services/bcv-rates.ts`):

- **Storage Keys:**
  - `SIMULATION_DRAFT_STORAGE_KEY = 'islr:draft-v1'`
  - `SIMULATION_HISTORY_STORAGE_KEY = 'islr:history-v1'`
- **Error Classification:**
  ```ts
  export type StorageErrorCode =
    | 'unavailable'
    | 'quota-exceeded'
    | 'corrupted'
    | 'unsupported-version'
    | 'unknown';

  export interface StorageReadResult<T> {
    ok: boolean;
    data: T | null;
    errorCode?: StorageErrorCode;
    noticeMessage?: string;
  }

  export interface StorageWriteResult {
    ok: boolean;
    errorCode?: StorageErrorCode;
    noticeMessage?: string;
  }
  ```
- **Quota Detection Helper:**
  - Detects `DOMException` with `name === 'QuotaExceededError'` or `name === 'NS_ERROR_DOM_QUOTA_REACHED'` or `code === 22` / `code === 1014`.
  - Detects `SecurityError` or missing `localStorage` as `'unavailable'`.
- **API Functions (each accepting optional `storage?: Storage | null` for deterministic unit tests):**
  - `readDraftEnvelope(storage?): StorageReadResult<DraftStorageEnvelope>`
  - `writeDraftEnvelope(envelope: DraftStorageEnvelope, storage?): StorageWriteResult`
  - `clearDraftEnvelope(storage?): StorageWriteResult`
  - `readHistoryEnvelope(storage?): StorageReadResult<HistoryStorageEnvelope>`
  - `writeHistoryEnvelope(envelope: HistoryStorageEnvelope, storage?): StorageWriteResult`
- **Clear Venezuelan Spanish Recovery Notices:**
  - `'unavailable'`: `"El almacenamiento local del navegador no está disponible. La calculadora funcionará normalmente, pero tu borrador y el historial no se conservarán al cerrar la pestaña."`
  - `'quota-exceeded'`: `"El almacenamiento local del navegador está lleno. Elimina alguna simulación guardada en el historial para liberar espacio."`
  - `'corrupted'` (draft): `"Se detectó un borrador local dañado y se inició con valores limpios para evitar errores. Tu historial guardado no fue afectado."`
  - `'corrupted'` (history): `"No se pudo leer el historial local guardado porque contenía datos dañados. Se restauró un historial vacío."`
  - `'partial'` (history): `"Algunas simulaciones guardadas tenían un formato inválido y se omitieron (${skippedCount}). Se conservaron las simulaciones válidas."`
  - `'unsupported-version'`: `"Los datos guardados pertenecen a una versión no compatible del formato local. Se cargó una sesión limpia para evitar errores."`

---

### 3. React Persistence Hook (`src/hooks/useSimulationPersistence.ts`)

Create **`src/hooks/useSimulationPersistence.ts`** to manage boot hydration, debounced auto-save, history CRUD, and user feedback notices without coupling UI components to `localStorage`.

- **Boot Hydration Seam (`readInitialSimulationBootState(storage?)`)**:
  - Exported pure-orchestration helper called ONCE inside a lazy `useState` / `useRef` initializer in `App.tsx` (synchronously on initial mount, before the 4 domain hooks initialize):
    - Reads `readDraftEnvelope(storage)` and `readHistoryEnvelope(storage)`.
    - Returns `{ initialDraftEnvelope, initialHistoryItems, initialNotice, isStorageAvailable }`.
  - Guarantees:
    1. Zero empty-state flash on reload.
    2. Auto-save effect never races ahead of boot hydration and overwrites saved data.
    3. `snapshotBcvPoints` initializes directly from `initialDraftEnvelope?.snapshot.bcvRates.dateRates ?? []` so USD entries render their exact `Bs` totals immediately even while BCV is still loading or offline.
- **Auto-Save Behavior:**
  - Receives the live `currentSnapshot: SimulationSnapshot`, `hasData: boolean`, and `isDirtyOrPersisted` flag.
  - Skips writing an empty draft on a fresh visit (`!hasData && !hadPersistedDraft && activeSimulationId === null`).
  - Once data exists (or an active draft was previously stored), schedules a debounced write (`DEFAULT_DRAFT_AUTOSAVE_DEBOUNCE_MS = 300`, configurable in tests) to `islr:draft-v1`.
  - Registers `pagehide` and `beforeunload` listeners that synchronously flush any pending debounced draft write so immediate reloads never drop the final keystroke.
  - Exposes `autoSaveStatus: 'idle' | 'saving' | 'saved' | 'unavailable' | 'error'` and `lastSavedAt: string | null`.
- **History CRUD Operations (all update React state + persist immediately to `islr:history-v1`):**
  - `saveSimulation(customName: string, summary: SavedSimulationSummary): { ok: boolean; saved?: SavedSimulation }`
    - Prepends new `SavedSimulation` (newest first), caps at `MAX_SAVED_SIMULATIONS` (if full, returns clear notice asking to delete old entries before saving).
    - If `writeHistoryEnvelope` fails (e.g. `QuotaExceededError`), rolls back React history state and surfaces the warning notice (never leaves UI claiming it persisted when storage failed!).
    - Updates `activeSimulationId` and `activeSimulationName` to the newly saved item.
  - `loadSimulation(id: string, liveBcvSeries: BcvRateSeries | null): PreparedLoadedSimulation | null`
    - Finds item by `id`, calls `prepareLoadedSimulation(item.snapshot, liveBcvSeries)`, sets `activeSimulationId = item.id`, `activeSimulationName = item.name`, and returns prepared state slices for `App.tsx` to apply via `loadParameters`, `loadIncomeState`, `loadDeductionsDraft`, `loadAdjustmentsDraft`, and `setSnapshotBcvPoints`.
  - `renameSimulation(id: string, nextName: string): boolean`
    - Sanitizes name; updates `name` & `updatedAt` in history and persists to `islr:history-v1`. If `activeSimulationId === id`, updates `activeSimulationName`. Rolls back on write failure.
  - `duplicateSimulation(id: string): SavedSimulation | null`
    - Deep-clones snapshot & summary, assigns new UUID (`crypto.randomUUID()` with fallback), generates unique copy name via `createDuplicateSimulationName`, inserts directly above/after source (or at top of history with fresh `createdAt`/`updatedAt`), and persists to `islr:history-v1`. Rolls back on write failure.
  - `deleteSimulation(id: string): boolean`
    - Removes item from history and persists to `islr:history-v1`. If `activeSimulationId === id`, clears `activeSimulationId` & `activeSimulationName` (without clearing the active calculator inputs!). Rolls back on write failure.
  - `clearActiveDraft(): void`
    - Cancels any pending debounce timer, clears `activeSimulationId` / `activeSimulationName`, calls `clearDraftEnvelope()`, and resets `autoSaveStatus` to `'idle'`. Never touches `islr:history-v1`.
- **Notice / Feedback State:**
  - `storageNotice: { variant: 'warning' | 'danger'; heading: string; message: string } | null` + `dismissStorageNotice()`
  - `feedbackNotice: { variant: 'success' | 'info'; message: string } | null` + `dismissFeedbackNotice()` (auto-clears after 5s or on dismiss; rendered inside an accessible `role="status"` / `aria-live="polite"` region).

---

### 4. UI Components & Design System Integration (`src/components/`)

1. **`src/types/cr-elements.d.ts`** (modify):
   - Import `type { CrDialog } from '@carlosreyesdev/ui/dialog'` and register `'cr-dialog'` in `JSX.IntrinsicElements` with `oncr-open` and `oncr-close` events.

2. **`src/components/SimulationToolbar.tsx` + `SimulationToolbar.module.css`** (create):
   - Rendered at the top of `<main>` inside `workspaceStack`, right above `<FiscalSummaryBar />` (keeping `AppHeader` uncluttered on mobile and leaving `ThemeToggle` as the first `<cr-icon-button>`).
   - Uses `<cr-card variant="outlined" padding="sm">`, `<cr-badge>`, `<cr-button>`, `<cr-text>`.
   - **Left side (context & auto-save status):**
     - Eyebrow label `"Simulación"` + active context badge:
       - When loaded/saved: `<cr-badge variant="violet" size="sm">{activeSimulationName}</cr-badge>`
       - Otherwise: `<cr-badge variant="neutral" size="sm">Borrador local</cr-badge>`
     - Subtle auto-save status text (`Roboto` `xs` muted):
       - `'saved'`: `"Borrador guardado automáticamente"`
       - `'saving'`: `"Guardando borrador..."`
       - `'unavailable'`: `"Sin almacenamiento local (solo en memoria)"`
       - `'error'`: `"No se pudo guardar el borrador local"`
       - `'idle'`: `"Auto-guardado local activo"`
   - **Right side (primary workspace actions — zero buttons containing `"calcular"`):**
     - `Guardar simulación` (`<cr-button variant="primary" size="sm">`) -> opens `<SaveSimulationDialog />`
     - `Historial` (`<cr-button variant="outline" size="sm">`) showing saved count pill (`Historial (N)` when `historyCount > 0`, or `Historial` when `0`) -> opens `<SimulationHistoryDrawer />`
     - `Nueva simulación` (`<cr-button variant="ghost" size="sm">`) -> triggers reset (opens `<ResetSimulationDialog />` if `hasData`, otherwise resets immediately)
   - Responsive flex layout: wraps gracefully on `360px` mobile with full touch targets and zero horizontal overflow.

3. **`src/components/SaveSimulationDialog.tsx` + `SaveSimulationDialog.module.css`** (create):
   - Uses `<cr-dialog open={open} heading="Guardar simulación" oncr-close={onClose}>`.
   - Pre-fills `<cr-input name="simulationName" label="Nombre de la simulación" ... />` with `formatDefaultSimulationName(fiscalYear)` each time the dialog opens.
   - Displays a compact read-only preview summary card of the scenario being saved:
     - Ejercicio fiscal, ingresos totales (`Bs` + `USD` if available), régimen activo (`Desgravamen único` / `Desgravamen detallado`), y resultado final (`Impuesto a pagar` / `Saldo a favor` / `Bs. 0,00`).
   - Inline validation if the user clears the name completely or exceeds `MAX_SIMULATION_NAME_LENGTH`.
   - Supports `Enter` key submit via a semantic `<form onSubmit={...}>` inside the dialog body (and footer buttons `Cancelar` + `Guardar` connected cleanly).
   - Footer (`slot="footer"`): `Cancelar` (`variant="ghost"`) and `Guardar` (`variant="primary"`).

4. **`src/components/ResetSimulationDialog.tsx` + `ResetSimulationDialog.module.css`** (create):
   - Uses `<cr-dialog open={open} heading="Iniciar nueva simulación" oncr-close={onClose}>`.
   - Clear Spanish explanation: *"Se limpiarán todos los ingresos, desgravámenes, rebajas, retenciones y parámetros fiscales personalizados del borrador actual. Tus simulaciones guardadas en el historial permanecerán intactas."*
   - Footer (`slot="footer"`): `Cancelar` (`variant="ghost"`) and `Limpiar simulación` (`variant="danger"`).

5. **`src/components/SimulationHistoryDrawer.tsx` + `SimulationHistoryDrawer.module.css`** (create):
   - Uses `<cr-drawer open={open} placement="right" heading="Historial de simulaciones" oncr-close={onClose}>` (width `--cr-drawer-size: 560px`, `width: min(100vw, var(--cr-drawer-size))` matching `FiscalParametersDrawer`).
   - **Top local privacy notice (always visible):**
     - `<cr-alert variant="info" heading="Privacidad local">` — *"Tus simulaciones y borrador se guardan únicamente en este navegador (`localStorage`). Ningún dato fiscal se envía a servidores externos."*
   - **Empty state (`items.length === 0`):**
     - `<cr-empty-state heading="Aún no tienes simulaciones guardadas" description="Guarda el escenario actual para compararlo más adelante o retomarlo en cualquier momento.">` with a `Guardar simulación actual` `<cr-button slot="actions" variant="primary" size="sm">` CTA.
   - **Saved simulation list (`items.length > 0`):**
     - Ordered newest-first; each item rendered in a crisp hairline-bordered card (`<article>` inside `<ul>/<li>`) showing:
       - **Header row:** Simulation name (`Roboto Mono` bold) + active badge (`<cr-badge variant="mint" size="sm" dot>Activa</cr-badge>` when `item.id === activeSimulationId`) + formatted save timestamp (`formatSavedTimestampEsVe(item.updatedAt)`).
       - **Metadata badges:** `<cr-badge variant="neutral" size="sm">Ejercicio {item.summary.fiscalYear}</cr-badge>` + `<cr-badge variant="neutral" size="sm">{item.summary.activeRegime === 'itemized' ? 'Desgravamen detallado' : 'Desgravamen único'}</cr-badge>`.
       - **Key metrics grid (tabular-nums `Roboto Mono`):**
         - *Ingresos totales:* `formatBs(item.summary.totalIncomeBs)` (+ `formatUsd(item.summary.totalIncomeUsd)` when present)
         - *Resultado:*
           - `'tax-payable'`: `Impuesto a pagar: formatBs(item.summary.taxPayableBs)` (danger/warning emphasis)
           - `'tax-credit'`: `Saldo a favor: formatBs(item.summary.taxCreditBs)` (mint/success emphasis)
           - `'zero'`: `Bs. 0,00` (neutral)
       - **Inline Rename Mode (when `renamingId === item.id`):**
         - Replaces title with `<cr-input name="renameSimulation" label="Nuevo nombre" size="sm" ... />` + `Guardar nombre` (`variant="primary" size="sm"`) + `Cancelar` (`variant="ghost" size="sm"`). Supports `Enter` to confirm and `Escape` to cancel without closing the drawer.
       - **Inline Delete Confirmation Mode (when `confirmDeleteId === item.id`):**
         - Replaces action row with a highlighted inline confirmation bar: `"¿Eliminar esta simulación del historial?"` + `Cancelar` (`variant="ghost" size="sm"`) + `Confirmar eliminación` (`variant="danger" size="sm"`). Zero nested modal/focus-trap conflicts!
       - **Default Actions Row:**
         - `Cargar` (`<cr-button variant="primary" size="sm">`) — loads simulation and closes drawer.
         - `Renombrar` (`<cr-button variant="outline" size="sm">`) — enters inline rename mode.
         - `Duplicar` (`<cr-button variant="outline" size="sm">`) — duplicates immediately.
         - `Eliminar` (`<cr-button variant="ghost" size="sm">`) — enters inline delete confirmation mode.
   - **Drawer Footer (`slot="footer"`):**
     - Saved count summary (`"{items.length} simulación(es) guardada(s)"`) + `Guardar actual` (`variant="outline" size="sm"`) + `Cerrar` (`variant="primary" size="sm"`).

6. **`src/app/App.tsx`** (modify):
   - Perform synchronous lazy boot via `useState(() => readInitialSimulationBootState())` so `useFiscalParameters`, `useIncomeEntries`, `useDeductions`, and `useTaxAdjustments` receive hydrated initial slices on first render.
   - Maintain `snapshotBcvPoints: BcvRatePoint[]` initialized from `bootState.initialDraftEnvelope?.snapshot.bcvRates.dateRates ?? []`, and compute `effectiveBcvSeries = useMemo(() => mergeBcvSeriesWithSnapshot(bcv.series, snapshotBcvPoints), [bcv.series, snapshotBcvPoints])`.
   - Pass `effectiveBcvSeries` to `useIncomeEntries` and `useDeductions` so restored/loaded snapshots always resolve historical dates identically even offline or while BCV fetch is in-flight.
   - Wire `useSimulationPersistence` with the live `currentSnapshot` and `hasData`.
   - Mount `<SimulationToolbar />`, dismissible storage/feedback `<cr-alert>` notices (in an accessible live region), `<SaveSimulationDialog />`, `<ResetSimulationDialog />`, and `<SimulationHistoryDrawer />`.
   - On `handleLoadSimulation(id)`: call `persistence.loadSimulation(id, bcv.series)`, apply all 4 state slices (`loadParameters`, `loadIncomeState`, `loadDeductionsDraft`, `loadAdjustmentsDraft`), update `snapshotBcvPoints`, and close the history drawer.
   - On `handleResetSimulation()`: reset all 4 state slices (`restoreDefaults`, `resetIncomeState`, `resetDeductions`, `resetAdjustments`), clear `snapshotBcvPoints`, and call `persistence.clearActiveDraft()`.

### 5. Edge Cases & Constraints Checklist
- **Schema versioning & migrations:** Both `islr:draft-v1` and `islr:history-v1` enforce `schemaVersion: 1`, with a dedicated `migrateSimulationSnapshot` seam for future versions and safe fallback on unknown/future versions.
- **Corrupted JSON / partial corruption:** Never crashes on boot; recovers valid history entries when possible, clears/ignores corrupted draft safely, and shows a clear dismissible `<cr-alert variant="warning">`.
- **`localStorage` disabled (`SecurityError`) or full (`QuotaExceededError`):** App continues working seamlessly in memory (compatible with existing `App.test.tsx` `SecurityError` test!), shows a clear notice, and never falsely adds an unpersisted item to saved history if `writeHistoryEnvelope` fails.
- **Exact calculation parity on load:** Reloading a saved simulation with custom fiscal parameters, `Bs` and `USD` entries, historical/manual BCV rates, itemized deductions, housing caps, dependents, and credits reproduces the exact `taxPayableBs` / `taxCreditBs` / `totalIncomeBs` / `effectiveTaxRatePercent` even offline or after live BCV rates change.
- **No `"calcular"` button labels & DOM order:** Preserves `e2e/islr-calculation.spec.ts` / `e2e/tax-breakdown.spec.ts` (`button` matching `/calcular/i` count `0`) and `App.test.tsx` (`ThemeToggle` remains the first `<cr-icon-button>`).

## Implementation Subtasks

- [x] T1: Create pure domain module `src/domain/simulation.ts` implementing `SIMULATION_SCHEMA_VERSION = 1`, `SimulationSnapshot`, `SavedSimulation`, `SavedSimulationSummary`, `DraftStorageEnvelope`, `HistoryStorageEnvelope`, `buildSimulationSnapshot`, `buildSavedSimulationSummary`, `hasSimulationData`, `mergeBcvSeriesWithSnapshot`, `prepareLoadedSimulation`, strict validators/migrators (`validateSimulationSnapshot`, `parseDraftStorageEnvelope`, `parseHistoryStorageEnvelope`), and Spanish naming/timestamp helpers.
- [x] T2: Add comprehensive unit tests in `src/domain/simulation.test.ts` covering snapshot building, `hasSimulationData`, BCV series merging, exact-result rate pinning when live BCV shifts or is offline, strict validation of corrupted/unsupported-version payloads, partial history recovery, default naming, and duplicate copy numbering.
- [x] T3: Create storage service `src/services/simulation-storage.ts` implementing guarded `readDraftEnvelope`, `writeDraftEnvelope`, `clearDraftEnvelope`, `readHistoryEnvelope`, and `writeHistoryEnvelope` for `islr:draft-v1` and `islr:history-v1` with explicit `StorageErrorCode` classification (`unavailable`, `quota-exceeded`, `corrupted`, `unsupported-version`).
- [x] T4: Add unit tests in `src/services/simulation-storage.test.ts` covering round-trip persistence, `QuotaExceededError`, `SecurityError`, corrupted JSON, partial history recovery, and unsupported `schemaVersion`.
- [x] T5: Create React hook `src/hooks/useSimulationPersistence.ts` implementing synchronous `readInitialSimulationBootState`, debounced draft auto-save (300 ms) with `pagehide`/`beforeunload` flush, history CRUD (`saveSimulation`, `loadSimulation`, `renameSimulation`, `duplicateSimulation`, `deleteSimulation`) with rollback on storage failure, `clearActiveDraft`, and storage/feedback notice state.
- [x] T6: Add hook tests in `src/hooks/useSimulationPersistence.test.ts` verifying lazy boot hydration, debounced auto-save + `pagehide` flush, skipping empty initial draft writes, all history CRUD operations, rollback on `QuotaExceededError`, and draft reset preserving saved history.
- [x] T7: Register `cr-dialog` (`CrDialog`, `oncr-open`, `oncr-close`) in `src/types/cr-elements.d.ts` and create `<SimulationToolbar />` (`src/components/SimulationToolbar.tsx` + `.module.css`) with auto-save status, active simulation indicator, and `Guardar simulación`, `Historial (N)`, and `Nueva simulación` actions.
- [x] T8: Create `<SaveSimulationDialog />` (`src/components/SaveSimulationDialog.tsx` + `.module.css`) and `<ResetSimulationDialog />` (`src/components/ResetSimulationDialog.tsx` + `.module.css`) built on `<cr-dialog>`.
- [x] T9: Create `<SimulationHistoryDrawer />` (`src/components/SimulationHistoryDrawer.tsx` + `.module.css`) built on `<cr-drawer placement="right">` with local privacy alert, `<cr-empty-state>`, summary cards (name, date, fiscal year, regime, total income, final result), Load, inline Rename, Duplicate, and inline two-step Delete confirmation.
- [x] T10: Wire boot hydration, `effectiveBcvSeries` merging, `useSimulationPersistence`, `<SimulationToolbar />`, storage/feedback notices, `<SaveSimulationDialog />`, `<ResetSimulationDialog />`, and `<SimulationHistoryDrawer />` into `src/app/App.tsx`.
- [x] T11: Add component & integration tests in `src/components/SimulationHistoryDrawer.test.tsx` and update `src/app/App.test.tsx` to cover auto-save restoration on remount, Save/Load/Rename/Duplicate/Delete flows, Reset confirmation preserving history, privacy notice presence, and graceful `SecurityError` / corrupted JSON recovery.
- [x] T12: Add Playwright E2E test suite `e2e/simulation-history.spec.ts` verifying full browser persistence across `page.reload()`, saving/loading/renaming/duplicating/deleting simulations with exact calculation parity (including offline/changed-BCV check), "Nueva simulación" confirmation preserving saved history, corrupted `localStorage` recovery notice, and `360px` mobile layout with zero horizontal overflow.

## Verification Plan

### Automated Test Suites
1. **Domain Unit Tests (`src/domain/simulation.test.ts`):**
   - Full round-trip of `SimulationSnapshot` (`schemaVersion: 1`) across all 4 state slices (custom fiscal parameters, itemized Bs/USD entries, itemized deductions with housing cap, dependents, credits, Art. 77 gross override).
   - `prepareLoadedSimulation` guarantees identical `calculateIslr` / `compareDeductionRegimes` result when live BCV is `null` (offline) or has a newer `latestRate` than at save time.
   - `parseDraftStorageEnvelope` & `parseHistoryStorageEnvelope` safely handle malformed JSON, missing required fields, invalid fiscal brackets, future `schemaVersion: 99`, and partial valid/invalid history arrays.
   - `hasSimulationData` accurately distinguishes blank defaults from entered data.
2. **Storage & Hook Tests (`src/services/simulation-storage.test.ts`, `src/hooks/useSimulationPersistence.test.ts`):**
   - `localStorage` unavailable (`SecurityError`), `QuotaExceededError` rollback & notice, corrupted JSON recovery notice.
   - Debounced auto-save writes `islr:draft-v1` without mutating `islr:history-v1`; `pagehide` flushes pending edits synchronously.
   - `clearActiveDraft` removes `islr:draft-v1` while leaving `islr:history-v1` untouched.
3. **Component & App Integration Tests (`src/components/SimulationHistoryDrawer.test.tsx`, `src/app/App.test.tsx`):**
   - Renders privacy notice and empty state when history is empty.
   - Save with default name & custom name; Load restores full inputs & exact tax result; inline Rename, Duplicate, and two-step Delete persist immediately.
   - Reset ("Nueva simulación") prompts only when data exists and clears draft without deleting history.
   - Existing `App.test.tsx` assertions (including `SecurityError` resilience and `ThemeToggle` behavior) continue passing.
4. **End-to-End Browser Tests (`e2e/simulation-history.spec.ts`):**
   - **AC1 (Draft auto-save):** Enter income (Bs + USD), itemized deductions, dependents, withholdings, and custom UT -> `page.reload()` -> all inputs, custom UT badge, and exact final tax result are restored.
   - **AC2 (Save simulation):** Save simulation with custom name (and another with default name) -> open History drawer -> verify name, timestamp, fiscal year, total income, and final result appear; verify local-only privacy notice is visible.
   - **AC3 (Load exact snapshot):** Modify calculator to a completely different scenario (and custom UT / different regime) -> load saved simulation from History -> verify all inputs, fiscal parameters, exchange rates, and exact final tax calculation match the saved snapshot; verify parity persists even when BCV endpoints are aborted (offline).
   - **AC4 (Duplicate, Rename, Delete):** Duplicate a saved simulation, rename it inline, delete another via inline confirmation -> verify immediate UI updates and persistence after `page.reload()`.
   - **AC5 (New simulation / Clear):** Trigger "Nueva simulación" -> confirm in dialog -> verify active calculator resets to clean defaults (0 income, official UT) while saved history items remain intact after `page.reload()`.
   - **Edge cases:** Inject corrupted JSON into `islr:draft-v1` and `islr:history-v1` via `addInitScript` -> app boots cleanly with a clear Spanish warning alert; verify `360px` mobile viewport has zero horizontal overflow.

### Validation Commands
Run all of the following and confirm zero errors:
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

### Manual Verification Checklist
- Open the built app in desktop (`1440px`) and mobile (`360px`) viewports in both dark and light themes; confirm crisp `0px` hairline borders, readable hierarchy in `SimulationToolbar`, `SaveSimulationDialog`, `ResetSimulationDialog`, and `SimulationHistoryDrawer`.
- Test keyboard-only flow (`Tab`, `Enter`, `Escape`) across toolbar buttons, Save dialog, History drawer, inline Rename (`Enter`/`Escape`), and inline Delete confirmation.
- Verify no button or control uses `"Calcular"` as its accessible label.

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
- **Created files:**
  - `src/domain/simulation.ts` & `src/domain/simulation.test.ts` — pure canonical `SimulationSnapshot` (`schemaVersion: 1`), `SavedSimulation` / storage envelope validators & migration seam, `hasSimulationData`, BCV series merging & rate-pinning loader (`mergeBcvSeriesWithSnapshot`, `prepareLoadedSimulation`), and Venezuelan Spanish naming/timestamp helpers.
  - `src/services/simulation-storage.ts` & `src/services/simulation-storage.test.ts` — guarded `localStorage` service for `islr:draft-v1` and `islr:history-v1` with explicit `StorageErrorCode` classification (`unavailable`, `quota-exceeded`, `corrupted`, `unsupported-version`, `unknown`) and Spanish recovery messages.
  - `src/hooks/useSimulationPersistence.ts` & `src/hooks/useSimulationPersistence.test.ts` — synchronous `readInitialSimulationBootState`, debounced draft auto-save (300 ms) + `pagehide`/`beforeunload` flush, history CRUD (`saveSimulation`, `loadSimulation`, `renameSimulation`, `duplicateSimulation`, `deleteSimulation`) with rollback on storage failures, `clearActiveDraft`, and dismissible storage/feedback notices.
  - `src/components/SimulationToolbar.tsx` + `SimulationToolbar.module.css` — top-of-workspace simulation bar showing active context badge, live auto-save status, and `Guardar simulación`, `Historial (N)`, and `Nueva simulación` actions.
  - `src/components/SaveSimulationDialog.tsx` + `SaveSimulationDialog.module.css` and `src/components/ResetSimulationDialog.tsx` + `ResetSimulationDialog.module.css` — `<cr-dialog>` modals for naming/saving snapshots with live scenario preview and confirming draft resets.
  - `src/components/SimulationHistoryDrawer.tsx` + `SimulationHistoryDrawer.module.css` + `SimulationHistoryDrawer.test.tsx` — `<cr-drawer placement="right">` history panel with local-only privacy notice, `<cr-empty-state>`, scenario summary cards, Load, inline Rename, Duplicate, and two-step inline Delete confirmation.
  - `e2e/simulation-history.spec.ts` — Playwright end-to-end suite verifying AC1–AC5, offline and shifted-BCV exact calculation parity, corrupted `localStorage` recovery, 360px mobile layout without horizontal overflow, and zero `"calcular"` button labels.
- **Modified files:**
  - `src/types/cr-elements.d.ts` — registered `cr-dialog` (`CrDialog`, `oncr-open`, `oncr-close`).
  - `src/app/App.tsx` & `src/app/App.test.tsx` — wired synchronous boot hydration, `effectiveBcvSeries` merging, `useSimulationPersistence`, toolbar, dismissible storage/feedback alerts, dialogs, and history drawer.
  - `e2e/income-bcv.spec.ts` — awaited debounced auto-save completion prior to `window.localStorage.clear()` in AC4 Part 2 so `pagehide` flush does not resurrect Part 1's draft when testing a clean offline reload.
- **Minor design note:** Used `@carlosreyesdev/ui` `CrBadge` `variant="default"` (the package's neutral badge variant verified in `dist/components/badge/badge.d.ts`) instead of `"neutral"`, and `<section>`/`<fieldset>` semantics for Biome WCAG/a11y compliance.
- **Checks executed:**
  - `pnpm typecheck` — passed (0 errors)
  - `pnpm lint` — passed (`biome check .`, 110 files, 0 errors, 0 warnings)
  - `pnpm test` — passed (27 test files, 159 tests)
  - `pnpm build` — passed (`tsc -b && vite build`)
  - `pnpm test:e2e` — passed (29 Playwright tests across Chromium)

## Verification Log
- **Date:** 2026-12-01
- **Verdict:** PASS (`done`)
- **Automated checks executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — passed (0 errors)
  - `pnpm lint` (`biome check .`) — passed (110 files checked, 0 errors, 0 warnings)
  - `pnpm test` (`vitest run`) — passed (27 test files, 159 tests)
  - `pnpm build` (`tsc -b && vite build`) — passed (`dist/` built cleanly)
  - `pnpm test:e2e` (`playwright test`) — passed (29/29 Chromium E2E tests including `e2e/simulation-history.spec.ts` and all US-001..US-006 suites)
- **Summary of evidence:**
  - Verified all 5 acceptance criteria, ADR-009 alignment, pure `src/domain/simulation.ts` boundary, semantic `--cr-*` token compliance, `schemaVersion: 1` validation/migration seam, offline and shifted-BCV exact calculation parity on load, local privacy alert, `SecurityError`/`QuotaExceededError`/corrupted JSON recovery, 360px mobile layout with zero horizontal overflow, and zero `"calcular"` button labels.
  - Zero `Blocker` or `Major` findings; 3 non-blocking `Minor` observations noted in the QA review report.
