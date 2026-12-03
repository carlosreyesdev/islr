# ADR-010: Hash-Based URL Sharing (`fflate`), Structured Clipboard Summary, and Dedicated Print/PDF Report

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-008, US-009, US-010

## Context
With local working-draft auto-save and named simulation history in place (`US-007`), taxpayers and accountants need three portability workflows in `US-008` while staying 100% client-side with zero backend:
1. **Shareable URL:** Encode the complete simulation state (income entries in `Bs`/`USD`, BCV/manual rates, itemized deductions, rebates, credits, and custom fiscal parameters) into a link compatible with GitHub Pages root (`/`) and subpath (`/<repo>/`) deployments that reconstructs the exact calculation in a fresh browser session without clobbering the recipient's own local draft or history.
2. **One-click structured summary:** Copy a clean Venezuelan Spanish (`es-VE`) text summary to the clipboard with accessible confirmation feedback and a manual-copy fallback when `navigator.clipboard` is unavailable or denied.
3. **Print / Save as PDF:** Produce a clean, high-contrast, properly paginated report via `@media print` / `window.print()` that hides interactive chrome and displays generation timestamp, applied fiscal parameters, input summary, step-by-step breakdown, Tarifa N° 1 brackets, and the SENIAT reference disclaimer.

Four architectural decisions need to be locked in cleanly:
1. **URL transport location, payload serialization, and synchronous compression library.**
2. **Shared-link session isolation and draft protection semantics.**
3. **Clipboard integration, toolbar placement, and manual-copy fallback UX.**
4. **Print / PDF rendering strategy across dark/light themes and Shadow DOM components.**

## Options Considered

### 1. URL Transport Location & Payload Compression
1. **Hash fragment (`#s=1.<base64url>`) + delta/sparse JSON + synchronous raw-DEFLATE via `fflate@^0.8.3` (Selected):**
   - *Pros:*
     - **Privacy-preserving:** URL fragments (`#...`) are never transmitted in HTTP requests, server access logs, or proxy logs, honoring the calculator's strict local-only privacy promise.
     - **Subpath agnostic:** Appending `#s=1.<payload>` to `window.location.origin + window.location.pathname` works identically at `/` and `/<repo>/` on GitHub Pages without interfering with DOM anchor hashes (`#main-content`, `#desglose-calculo`).
     - **Compact & synchronous:** Omitting default `OFFICIAL_FISCAL_PARAMETERS` when uncustomized and omitting untouched empty fields, then compressing with `fflate` (`deflateSync` / `inflateSync`, `strToU8` / `strFromU8`), keeps typical 1–12 entry simulations around 300–900 characters and even 30–50 itemized entries well under 2,000 characters. Synchronous decode enables zero-flicker boot hydration inside `App`'s lazy initializer.
     - **Modern packaging:** `fflate@0.8.3` provides native ESM `exports`, built-in TypeScript declarations, zero subdependencies, standard RFC 1951 DEFLATE, and tree-shakes to ~3 KB gzipped (unlike `lz-string@1.5.0`, which lacks ESM `exports` and bundled `.d.ts` declarations).
   - *Cons:* Adds one small runtime dependency (`fflate@^0.8.3`) and a pure codec module (`src/domain/share-codec.ts`).
2. **Query string (`?s=...`) without compression (Base64URL JSON):**
   - *Pros:* Zero new dependencies.
   - *Cons:* Leaks taxpayer financial state in HTTP request logs; uncompressed JSON with 15+ itemized entries or custom fiscal parameters rapidly exceeds safe cross-client URL lengths (~2,000–4,000 chars).
3. **Browser `CompressionStream('deflate-raw')`:**
   - *Pros:* Zero npm dependencies.
   - *Cons:* Strictly asynchronous (`Promise`), preventing synchronous boot hydration in React `useState(() => ...)` initializers and introducing empty-state flash / race conditions with `useSimulationPersistence`.

### 2. Shared-Link Session Isolation & Draft Protection
1. **Dedicated Shared Preview Mode (`sharedSession`) suspending `islr:draft-v1` auto-save + `<SharedSimulationBanner />` (Selected):**
   - *Pros:*
     - Opening a shared `#s=1....` link hydrates the calculator via `prepareLoadedSimulation` (preserving embedded BCV rate anchors for exact reproducibility) while leaving the recipient's `islr:draft-v1` and `islr:history-v1` completely untouched.
     - Explicit banner actions remove ambiguity: **"Guardar en mi historial"** (saves snapshot and exits shared mode), **"Usar como mi borrador"** (adopts state as local draft, resumes auto-save, clears `#s=` via `history.replaceState`), and **"Volver a mi borrador"** / **"Ir a calculadora limpia"** (restores prior local draft or resets cleanly, resumes auto-save, clears `#s=`).
     - Malformed, truncated, oversized, or unsupported-version `#s=` payloads never throw; they clear the broken hash via `history.replaceState`, display a dismissible Spanish `<cr-alert variant="warning">`, and fall back safely to the existing local draft or clean defaults.
   - *Cons:* Requires a `suspendDraftAutoSave` option in `useSimulationPersistence` and a lightweight `useSharedSimulation` / boot-resolution helper.
2. **Immediately overwrite `islr:draft-v1` upon opening a shared URL:**
   - *Pros:* Simpler state machine.
   - *Cons:* Silently destroys the recipient's in-progress personal tax draft on click, violating the story's edge-case constraint.

