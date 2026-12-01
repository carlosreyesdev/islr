# ADR-009: Local Simulation Persistence, Snapshot BCV Rate Anchoring, and History Drawer UX

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-007, US-008, US-009, US-010

## Context
With the full Venezuelan ISLR calculation engine, BCV historical lookup, itemized vs. single deduction comparison, and step-by-step breakdown in place (`US-001`–`US-006`), taxpayers and accountants need two local-first productivity capabilities in `US-007`:
1. **Automatic working draft persistence** across browser reloads and reopened tabs without requiring accounts or a backend.
2. **Named local simulation history** supporting save, reload, rename, duplicate, delete, and clean reset ("New simulation / Clear") while guaranteeing that reloading any saved simulation produces the **exact same calculation result** even days later (after BCV publishes newer rates) or offline.

Three architectural choices must be locked in cleanly while keeping a reusable snapshot contract for `US-008` (URL sharing):
1. **Storage layout, schema versioning, and BCV rate reproducibility.**
2. **Workspace toolbar placement and history/dialog UI primitives.**
3. **Save semantics, quota/corruption recovery, and privacy guarantees.**

## Options Considered

### 1. Persistence Storage Layout & BCV Rate Reproducibility
1. **Separate versioned `localStorage` keys (`islr:draft-v1` + `islr:history-v1`) backed by a shared canonical `SimulationSnapshot` (`schemaVersion: 1`) with embedded BCV rate anchors (Selected):**
   - *Pros:*
     - Debounced draft auto-saves (~300 ms + synchronous `pagehide`/`beforeunload` flush) serialize only the small active draft (`~2–4 KB`), never rewriting the entire history array on every keystroke.
     - "New simulation / Clear" simply deletes `islr:draft-v1` without touching `islr:history-v1`.
     - Corruption or `QuotaExceededError` in one key stays isolated from the other.
     - The pure `SimulationSnapshot` schema in `src/domain/simulation.ts` serves as the single source of truth shared directly with `US-008` URL sharing.
     - Embedding `bcvRates` (`referenceRateBs`, `referenceRateDate`, distinct `dateRates: BcvRatePoint[]`, and optional `fallbackFieldRates` for `bcv-latest-fallback`/`reference-fallback` fields) ensures that loading a saved simulation offline or after newer BCV rates are published produces the **exact** same calculation result. Historical business-day entries stay in automatic BCV mode via fallback series merging, while only rates affected by a moved live BCV latest rate are pinned (with the existing `"Usar BCV vigente"` revert action available if the user chooses to recalculate at today's rate).
   - *Cons:* Adds a lightweight `bcvRates` metadata block (`< 1 KB`) to each snapshot and a pure `prepareLoadedSimulation` helper.
2. **Single monolithic `localStorage` key storing both draft and history without BCV rate snapshots:**
   - *Pros:* Fewer storage keys and slightly smaller payloads.
   - *Cons:* Rewrites all history on every keystroke, couples draft reset to history writes, and fails AC3 whenever live BCV rates change on a subsequent day or the browser is offline.

### 2. Workspace Action Placement & History / Confirmation Primitives
1. **Compact `<SimulationToolbar />` inside `<main>` above `FiscalSummaryBar`, `<SimulationHistoryDrawer />` (`<cr-drawer placement="right">`) with inline Rename & inline two-step Delete confirmation, and `<cr-dialog>` for Save and Reset confirmation (Selected):**
   - *Pros:*
     - Keeps `AppHeader` uncluttered on `360px` mobile viewports (and keeps `ThemeToggle` as the first `<cr-icon-button>` in DOM order).
     - Establishes a dedicated workspace action bar that `US-008` (Share URL, Copy summary, Print/PDF) can extend cleanly.
     - Matches `FiscalParametersDrawer`'s established `<cr-drawer placement="right">` slide-over pattern so users can compare scenarios without scrolling to the bottom of the page.
     - Using inline Rename and inline two-step Delete confirmation inside each history card completely avoids nested `<cr-dialog>`-over-`<cr-drawer>` focus-trap, backdrop, and top-layer stacking conflicts while staying 100% keyboard accessible.
     - Uses native `<cr-dialog>` for top-level "Guardar simulación" and "Nueva simulación" confirmations (skipped automatically when the active draft has no entered data).
   - *Cons:* Adds one horizontal toolbar row above `FiscalSummaryBar`.
2. **Place all simulation buttons in `AppHeader` and render History as a collapsible section at the bottom of the page with modal delete dialogs:**
   - *Pros:* No extra toolbar bar in `<main>`.
   - *Cons:* Crowds the header on mobile (especially once `US-008` adds export/share buttons), forces heavy vertical scrolling to switch saved scenarios, and introduces dialog-over-drawer stacking issues.

### 3. Save Semantics & Storage Resilience
1. **Non-destructive "Save creates a new snapshot" default, synchronous lazy boot hydration, strict runtime parsing with partial-history recovery, and dismissible `<cr-alert>` notices (Selected):**
   - *Pros:*
     - Saving never silently overwrites a previously loaded scenario, making A/B tax scenario comparison safe and intuitive.
     - Synchronous lazy state initialization from `islr:draft-v1` prevents a flash of empty state on reload and eliminates race conditions where an early auto-save effect could overwrite the stored draft with empty defaults.
     - Strict schema validation (`validateSimulationSnapshot`, `parseDraftStorageEnvelope`, `parseHistoryStorageEnvelope`) handles future `schemaVersion` migrations via a dedicated migration seam, recovers valid history entries if a single entry is malformed, and surfaces clear Spanish `<cr-alert variant="warning" dismissible>` notices on `SecurityError`, `QuotaExceededError`, or corrupted JSON without crashing the app.
   - *Cons:* Users updating an existing named scenario save a new copy (and can rename/delete the older one in history).
2. **Overwrite currently loaded simulation on Save and hydrate via `useEffect`:**
   - *Pros:* Fewer history entries when iterating on one scenario.
   - *Cons:* Risk of accidentally clobbering a baseline comparison scenario; `useEffect` hydration causes a visible flicker on reload and fragile effect-ordering bugs.

## Decision
1. Create pure domain module `src/domain/simulation.ts` defining `SIMULATION_SCHEMA_VERSION = 1`, `SimulationSnapshot`, `SavedSimulation`, `SavedSimulationSummary`, `DraftStorageEnvelope`, `HistoryStorageEnvelope`, strict runtime validators/migrators, `hasSimulationData`, `buildSimulationSnapshot`, `buildSavedSimulationSummary`, `mergeBcvSeriesWithSnapshot`, `prepareLoadedSimulation`, and default Venezuelan Spanish naming/timestamp formatters.
2. Create side-effect boundary `src/services/simulation-storage.ts` managing `islr:draft-v1` and `islr:history-v1` with explicit error classification (`'unavailable' | 'quota-exceeded' | 'corrupted' | 'unsupported-version' | 'unknown'`).
3. Create `src/hooks/useSimulationPersistence.ts` orchestrating synchronous lazy boot hydration, debounced auto-save (300 ms) with `pagehide`/`beforeunload` flush, history CRUD (`saveSimulation`, `loadSimulation`, `renameSimulation`, `duplicateSimulation`, `deleteSimulation`), clean draft reset (`resetActiveSimulation`), and non-blocking storage/action notices.
4. Build `<SimulationToolbar />`, `<SimulationHistoryDrawer />`, `<SaveSimulationDialog />`, and `<ResetSimulationDialog />` using `@carlosreyesdev/ui` primitives (`<cr-card>`, `<cr-button>`, `<cr-badge>`, `<cr-drawer>`, `<cr-dialog>`, `<cr-input>`, `<cr-alert>`, `<cr-empty-state>`, `<cr-divider>`), registering `cr-dialog` in `src/types/cr-elements.d.ts`.

## Consequences
- Every calculator input, BCV/manual exchange rate, itemized deduction, rebate/credit, and custom fiscal parameter survives page refreshes and reloads seamlessly.
- Reloading any saved simulation reproduces the exact same ISLR result even offline or after newer BCV rates are published, while allowing opt-in recalculation at current BCV rates via `"Usar BCV vigente"`.
- `US-008` can serialize and hydrate `SimulationSnapshot` directly through the same pure validator/migrator pipeline without duplicating state schemas.
- All user data remains 100% local in browser `localStorage`, explicitly communicated via a privacy notice inside `<SimulationHistoryDrawer />`.
- Button labels and accessible names avoid the word `"calcular"` to preserve the existing reactive-calculator E2E contract, and `ThemeToggle` remains the first `<cr-icon-button>` in DOM order.
