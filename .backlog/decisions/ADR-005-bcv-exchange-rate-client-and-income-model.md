# ADR-005: Client-Side BCV Exchange Rate Lookup, Caching, and Dual-Mode Income State

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-003, US-004, US-007, US-008, US-009

## Context
The Venezuela ISLR Calculator runs as a 100% client-side static Single-Page Application on GitHub Pages with no custom backend. In `US-003`, taxpayers can enter annual income either as a quick lump sum or as multiple dated entries in Bolívares (`Bs`) and/or `USD`. Each `USD` entry must automatically suggest the official Banco Central de Venezuela (BCV) exchange rate for its date (handling weekends, banking holidays, and future dates transparently), allow per-entry manual overrides with revert-to-BCV support, consolidate totals reactively into `Bs`, `UT`, and reference `USD`, and degrade gracefully offline.

Three architectural decisions are needed:
1. **How to fetch and cache historical official BCV USD/Bs rates from the browser** without a custom proxy server, API keys, or CORS errors.
2. **How to model quick lump-sum vs. itemized income entry** without risking accidental double-counting or losing user input when switching modes.
3. **How to manage exchange-rate precision, exact `Bs` preservation, and the global reference BCV rate.**

## Options Considered

### 1. Client-Side BCV Historical Rate Provider & Caching
1. **Dual-provider client-side series fetch (`bcv.today` primary → `ve.dolarapi.com` fallback) + compact `localStorage` cache (Selected):**
   - *Verified live endpoints (both HTTPS, free, no API key, `access-control-allow-origin: *`, matching official BCV USD rates to 4 decimals):*
     - **Primary:** `https://bcv.today/api/v1/history.json` — static JSON hosted on GitHub Pages behind Cloudflare CDN, covering daily history back to `2021-11-28` (~5 years) with explicit `effective_date` (*Fecha Valor*).
     - **Fallback:** `https://ve.dolarapi.com/v1/historicos/dolares/oficial` — open-source MIT API on Cloudflare, covering official business-day history back to `2023-01-03` (~117 KB uncompressed).
   - *Pros:* One fetch downloads the full historical series, normalized into deduplicated `[YYYY-MM-DD, rateBs]` tuples (< 25 KB in `localStorage`, 6-hour freshness TTL). All per-entry date lookups run synchronously in `O(log n)` via pure binary search with zero redundant network requests, automatic carry-forward to the prior business day on weekends/holidays, and full offline functionality from cache. Automatic failover eliminates single-provider fragility.
   - *Cons:* Depends on third-party community-maintained BCV mirrors; mitigated by dual failover, stale-cache retention, and non-blocking manual fallback.
2. **Single public provider only (`ve.dolarapi.com` or `bcv.today`):**
   - *Pros:* Slightly simpler fetch code.
   - *Cons:* Single point of failure if one external service experiences downtime or breaking changes.
3. **Self-hosted GitHub Actions daily scraper committing `public/bcv-rates.json`:**
   - *Pros:* Full control over static asset availability.
   - *Cons:* Pollutes repository git history with daily automated commits and adds scraper maintenance burden against `bcv.org.ve` TLS/HTML changes.

### 2. Quick Lump-Sum vs. Itemized Income Entry Model
1. **Mutually exclusive active mode (`'lump-sum' | 'itemized'`) preserving both drafts in memory (Selected):**
   - *Pros:* Switching between "Monto anual" and "Ingresos detallados" via `<cr-segmented-control>` never discards typed values, while strictly summing only the active mode prevents accidental double-counting. Starts in `lump-sum` for immediate usability and allows 1-click switch to `itemized` (auto-seeding an entry dated to today in `America/Caracas` when empty). Entire draft state consists of plain JSON-serializable primitives ready for `US-007` and `US-008`.
   - *Cons:* Requires slightly more state shape than a single flat list.
2. **Single itemized list only (no separate quick mode):**
   - *Pros:* Single data structure.
   - *Cons:* Adds friction for taxpayers who simply want to enter a single annual gross/net amount and does not cleanly separate quick estimation from transaction-level entry.

### 3. Global Reference Rate & Exchange-Rate Precision
1. **Auto-synced editable Global Reference BCV Rate + 4-decimal rates / 2-decimal currency math (Selected):**
   - *Pros:* Auto-populates from the latest official BCV rate (editable manually with one-click revert). Serves consistently as (a) the conversion rate for the consolidated reference `USD` KPI (`totalIncomeBs / globalReferenceRateBs`), (b) default rate for quick lump-sum `USD` inputs, and (c) non-blocking fallback when a date lookup is unavailable/offline. Direct `Bs` entries never undergo currency conversion (eliminating round-trip rounding distortion), while `USD` entries convert at their individual effective rate (`roundBs(amountUsd * roundRate(rateBs))`).
   - *Cons:* Mixed-date `USD` entries have a reference `USD` consolidated total that reflects the global reference rate rather than the raw sum of historical `USD` amounts; the UI labels this clearly as *"Equivalente referencial en USD"* and optionally displays the raw sum of `USD` entries as supporting context.

## Decision
1. Implement a pure BCV date-resolution and payload-normalization module (`src/domain/bcv-rates.ts`) paired with a resilient browser client/cache service (`src/services/bcv-rates.ts`) using `bcv.today` as primary and `ve.dolarapi.com` as automatic fallback, persisted in `localStorage` under `islr:bcv-rates-v1` (6-hour TTL, stale-cache retention offline, 8-second request timeout).
2. Model income state in `src/domain/income.ts` using a mutually exclusive active mode (`'lump-sum' | 'itemized'`) with dual-layer draft strings and pure reactive consolidation (`consolidateIncome`) following ADR-004's no-`NaN`/no-`Infinity` invariant.
3. Extend `src/domain/numeric.ts` with 4-decimal exchange-rate rounding/formatting (`roundRate`, `formatRate`), safe conversions (`usdToBs`, `bsToUsd`), and deterministic `USD` formatting (`formatUsd`), preserving direct `Bs` entries exactly and using `America/Caracas` timezone for default entry dates.

## Consequences
- Every date lookup in the UI is instantaneous after initial hydration and works seamlessly offline once cached, directly supporting `US-009` offline resilience.
- Weekend, Venezuelan holiday, future-date, offline, and manual-override states are explicitly represented as typed `AppliedRateSource` variants, enabling unambiguous UI badges and auditability in `US-006` and `US-008`.
- `ConsolidatedIncomeSummary` provides a clean, always-valid numeric contract (`totalIncomeBs`, `totalIncomeUt`, `referenceTotalUsd`, `activeEntries`) for `US-004` (Tarifa N° 1 tax calculation), while `IncomeStateDraft` serializes directly as plain JSON for `US-007` local history and `US-008` URL sharing.