### 3. Toolbar Actions & Clipboard Fallback UX
1. **Extend `<SimulationToolbar />` with a portability action group + `<ShareSimulationDialog />` + 1-click Copy Summary with `<ManualCopyDialog />` fallback (Selected):**
   - *Pros:*
     - Keeps `AppHeader` uncluttered (and preserves `ThemeToggle` as the first `<cr-icon-button>` in DOM order).
     - **"Copiar resumen"** executes immediate 1-click `navigator.clipboard.writeText(...)` with accessible `role="status"` confirmation, automatically opening `<ManualCopyDialog />` (readonly `<cr-textarea>` + "Seleccionar todo") whenever Clipboard API access is unavailable or denied.
     - **"Compartir enlace"** opens `<ShareSimulationDialog />` displaying the compact link, character count with explicit length warnings (`> 2,000` compatibility advisory, `> 8,000` unsupported-length warning), local privacy note, 1-click **"Copiar enlace"** action, and an always-selectable readonly `<cr-textarea>` fallback.
     - **"Imprimir / PDF"** triggers `window.print()` directly.
   - *Cons:* Adds two focused `<cr-dialog>` components (`ShareSimulationDialog`, `ManualCopyDialog`) and expands `<SimulationToolbar />` into two visually grouped button clusters on desktop (wrapping cleanly on mobile).
2. **Use `document.execCommand('copy')` silently without manual fallback UI:**
   - *Pros:* Fewer dialog components.
   - *Cons:* `execCommand` is deprecated and still fails in strict sandboxed/permission-denied environments, leaving users with no way to copy.

### 4. Print / Save as PDF Strategy
1. **Dedicated print-only light-DOM `<PrintableTaxReport />` + `src/styles/print.css` backed by `--cr-*` design tokens (Selected):**
   - *Pros:*
     - Avoids `@carlosreyesdev/ui/prose.css` (`.cr-prose` constrains width to `65ch` and sets `table { display: block; width: max-content; overflow-x: auto; }`, which breaks full-width accounting tables and multi-page `thead` repetition in print).
     - Eliminates dark-theme and Shadow DOM print inconsistencies by hiding interactive `.no-print` shell elements under `@media print` and rendering a semantic light-DOM financial statement in high-contrast black-on-white typography (`Roboto` / `Roboto Mono`, `tabular-nums`, `0px` hairline borders).
     - Reuses `buildTaxBreakdownModel` and existing domain formatters directly (zero duplicated tax math), includes generation timestamp (`America/Caracas`), applied fiscal parameters, input summary, 8-step breakdown, Tarifa N° 1 brackets, and legal reference disclaimer, and enforces clean `@page` margins and `break-inside: avoid` pagination.
     - Avoids top-level `<header>`/`<main>`/`<footer>` landmarks inside the hidden print container so screen accessibility trees and `jsdom` tests remain unaffected.
   - *Cons:* Adds one presentational report component (`PrintableTaxReport.tsx`) and `src/styles/print.css`.
2. **Style existing interactive DOM in-place via `@media print`:**
   - *Pros:* No dedicated print component.
   - *Cons:* Fragile across Shadow DOM `<cr-card>` / `<cr-input>` internals and dark mode; lacks generation timestamp and compact non-form input summaries.

## Decision
1. Add runtime dependency **`fflate@^0.8.3`** and create pure domain module **`src/domain/share-codec.ts`** implementing versioned (`SHARE_PAYLOAD_VERSION = 1`) delta/sparse packing, synchronous `deflateSync` / `inflateSync` + Base64URL encoding, strict decode size/schema guards (`MAX_DECODE_HASH_PAYLOAD_LENGTH = 16_000`, `MAX_DECOMPRESSED_BYTES = 256_000`), and URL length classification (`SAFE_SHARE_URL_LENGTH = 2_000`, `MAX_SHARE_URL_LENGTH = 8_000`).
2. Create pure domain module **`src/domain/share-summary.ts`** (`formatSimulationSummaryText`) generating a clean Venezuelan Spanish plain-text report from `SimulationSnapshot`, `ConsolidatedIncomeSummary`, `DeductionComparisonResult`, and `TaxBreakdownModel`.
3. Create side-effect services **`src/services/share-url.ts`** (hash reading/building/clearing via `window.location` & `history.replaceState`) and **`src/services/clipboard.ts`** (guarded `navigator.clipboard.writeText` wrapper with explicit failure classification).
4. Extend **`useSimulationPersistence`** with `suspendDraftAutoSave` and `adoptCurrentDraft`, and integrate shared-link boot & `hashchange` handling in **`App.tsx`** with **`<SharedSimulationBanner />`**.
5. Extend **`<SimulationToolbar />`** with **"Compartir enlace"**, **"Copiar resumen"**, and **"Imprimir / PDF"** actions backed by **`<ShareSimulationDialog />`** and **`<ManualCopyDialog />`** (registering `cr-textarea` in `src/types/cr-elements.d.ts`).
6. Create **`<PrintableTaxReport />`** and **`src/styles/print.css`** (imported in `src/main.tsx` after `global.css`), updating the print timestamp on `beforeprint` and right before `window.print()`.

## Consequences
- Shared links reproduce the exact calculation state (including custom fiscal parameters and anchored BCV rates) across fresh tabs and GitHub Pages subpaths without transmitting financial data to any server.
- Opening a shared URL never overwrites the recipient's local draft or saved history unless they explicitly choose to save or adopt it.
- Corrupted, truncated, oversized, or incompatible shared URLs recover cleanly with a clear Spanish warning and zero uncaught exceptions.
- Clipboard copy works in one click when permitted and always degrades cleanly to a selectable readonly manual-copy dialog otherwise.
- Printing or exporting to PDF produces a crisp, high-contrast 1–2 page Venezuelan ISLR statement regardless of whether the user is viewing the app in dark or light theme.
- All button labels continue to avoid the word `"calcular"`, and `ThemeToggle` remains the first `<cr-icon-button>` in DOM order.
