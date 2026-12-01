# ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-002, US-003, US-004, US-005, US-006, US-007, US-008

## Context
The Venezuela ISLR Calculator performs reactive financial and tax calculations in Bolívares (`Bs`), Unidades Tributarias (`UT`), and reference `USD`, using Venezuelan Spanish (`es-VE`) numeric conventions (decimal comma `,`, thousands dot `.`). Users can also edit fiscal parameters freely (including `UT` value, caps, thresholds, rebates, and all 8 progressive Tarifa N° 1 brackets) at any time while keeping simulation inputs live.

Three technical constraints must be resolved before implementing `US-002` and downstream calculation stories (`US-003`–`US-008`):
1. **Numeric precision & formatting:** Calculations must support decimal `UT` values and large `Bs` amounts without floating-point display artifacts (e.g., `100.00000000000001`), `NaN`, or `Infinity`, while keeping state trivially serializable for `localStorage` (US-007) and URL sharing (US-008).
2. **Input validation vs. reactive calculation safety:** When a user types an intermediate or invalid value (empty string, `0`, negative rate, `> 100%`, or disordered bracket bounds), the UI must display clear inline validation feedback without breaking cursor editing or propagating `NaN`/`Infinity` into downstream formulas.
3. **Configuration UX & bracket editing:** Editing fiscal parameters must never discard active income/deduction inputs and must prevent accidental gaps between consecutive Tarifa N° 1 brackets.

## Options Considered

### 1. Financial Arithmetic
1. **Native IEEE-754 `number` + zero-dependency `src/domain/numeric.ts` (Selected):**
   - *Pros:* JavaScript `number` represents integer centavos exactly up to `2^53 - 1` (~90 trillion Bs — well above individual ISLR amounts). Centralizing half-away-from-zero rounding (`roundTo`, `roundBs`, `roundUsd`, `roundUt`), finite guards, and `es-VE` parsing/formatting keeps zero runtime dependencies, minimal bundle size, and direct JSON/URL serialization.
   - *Cons:* Domain calculations must consistently use helper functions at domain boundaries instead of raw floating-point arithmetic.
2. **Arbitrary-precision decimal library (`decimal.js` / `big.js`):**
   - *Pros:* Exact base-10 arithmetic everywhere by construction.
   - *Cons:* Adds runtime dependency weight and serialization boilerplate across React state, `localStorage`, and URL codecs with no practical precision benefit for individual tax returns.

### 2. Parameter Validation & State Model
1. **Dual-layer state (`FiscalParametersDraft` strings + validated `effectiveParameters: FiscalParameters`) (Selected):**
   - *Pros:* Users can type freely (including empty strings, trailing decimal commas, or invalid values) while receiving immediate per-field inline validation errors. Valid scalar edits update `effectiveParameters` reactively on every keystroke; invalid scalar edits retain the last valid value for that field, and invalid bracket edits retain the last valid 8-bracket table atomically. Downstream tax math strictly consumes `effectiveParameters`, making `NaN`/`Infinity` structurally impossible.
   - *Cons:* Slightly more state-management code than direct numeric coercion.
2. **Silent clamping / coercion on change:**
   - *Pros:* Fewer lines of code.
   - *Cons:* Fights the user's cursor during typing and violates the inline validation error requirement.

### 3. Configuration Container & Bracket Editing
1. **Always-visible compact Fiscal Summary Bar + `<cr-drawer>` slide-over panel with linked bracket bounds (Selected):**
   - *Pros:* Keeps main simulation inputs mounted and preserved at all times, provides top-layer Escape/focus-restore accessibility via `<cr-drawer>`, scales cleanly to mobile (`>= 360px`), and links bracket `i`'s `lowerBoundUt` to bracket `i - 1`'s `upperBoundUt` in the UI so accidental bracket gaps cannot occur while still surfacing strict monotonicity errors when disordered bounds are entered.
   - *Cons:* Requires responsive stacked row styling inside the drawer on narrow mobile viewports.
2. **Inline `<cr-accordion>` in `<main>`:**
   - *Pros:* Lives in normal document flow.
   - *Cons:* Adds vertical clutter to the primary calculation workspace, especially on mobile.

## Decision
1. Implement a pure, zero-dependency `src/domain/numeric.ts` module over native `number` with deterministic half-away-from-zero rounding, strict `Number.isFinite` guards, `es-VE` locale-aware parsing (supporting `,` and `.` decimal input without thousands-separator ambiguity in draft inputs), and explicit currency/unit formatting (`Bs.`, `UT`, `%`) independent of ICU currency-symbol variations.
2. Adopt a dual-layer state model in `src/domain/fiscal-parameters.ts` and `src/hooks/useFiscalParameters.ts`: raw string drafts for form controls paired with an always-valid `effectiveParameters: FiscalParameters` snapshot (scalar fields merge individually; the 8-bracket Tarifa N° 1 table merges atomically).
3. Render fiscal parameter controls in a `<cr-drawer>` opened from a compact always-visible `FiscalSummaryBar`, with bracket lower bounds linked to the previous bracket's upper bound in the UI and full structural/monotonicity validation enforced in the pure domain validator (reused for US-007/US-008 payload validation).

## Consequences
- All downstream domain modules (`US-003`–`US-006`) can trust that `FiscalParameters` satisfies `utValueBs > 0`, non-negative caps/rebates/thresholds, rates in `[0, 100]`, and 8 contiguous strictly monotonic brackets ending with `upperBoundUt: null`.
- Editable numeric inputs display draft values without thousands separators (using `,` for decimals) to prevent ambiguous `"1.000"` parsing, while read-only summaries and KPIs format with `es-VE` thousands separators (`"Bs. 33.282,00"`, `"1.000 UT"`).
- Persisted snapshots (`US-007`) and shared URLs (`US-008`) serialize plain numeric `FiscalParameters` objects directly and validate them through the same `validateFiscalParameters` guard on load.
