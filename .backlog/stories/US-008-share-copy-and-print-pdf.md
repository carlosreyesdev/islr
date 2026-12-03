---
id: US-008
title: Share simulation via URL, copy summary, and print/export PDF
epic: Productivity, Persistence & Portability
status: done
priority: medium
depends_on: [US-006]
created_at: 2026-12-01
updated_at: 2026-12-03
---

# US-008: Share simulation via URL, copy summary, and print/export PDF

## User Story
As a taxpayer who needs to review my tax calculation with an accountant or keep a personal record, I want to share my simulation via a URL, copy a formatted summary to the clipboard, and print or save the report as a PDF, so that I can easily communicate and archive my ISLR results.

## Scope
- **In scope:**
  - **Shareable URL:** Generate and copy a shareable link encoding the complete simulation state (compatible with GitHub Pages subpaths). Opening a shared link hydrates the calculator cleanly without overwriting the recipient's saved history, and lets them optionally save it locally.
  - **Copy summary:** One-click copy of a clean, readable structured summary (fiscal year, UT value, income in `Bs`/`USD`/`UT`, selected deduction regime, rebates, withholdings, effective rate, and final balance) with accessible confirmation feedback.
  - **Print / Save as PDF:** Print action and dedicated print styling (`@media print`) producing a clean, high-contrast report that hides interactive navigation/controls and includes the generation date, applied fiscal parameters, full step-by-step breakdown, and reference disclaimer.
- **Out of scope:**
  - Server-side email or messaging delivery.
  - Generating official SENIAT tax return forms (Forma DPN-R-25) with legal filing validity.

## Acceptance Criteria
- [x] Given a complete simulation (including `Bs`/`USD` entries, rates, deductions, rebates, withholdings, and custom fiscal parameters), when the user generates a shareable link and opens it in a fresh browser tab/session, then the calculator reconstructs the exact same state and final tax result.
- [x] Given a shared URL with malformed, truncated, or incompatible parameters, when opened, then the app does not crash, displays a clear notice, and falls back safely to a clean state or existing draft.
- [x] Given the "Copy summary" action, when activated, then the formatted summary is copied to the clipboard and accessible confirmation feedback is shown.
- [x] Given the "Print / Save PDF" action, when the browser print preview opens, then interactive chrome and unneeded controls are hidden, amounts and step-by-step breakdown render cleanly without awkward page-break splits, and fiscal parameters plus the legal disclaimer are included.
- [x] Given a simulation with many entries that could exceed safe browser URL length limits, when generating a shareable link, then the payload is compactly encoded or the user is clearly warned if it exceeds supported length.

## Edge Cases & Constraints
- If `navigator.clipboard` is unavailable or denied by browser permissions, provide a fallback mechanism allowing manual copy of the link or summary text.
- When viewing a simulation opened from a shared URL, display a clear banner indicating it is a shared simulation so the user does not confuse it with their own prior draft (with an option to return to their draft or keep/save the shared one).

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-008: Pure Tax Breakdown View-Model, Semantic Tarifa N° 1 Tables, and Popover Contextual Help](../decisions/ADR-008-tax-breakdown-view-model-bracket-table-and-contextual-help.md)
- [ADR-009: Local Simulation Persistence, Snapshot BCV Rate Anchoring, and History Drawer UX](../decisions/ADR-009-local-simulation-persistence-bcv-anchoring-and-history-ux.md)
- [ADR-010: Hash-Based URL Sharing (`fflate`), Structured Clipboard Summary, and Dedicated Print/PDF Report](../decisions/ADR-010-url-sharing-clipboard-summary-and-print-pdf.md)
- [Architecture Overview](../ARCHITECTURE.md)

### 1. Dependency Addition
- Add runtime dependency **`fflate@^0.8.3`** (`pnpm add fflate`).
  - Native ESM + TypeScript declarations (`deflateSync`, `inflateSync`, `strToU8`, `strFromU8`), zero subdependencies, standard RFC 1951 raw DEFLATE, synchronous execution enabling flicker-free boot hydration inside React lazy state initializers.

### 2. Pure Domain Module — Compact URL Share Codec (`src/domain/share-codec.ts`)

Create **`src/domain/share-codec.ts`** (pure TypeScript — zero DOM, `window`, or React imports; imports `deflateSync`, `inflateSync`, `strFromU8`, `strToU8` from `fflate` and domain types/validators from `./bcv-rates`, `./fiscal-parameters`, `./income`, `./itemized-deductions`, `./simulation`, `./tax-adjustments`).

#### Constants & Contracts
```ts
export const SHARE_HASH_KEY = 's';
export const SHARE_CODEC_VERSION = 1 as const;
/** Soft compatibility threshold for messaging apps & legacy email clients */
export const SAFE_SHARE_URL_LENGTH = 2_000;
/** Hard threshold beyond which browsers/proxies may truncate the URL */
export const MAX_SHARE_URL_LENGTH = 8_000;
/** Defensive limits on untrusted decode inputs */
export const MAX_DECODE_PAYLOAD_LENGTH = 16_000;
export const MAX_DECOMPRESSED_BYTES = 256_000;

export type ShareUrlLengthStatus = 'ok' | 'warning' | 'exceeded';

export interface SharePayloadInput {
  snapshot: SimulationSnapshot;
  /** Optional display name (sanitized & capped at MAX_SIMULATION_NAME_LENGTH) */
  name?: string | null;
}

export interface EncodedSharePayload {
  /** Version-prefixed token placed after `#s=` (e.g. `1.<base64url>`) */
  token: string;
  /** Full hash fragment including `#s=` */
  hash: string;
  /** Encoded character count of `hash` */
  hashLength: number;
  /** Uncompressed compact JSON byte size (diagnostics/testing) */
  rawJsonBytes: number;
  /** Compressed byte size */
  compressedBytes: number;
}

export interface ShareUrlBuildResult {
  url: string;
  hash: string;
  urlLength: number;
  lengthStatus: ShareUrlLengthStatus;
  /** Advisory/error message in Venezuelan Spanish when lengthStatus !== 'ok' */
  lengthNotice: string | null;
}

export type DecodeShareErrorCode =
  | 'empty'
  | 'unsupported-version'
  | 'oversized'
  | 'corrupted'
  | 'invalid-schema';

export type DecodeSharePayloadResult =
  | {
      ok: true;
      snapshot: SimulationSnapshot;
      name: string | null;
    }
  | {
      ok: false;
      errorCode: DecodeShareErrorCode;
      message: string;
    };
```

#### Delta / Sparse Wire Format (`v1`)
To keep URLs compact even for multi-entry itemized simulations:
- Encode a short-key object (`CompactShareEnvelopeV1`):
  - `v: 1` (codec version)
  - `n?: string` (optional simulation name, omitted when null/empty)
  - `fp?: FiscalParameters` (**omitted entirely** when `!isFiscalParametersCustomized(snapshot.fiscalParameters)`; included verbatim when customized so custom UT, brackets, thresholds, or rebates reconstruct identically)
  - `i`: compact income block:
    - `m`: `'l' | 'i'` (`'lump-sum'` | `'itemized'`)
    - `g?`: `[rateDraft, isManualOverride ? 1 : 0, lastValidRateBs]` (omitted if empty & non-manual)
    - `l?`: compact dated monetary tuple `[currency === 'USD' ? 1 : 0, date, amountDraft, rateDraft, isManualRate ? 1 : 0, lastValidManualRateBs]` (omitted if `amountDraft === ''` and `!isManualRate` and `currency === 'Bs'`)
    - `e?`: array of compact entry tuples `[id, description, currency === 'USD' ? 1 : 0, date, amountDraft, rateDraft, isManualRate ? 1 : 0, lastValidManualRateBs]` (omitted when empty)
  - `d?`: compact deductions block (omitted when `regimeSelection === 'auto'`, `housingType === 'none'`, and all 5 fields are untouched defaults):
    - `r?`: `'a' | 's' | 'i'` (omitted if `'auto'`)
    - `h?`: `'n' | 'm' | 'r'` (omitted if `'none'`)
    - `f?`: sparse map keyed by `'e' | 'h' | 'm' | 'g' | 't'` (`education`, `hcmInsurance`, `medicalServices`, `mortgage`, `rent`) storing dated monetary tuples only for non-default fields
  - `a?`: compact adjustments block (omitted when dependents is `'0'`, all credits empty/default, and gross override disabled/empty):
    - `dc?`: `dependentCountDraft`
    - `w?` / `av?` / `pc?`: compact monetary adjustment tuple `[currency === 'USD' ? 1 : 0, amountDraft, rateDraft, isManualRate ? 1 : 0, lastValidManualRateBs]`
    - `go?`: `[enabled ? 1 : 0, currency === 'USD' ? 1 : 0, amountDraft, rateDraft, isManualRate ? 1 : 0, lastValidManualRateBs]`
  - `b?`: compact BCV anchor block (omitted when `referenceRateBs === null`, `dateRates.length === 0`, and no `fallbackFieldRates`):
    - `r?`: `referenceRateBs`
    - `rd?`: `referenceRateDate`
    - `p?`: `Array<[IsoDateString, number]>` (`dateRates` tuples `[date, rateBs]`)
    - `fb?`: `Record<string, number>` (`fallbackFieldRates`)
- **Compression & Base64URL:**
  - `deflateSync(strToU8(JSON.stringify(compact)), { level: 9 })` -> Base64URL (`+` -> `-`, `/` -> `_`, strip `=`).
  - Prefix with `${SHARE_CODEC_VERSION}.` so token is `1.<base64url>` and hash is `#s=1.<base64url>`.
- **Decoding & Defensive Validation (`decodeShareToken(token)`):**
  1. Reject empty tokens (`'empty'`) and tokens longer than `MAX_DECODE_PAYLOAD_LENGTH` (`'oversized'`).
  2. Parse version prefix before `.`: if missing or not a valid integer, return `'corrupted'`; if integer !== `1`, return `'unsupported-version'` with a clear Spanish message.
  3. Validate Base64URL alphabet (`/^[A-Za-z0-9\-_]+$/`) and decode bytes inside `try/catch` (`'corrupted'`).
  4. Decompress with `inflateSync(bytes)` inside `try/catch`; verify `decompressed.byteLength <= MAX_DECOMPRESSED_BYTES` (`'oversized'`).
  5. Parse JSON (`'corrupted'`), expand sparse fields back into a full candidate `SimulationSnapshot` using `createDefaultFiscalParameters()`, `createInitialIncomeState()`, `createInitialItemizedDeductionsDraft()`, `createInitialTaxAdjustmentsDraft()`, and pass through `migrateSimulationSnapshot` + `validateSimulationSnapshot` from `src/domain/simulation.ts` (`'invalid-schema'` if null).
- **URL Length Evaluation (`buildShareUrl(baseUrl, encoded)`):**
  - Strips any existing hash/query from `baseUrl` cleanly (`baseUrl.split('#')[0]`), appends `#s=<token>`.
  - Classifies `urlLength`:
    - `<= SAFE_SHARE_URL_LENGTH` (`2,000`): `'ok'`, `lengthNotice: null`.
    - `<= MAX_SHARE_URL_LENGTH` (`8,000`): `'warning'`, notice explaining the link is valid for modern browsers but may be truncated by some messaging apps due to the number of entries.
    - `> MAX_SHARE_URL_LENGTH` (`8,000`): `'exceeded'`, notice warning that the simulation exceeds the safe URL length limit and recommending copying the text summary, printing/saving PDF, or reducing entries.

### 3. Pure Domain Module — Plain-Text Summary Formatter (`src/domain/share-summary.ts`)

Create **`src/domain/share-summary.ts`** (pure TypeScript — zero DOM/browser imports; reuses `formatBs`, `formatUsd`, `formatUt`, `formatPercent`, `formatRate` from `./numeric`, `formatEffectiveDateEsVe` from `./fiscal-parameters`, `formatSavedTimestampEsVe` from `./simulation`, and `TaxBreakdownModel` from `./tax-breakdown`).

```ts
export interface FormatSummaryInput {
  simulationName: string | null;
  fiscalParameters: FiscalParameters;
  isFiscalCustomized: boolean;
  incomeSummary: ConsolidatedIncomeSummary;
  comparison: DeductionComparisonResult;
  breakdown: TaxBreakdownModel;
  generatedAt?: Date;
}

export function formatSimulationSummaryText(input: FormatSummaryInput): string;
```

Structured Venezuelan Spanish (`es-VE`) output sections:
1. **Header:**
   - `RESUMEN DE CÁLCULO ISLR — VENEZUELA (TARIFA N° 1)`
   - Simulation label (if named) + `Ejercicio fiscal: <year>` + `Fecha de generación: DD/MM/AAAA · HH:MM (America/Caracas)`
2. **Parámetros aplicados:**
   - `Valor de la UT: Bs. XX,XX (<gazetteReference>)` (+ `(Personalizados)` if customized)
   - `Tasa BCV de referencia: Bs. XX,XX / USD (<date>)` or `Manual` / `No disponible`
3. **Resumen del cálculo:**
   - `Enriquecimiento neto anual: Bs. ... | ... UT (| US$ ...)` (plus Art. 77 gross income line if overridden)
   - `Régimen aplicado: Desgravamen único / Desgravamen detallado (Bs. ... | ... UT)` (+ savings vs. alternative regime when itemized has data and `!comparison.isTie`)
   - `Enriquecimiento neto gravable: Bs. ... | ... UT`
   - `Impuesto según Tarifa N° 1: Bs. ... | ... UT` (plus matched bracket number, rate %, subtrahend UT when applicable)
   - `Rebajas de impuesto (Art. 61): - Bs. ... | ... UT` (Personal + N cargas familiares)
   - `Impuesto del ejercicio: Bs. ... | ... UT`
   - `Retenciones, anticipos y créditos: - Bs. ... | ... UT` (itemized inline if > 0)
   - `Tasa efectiva: X,XX% · Tasa marginal: X,XX%`
   - `Obligación de declarar (Art. 77): Obligado a declarar / Por debajo del umbral obligatorio`
4. **Resultado final:**
   - Clearly labeled `IMPUESTO A PAGAR:` / `SALDO A FAVOR (CRÉDITO FISCAL):` / `RESULTADO FINAL: Sin impuesto a pagar (Bs. 0,00)` with `Bs.`, `UT`, and `USD` (when reference rate available).
5. **Aviso legal:**
   - Concise reference-only disclaimer mentioning SENIAT and Tarifa N° 1.

### 4. Browser Side-Effect Services

#### 4.1 `src/services/share-url.ts`
Isolates `window.location` and `window.history` access with full guards:
- `extractShareTokenFromHash(hash: string): string | null`:
  - Matches `#s=<token>` (or `#...&s=<token>` if ever combined), ignores DOM anchor hashes (`#main-content`, `#desglose-calculo`), returns raw token string or `null`.
- `readShareStateFromLocation(locationLike?: Pick<Location, 'hash'>): { hasShareParam: boolean; decoded: DecodeSharePayloadResult | null }`:
  - Synchronously extracts and decodes the current hash via `decodeShareToken`.
- `getShareBaseUrl(locationLike?: Pick<Location, 'origin' | 'pathname'>): string`:
  - Builds `${origin}${pathname}` (preserves GitHub Pages subpaths like `/islr/` cleanly, drops query/hash).
- `clearShareHashFromUrl(win?: Window): void`:
  - Uses `window.history.replaceState(null, '', window.location.pathname + window.location.search)` wrapped in `try/catch` so clearing `#s=...` does not reload the page or push duplicate history entries.

#### 4.2 `src/services/clipboard.ts`
Isolates `navigator.clipboard`:
```ts
export type ClipboardWriteFailureReason = 'unavailable' | 'denied' | 'failed';

export type ClipboardWriteResult =
  | { ok: true }
  | { ok: false; reason: ClipboardWriteFailureReason };

export async function copyTextToClipboard(
  text: string,
  nav?: Partial<Pick<Navigator, 'clipboard'>>,
  isSecureContextOverride?: boolean,
): Promise<ClipboardWriteResult>;
```
- Checks secure context (`isSecureContextOverride ?? (typeof window !== 'undefined' ? window.isSecureContext : true)`) and `typeof clipboard?.writeText === 'function'`.
- Wraps `await clipboard.writeText(text)` in `try/catch`; maps `DOMException` with `name === 'NotAllowedError'` or `'SecurityError'` to `'denied'`, missing API to `'unavailable'`, and other errors to `'failed'`.

### 5. Persistence & Boot State Integration (`src/hooks/useSimulationPersistence.ts` & `src/app/App.tsx`)

#### Updates to `src/hooks/useSimulationPersistence.ts`
- Add optional `suspendDraftAutoSave?: boolean` to `UseSimulationPersistenceOptions` (defaults to `false`).
  - When `suspendDraftAutoSave === true`:
    - Skip scheduling/flushing `islr:draft-v1` writes in the auto-save `useEffect` and `pagehide`/`beforeunload` handler.
    - Expose `autoSaveStatus` clearly (toolbar shows shared-preview status instead of local auto-save while in shared mode).
    - Keep `saveSimulation`, `loadSimulation`, `renameSimulation`, `duplicateSimulation`, `deleteSimulation` fully functional against `islr:history-v1`.
- Add `showFeedbackNotice(notice: FeedbackNotice): void` to `UseSimulationPersistenceResult` so `App.tsx` can surface unified accessible `role="status"` confirmations (e.g., `"Resumen copiado al portapapeles."`, `"Enlace compartido copiado al portapapeles."`, `"Simulación compartida adoptada como tu borrador local."`).

#### Shared Session Boot & Lifecycle in `src/app/App.tsx`
1. **Synchronous boot resolution:**
   - Call `readInitialSimulationBootState()` (reads `islr:draft-v1` & `islr:history-v1`).
   - Call `readShareStateFromLocation()` once inside a lazy initializer:
     - **Case A (`hasShareParam === false`):** Normal US-007 local draft boot.
     - **Case B (`hasShareParam === true && decoded.ok === true`):**
       - Prepare initial state using `prepareLoadedSimulation(decoded.snapshot, null)`.
       - Hydrate `useFiscalParameters`, `useIncomeEntries`, `useDeductions`, `useTaxAdjustments`, and `snapshotBcvPoints` from the shared snapshot.
       - Set `sharedSession = { active: true, sharedName: decoded.name, hasPriorLocalDraft: bootState.initialDraftEnvelope !== null }`.
       - Pass `suspendDraftAutoSave: sharedSession.active` to `useSimulationPersistence`.
     - **Case C (`hasShareParam === true && decoded.ok === false`):**
       - Hydrate from `bootState.initialDraftEnvelope` (existing local draft) or clean defaults.
       - Store `shareErrorNotice = { heading: 'Enlace compartido no válido', message: decoded.message }` and clear the malformed `#s=` hash in a mount `useEffect` via `clearShareHashFromUrl()`.
2. **Same-tab `hashchange` listener:**
   - Listen to `window.addEventListener('hashchange', ...)`: if the new hash contains `#s=...`, decode it via `readShareStateFromLocation()`:
     - If valid: hydrate calculator via `prepareLoadedSimulation(decoded.snapshot, bcv.series)`, activate `sharedSession`, clear any `shareErrorNotice`.
     - If invalid: clear broken hash via `clearShareHashFromUrl()` and display `shareErrorNotice` without altering current calculator state.
3. **Banner Actions (`<SharedSimulationBanner />`):**
   - **"Guardar en mi historial":** Opens `SaveSimulationDialog` (pre-filled with `sharedSession.sharedName` if provided). On save completion, persists to `islr:history-v1`, exits `sharedSession` (`active: false`), clears `#s=` via `clearShareHashFromUrl()`, and resumes normal auto-save linked to the newly saved simulation.
   - **"Usar como mi borrador":** Exits `sharedSession`, clears `#s=` via `clearShareHashFromUrl()`, resumes auto-save (which immediately persists the current shared state into `islr:draft-v1`), and displays confirmation feedback.
   - **"Volver a mi borrador"** (if prior local draft exists in `islr:draft-v1`) / **"Ir a calculadora limpia"** (if none): Re-reads `readDraftEnvelope()` from `localStorage` (falling back to `bootState.initialDraftEnvelope` or clean defaults), restores all 4 hooks + `snapshotBcvPoints`, exits `sharedSession`, clears `#s=` via `clearShareHashFromUrl()`, and shows info feedback.
4. **Loading a saved simulation from History Drawer while in Shared Preview Mode:**
   - Exits `sharedSession`, clears `#s=` via `clearShareHashFromUrl()`, loads the chosen history item normally, and resumes auto-save.

### 6. UI Components & Design System Mapping

Register `CrTextarea` from `@carlosreyesdev/ui/textarea` in **`src/types/cr-elements.d.ts`** (`'cr-textarea'` intrinsic element with `oncr-input`, `oncr-change`).

#### 6.1 Extend `src/components/SimulationToolbar.tsx` & `SimulationToolbar.module.css`
- Keep local persistence actions (`Guardar simulación`, `Historial (N)`, `Nueva simulación`) and add a visually separated portability group:
  - `Compartir enlace` (`<cr-button variant="outline" size="sm">`)
  - `Copiar resumen` (`<cr-button variant="outline" size="sm">`)
  - `Imprimir / PDF` (`<cr-button variant="ghost" size="sm">`)
- Add `isSharedPreview?: boolean` prop so when viewing a shared link, the badge reads `"Vista previa compartida"` (or the shared simulation name with a `mint` badge) and status copy reads `"Borrador local protegido (auto-guardado pausado)"`.
- Preserve `ThemeToggle` as the first `<cr-icon-button>` in DOM order and ensure zero button labels contain `"calcular"`.
- Ensure clean wrapping with zero horizontal overflow at `360px`, `768px`, and `1280px`.

#### 6.2 `src/components/SharedSimulationBanner.tsx` & `SharedSimulationBanner.module.css`
- Rendered at top of `<main>` workspace stack (below toolbar, above `FiscalSummaryBar`) only when `sharedSession.active === true`.
- Uses `<cr-alert variant="info" heading="Estás viendo una simulación compartida" data-testid="shared-simulation-banner">`:
  - Clarifies in Venezuelan Spanish that the user's own local draft and saved history have **not** been modified.
  - Action row inside alert slot:
    - `<cr-button variant="primary" size="sm">Guardar en mi historial</cr-button>`
    - `<cr-button variant="outline" size="sm">Usar como mi borrador</cr-button>`
    - `<cr-button variant="ghost" size="sm">{hasPriorLocalDraft ? 'Volver a mi borrador' : 'Ir a calculadora limpia'}</cr-button>`

#### 6.3 `src/components/ShareSimulationDialog.tsx` & `ShareSimulationDialog.module.css`
- `<cr-dialog open={open} heading="Compartir simulación por enlace" oncr-close={onClose} data-testid="share-simulation-dialog">`:
  - Receives `shareResult: ShareUrlBuildResult | null`, `onCopyLink: () => Promise<void>`, `copyStatus: 'idle' | 'copied' | 'fallback'`, `onOpenCopySummary: () => void`, `onPrint: () => void`.
  - Displays:
    - Privacy note (`"Los datos se codifican localmente en el fragmento del enlace (#s=...) y nunca pasan por servidores."`).
    - Length warning `<cr-alert variant="warning">` when `lengthStatus === 'warning'` (`> 2,000` chars) or `<cr-alert variant="danger">` when `lengthStatus === 'exceeded'` (`> 8,000` chars) with guidance to copy summary or print PDF.
    - Readonly `<cr-textarea label="Enlace compartible" value={shareResult.url} rows={3} readonly resize="none" />` (always selectable for manual copy; displays inline hint when clipboard fallback triggers: `"No pudimos copiar automáticamente. Selecciona el texto y usa Ctrl+C / Cmd+C."`).
    - Character count metadata (`{urlLength} caracteres · Compactado localmente`).
    - Inline `role="status" aria-live="polite"` confirmation when copied inside the dialog.
    - Footer actions: `"Seleccionar enlace"` (focuses & selects inner textarea via Shadow DOM/element helper), `"Cerrar"`, and primary `"Copiar enlace"` (disabled only if `lengthStatus === 'exceeded'`? Actually allow manual copy or keep enabled with warning—better: keep enabled when `ok` or `warning`, and when `exceeded` show `"Copiar de todos modos"` or offer `"Copiar resumen"` as alternative so users are clearly warned without losing escape hatches).

#### 6.4 `src/components/ManualCopyDialog.tsx` & `ManualCopyDialog.module.css`
- `<cr-dialog open={open} heading={heading} oncr-close={onClose} data-testid="manual-copy-dialog">`:
  - Opened automatically whenever 1-click **"Copiar resumen"** receives `{ ok: false }` from `copyTextToClipboard` (`unavailable` / `denied` / `failed`).
  - Explains clearly in Spanish why automatic copy failed and instructs the user to press `Ctrl+C` / `Cmd+C`.
  - Displays readonly `<cr-textarea label="Resumen formateado" value={text} rows={12} readonly resize="vertical" />` + `"Seleccionar todo"` button + `"Cerrar"` button.

#### 6.5 `src/components/SaveSimulationDialog.tsx` (minor enhancement)
- Accept optional `initialName?: string | null` prop so saving from Shared Preview Mode pre-fills the shared simulation's name (when present) instead of always overriding with the timestamp default.

#### 6.6 `src/components/PrintableTaxReport.tsx` & `src/styles/print.css`
- Create **`src/components/PrintableTaxReport.tsx`** (pure semantic light-DOM HTML `<article className="print-report" data-testid="printable-tax-report">` — intentionally avoids `<header>`/`<main>`/`<footer>` top-level landmark roles so screen landmark queries remain unique, and intentionally avoids `.cr-prose` per ADR-010):
  - Props:
    - `simulationName: string | null`
    - `isSharedPreview: boolean`
    - `generatedAt: Date`
    - `fiscalParameters: FiscalParameters`
    - `isFiscalCustomized: boolean`
    - `incomeState: IncomeStateDraft`
    - `incomeSummary: ConsolidatedIncomeSummary`
    - `deductionsDraft: ItemizedDeductionsDraft`
    - `resolvedDeductions: ResolvedItemizedDeductions`
    - `adjustmentsDraft: TaxAdjustmentsDraft`
    - `resolvedAdjustments: ResolvedTaxAdjustments`
    - `comparison: DeductionComparisonResult`
    - `breakdown: TaxBreakdownModel`
  - Sections (all clean accounting layout):
    1. **Report masthead** (`div.print-masthead`): Title `"Reporte de Cálculo ISLR — Persona Natural Residente (Tarifa N° 1)"`, Simulation name / `"Borrador local"` / `"Simulación compartida"`, Generation date/time (`America/Caracas`), Fiscal year & `"Valores oficiales"` / `"Parámetros personalizados"` pill.
    2. **Executive outcome block** (`section.print-section.print-avoid-break`): Primary final balance (`Impuesto a pagar` / `Saldo a favor` / `Sin impuesto a pagar` in `Bs.`, `UT`, `USD`), active deduction regime + savings note if itemized comparison differs, effective & marginal tax rates, Art. 77 mandatory filing assessment.
    3. **Applied fiscal parameters & BCV reference** (`section.print-section.print-avoid-break`): Compact 2-column definition grid (UT value & Gazette reference, single deduction UT/Bs, personal & dependent rebates, Art. 77 thresholds, global BCV reference rate & date/source).
    4. **Entered data summary** (`section.print-section`):
       - Income: either compact lump-sum row or itemized entries table (`Fecha`, `Concepto`, `Monto original`, `Tasa aplicada`, `Equivalente Bs.`) with totals row and `thead { display: table-header-group; }`.
       - Itemized deductions table (rendered conditionally only when `resolvedDeductions.totalDeductionBs > 0`, showing category, entered amount, cap if applicable, and deductible `Bs.` / `UT`).
       - Rebates & credits compact row (dependent count, withholdings, advances, prior credits, and Art. 77 gross income override if enabled).
    5. **Step-by-step calculation breakdown (8 steps)** (`section.print-section.print-avoid-break`): Semantic `<table>` directly rendering `breakdown.steps` (`Paso`, `Concepto y fórmula`, `UT`, `Bs.`, `USD`), highlighting step 6 (`Impuesto del ejercicio`) and step 8 (final balance).
    6. **Tarifa N° 1 progressive scale (Art. 50)** (`section.print-section.print-avoid-break`): Semantic `<table>` directly rendering `breakdown.brackets` (`Tramo`, `Rango en UT`, `Rango en Bs.`, `Alícuota`, `Sustraendo`), highlighting the active bracket row with bold typography and left accent rule.
    7. **Reference legal disclaimer** (`div.print-disclaimer.print-avoid-break`): Crisp framed disclaimer clarifying reference-only nature, Tarifa N° 1 applicability, local browser execution, and that it does not replace official SENIAT filing (`"No constituye asesoría fiscal ni contable profesional, ni sustituye la declaración oficial ante el SENIAT."` — distinct wording from `AppFooter` so `jsdom` text queries never collide).
- Create **`src/styles/print.css`** (imported in `src/main.tsx` right after `./styles/global.css`):
  - On screen (`@media screen` / default): `.print-report { display: none; }`.
  - Under `@media print`:
    - `@page { size: auto; margin: 12mm 14mm; }`
    - Override root canvas & `--cr-*` tokens to high-contrast light/black-on-white values (`background: #ffffff !important; color: #0a0a0a !important; color-scheme: light !important;`) regardless of `data-theme="dark"`.
    - Hide interactive shell chrome (`.no-print`, `.skip-link`, `header`, `footer`, `cr-drawer`, `cr-dialog`, `cr-popover`, `cr-tooltip`).
    - Show `.print-report { display: block !important; }` with `Roboto` body (`9.5pt`), `Roboto Mono` headings/KPIs/tabular numerals (`font-variant-numeric: tabular-nums`), `1px solid #2b2b2b` / `#bcc6cf` hairline borders, `break-inside: avoid` on `.print-avoid-break` and `tr`, `break-after: avoid` on section `h2` headings, and `thead { display: table-header-group; }`.
- In `App.tsx`:
  - Maintain `printedAt` state (`useState(() => new Date())`), refresh on `window` `'beforeprint'` event and right before invoking `window.print()` so both button click and `Ctrl/Cmd+P` display an exact up-to-date timestamp.
  - Wrap the interactive shell (`<AppHeader />`, `<main>`, `<AppFooter />`, drawers, dialogs) with `.no-print` classes and render `<PrintableTaxReport />` as a sibling inside `<div className={styles.shell}>`.

### 7. Files to Create or Modify
- **Modify:**
  - `package.json` & `pnpm-lock.yaml` (add `fflate@^0.8.3`)
  - `src/types/cr-elements.d.ts` (register `cr-textarea`)
  - `src/main.tsx` (import `./styles/print.css`)
  - `src/hooks/useSimulationPersistence.ts` (add `suspendDraftAutoSave`, `showFeedbackNotice`)
  - `src/components/SaveSimulationDialog.tsx` (add optional `initialName`)
  - `src/components/SimulationToolbar.tsx` & `src/components/SimulationToolbar.module.css` (add Share, Copy summary, Print/PDF actions + shared preview badge/status)
  - `src/app/App.tsx` (shared URL boot & `hashchange` handling, shared preview mode + banner, 1-click copy summary + fallback dialog, share dialog, print trigger + `<PrintableTaxReport />`)
  - `src/app/App.test.tsx` (add integration tests for shared URL boot/fallback, copy summary, and print trigger)
- **Create:**
  - `src/domain/share-codec.ts` & `src/domain/share-codec.test.ts`
  - `src/domain/share-summary.ts` & `src/domain/share-summary.test.ts`
  - `src/services/share-url.ts` & `src/services/share-url.test.ts`
  - `src/services/clipboard.ts` & `src/services/clipboard.test.ts`
  - `src/components/SharedSimulationBanner.tsx` & `src/components/SharedSimulationBanner.module.css`
  - `src/components/ShareSimulationDialog.tsx` & `src/components/ShareSimulationDialog.module.css`
  - `src/components/ManualCopyDialog.tsx` & `src/components/ManualCopyDialog.module.css`
  - `src/components/PrintableTaxReport.tsx` & `src/components/PrintableTaxReport.test.tsx`
  - `src/styles/print.css`
  - `e2e/share-copy-print.spec.ts`

## Implementation Subtasks
- [x] **T1:** Add `fflate@^0.8.3` dependency via `pnpm add fflate` and register `CrTextarea` (`cr-textarea`) in `src/types/cr-elements.d.ts`.
- [x] **T2:** Implement pure URL share codec in `src/domain/share-codec.ts` (delta/sparse v1 packing, `fflate` synchronous `deflateSync`/`inflateSync` + Base64URL, defensive size/version/schema validation through `validateSimulationSnapshot`, and `SAFE_SHARE_URL_LENGTH`/`MAX_SHARE_URL_LENGTH` evaluation) with comprehensive unit tests in `src/domain/share-codec.test.ts`.
- [x] **T3:** Implement pure Venezuelan Spanish plain-text summary formatter in `src/domain/share-summary.ts` covering fiscal parameters, BCV reference, income (`Bs`/`USD`/`UT`), deduction regime & savings, rebates, credits, effective/marginal rates, Art. 77 status, final balance, and SENIAT disclaimer, with unit tests in `src/domain/share-summary.test.ts`.
- [x] **T4:** Implement browser services `src/services/share-url.ts` (hash extraction, subpath-safe URL construction, `history.replaceState` hash cleanup) and `src/services/clipboard.ts` (guarded `navigator.clipboard.writeText` with explicit failure reasons), with unit tests in `src/services/share-url.test.ts` and `src/services/clipboard.test.ts`.
- [x] **T5:** Extend `src/hooks/useSimulationPersistence.ts` with `suspendDraftAutoSave` (protecting `islr:draft-v1` while in shared preview mode) and `showFeedbackNotice`, updating `src/hooks/useSimulationPersistence.test.ts` to cover draft suspension and resumption.
- [x] **T6:** Build `<SharedSimulationBanner />`, `<ShareSimulationDialog />`, and `<ManualCopyDialog />` (plus optional `initialName` support in `SaveSimulationDialog.tsx`) using `@carlosreyesdev/ui` components (`<cr-alert>`, `<cr-dialog>`, `<cr-textarea>`, `<cr-button>`), and extend `<SimulationToolbar />` with **"Compartir enlace"**, **"Copiar resumen"**, **"Imprimir / PDF"** actions and shared-preview indicator.
- [x] **T7:** Build `<PrintableTaxReport />` (`src/components/PrintableTaxReport.tsx`) and `src/styles/print.css` (imported in `src/main.tsx`), covering high-contrast `@media print` styling across dark/light themes, `@page` margins, `break-inside: avoid` rules, generation date (`America/Caracas`), fiscal parameters, entered data summary, 8-step breakdown, Tarifa N° 1 brackets, and reference disclaimer, with unit tests in `src/components/PrintableTaxReport.test.tsx`.
- [x] **T8:** Wire shared-URL synchronous boot hydration, `hashchange` listener, banner actions (save to history / adopt as draft / return to prior draft or clean state), 1-click copy summary with fallback dialog, share link dialog, and print trigger (`beforeprint` + `window.print()`) in `src/app/App.tsx`, and add integration tests in `src/app/App.test.tsx`.
- [x] **T9:** Add Playwright browser E2E suite `e2e/share-copy-print.spec.ts` verifying URL round-trip on both `/` and `/islr/` subpath, shared preview isolation (prior draft & history preserved), malformed/truncated URL recovery, URL length warning on high-entry simulations, 1-click clipboard copy & permission-denied manual fallback, and `@media print` report rendering (`page.emulateMedia({ media: 'print' })`) from dark mode.

## Verification Plan

### Unit & Component Tests (`pnpm test`)
1. **`src/domain/share-codec.test.ts`:**
   - Round-trip fidelity for complete simulations: `lump-sum` and `itemized` modes, `Bs`/`USD` entries, historical BCV anchors + fallback rates, itemized deductions (including housing mutual exclusion), dependents, tax credits, Art. 77 gross override, and customized fiscal parameters (UT + brackets).
   - Default fiscal parameters are delta-omitted (verifying significantly smaller payload than raw JSON).
   - Malformed, truncated, invalid Base64URL, non-JSON, decompression-corrupted, unsupported version (`2.<payload>`), oversized (`> MAX_DECODE_PAYLOAD_LENGTH`), and invalid-schema payloads all return `{ ok: false, errorCode, message }` without throwing.
   - `buildShareUrl` classifies `'ok'` (`<= 2,000`), `'warning'` (`2,001..8,000`), and `'exceeded'` (`> 8,000`) with clear Spanish notices.
2. **`src/domain/share-summary.test.ts`:**
   - Formats payable, credit, and zero-tax outcomes accurately in `es-VE` (`Bs.`, `UT`, `USD`, `%`).
   - Includes fiscal year, UT value, BCV reference rate, active regime & itemized savings (when applicable), rebates, withholdings/credits, effective/marginal rates, Art. 77 status, generation timestamp, and SENIAT disclaimer.
   - Handles missing BCV rate (`USD` unavailable) cleanly without `NaN` or `undefined`.
3. **`src/services/share-url.test.ts` & `src/services/clipboard.test.ts`:**
   - `extractShareTokenFromHash` parses `#s=1.abc` and ignores `#main-content` / `#desglose-calculo`.
   - `getShareBaseUrl` preserves `/` and `/islr/` subpaths while stripping query/hash.
   - `copyTextToClipboard` succeeds with mocked `navigator.clipboard.writeText`, returns `'unavailable'` when API missing or insecure context, and returns `'denied'` on `NotAllowedError`.
4. **`src/hooks/useSimulationPersistence.test.ts`:**
   - When `suspendDraftAutoSave: true`, editing inputs does NOT overwrite `islr:draft-v1` (even after debounce & `pagehide`).
   - When `suspendDraftAutoSave` switches back to `false`, subsequent or adopted changes auto-save normally.
5. **`src/components/PrintableTaxReport.test.tsx` & `src/app/App.test.tsx`:**
   - `<PrintableTaxReport />` renders generation date, applied fiscal parameters, income/deductions/credits summary, all 8 breakdown steps, all 8 Tarifa N° 1 brackets (highlighting active row), and reference disclaimer.
   - `App.test.tsx` verifies: valid `#s=` boot enters shared preview mode without overwriting `islr:draft-v1`, banner actions ("Volver a mi borrador", "Usar como mi borrador", "Guardar en mi historial"), malformed `#s=` fallback notice, 1-click copy summary confirmation & fallback manual copy dialog, and zero regression on existing landmark/theme/history tests.

### Browser E2E Tests (`pnpm test:e2e`)
- **`e2e/share-copy-print.spec.ts`:**
  1. **AC1 (Full round-trip + GitHub Pages subpath):** Build a complex simulation (custom UT, itemized `Bs`/`USD` entries with BCV rates, itemized deductions, 2 dependents, withholdings), generate shareable link via **"Compartir enlace"**, open link in a fresh browser context at both `/` and `/islr/`, and verify exact reconstruction of inputs, BCV rates, and final ISLR result even offline.
  2. **Shared preview isolation & banner actions:** With an existing personal draft + saved history item in `localStorage`, open a shared URL -> verify `<SharedSimulationBanner />` appears -> reload/check `localStorage` to prove personal draft & history are untouched -> click **"Volver a mi borrador"** and verify personal draft restores cleanly and `#s=` is cleared; repeat with **"Guardar en mi historial"** and **"Usar como mi borrador"**.
  3. **AC2 (Malformed / truncated / incompatible URLs):** Open `#s=1.corrupted!!!`, `#s=99.abc`, and truncated valid links -> verify zero console/page errors, warning `<cr-alert>` is displayed, and app falls back safely to existing draft / clean state.
  4. **AC3 & Clipboard fallback:** Click **"Copiar resumen"** with clipboard granted -> verify clipboard contents contain structured summary and accessible status notice appears; override `navigator.clipboard.writeText` to reject with `NotAllowedError` -> verify `<ManualCopyDialog />` opens with full selectable summary text.
  5. **AC4 (Print / Save PDF via `page.emulateMedia({ media: 'print' })`):** Starting in **dark theme**, emulate print media -> verify interactive chrome (`header`, `footer`, `[data-testid="simulation-toolbar"]`, input sections) is hidden, `[data-testid="printable-tax-report"]` is visible with light high-contrast background (`rgb(255, 255, 255)`), generation date, applied fiscal parameters, all 8 breakdown steps, Tarifa N° 1 brackets, and SENIAT disclaimer, and verify clicking **"Imprimir / PDF"** invokes `window.print()`.
  6. **AC5 (Large simulation URL length handling):** Generate a simulation with many itemized entries -> verify compact encoding keeps realistic payloads compact and verify the length warning alert triggers cleanly when URL exceeds threshold.
  7. **Responsive & contract invariants:** Zero horizontal overflow at `360x800`, `768x1024`, `1280x800`, `ThemeToggle` remains first `<cr-icon-button>`, and zero buttons match `/calcular/i`.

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
- **Created files:**
  - `src/domain/share-codec.ts` & `src/domain/share-codec.test.ts` — pure versioned (`v1`) delta/sparse URL share codec backed by `fflate` (`deflateSync` + bounded streaming `Inflate`) and pure Base64URL encoding (`#s=1.<payload>`), strict decode limits (`MAX_DECODE_PAYLOAD_LENGTH = 16_000`, `MAX_DECOMPRESSED_BYTES = 256_000`) validated through `migrateSimulationSnapshot`, and URL length classification (`SAFE_SHARE_URL_LENGTH = 2_000`, `MAX_SHARE_URL_LENGTH = 8_000`).
  - `src/domain/share-summary.ts` & `src/domain/share-summary.test.ts` — pure Venezuelan Spanish (`es-VE`) plain-text summary formatter (`formatSimulationSummaryText`) covering fiscal parameters, BCV reference, income (`Bs`/`USD`/`UT`), deduction regime & savings, rebates, credits, effective/marginal rates, Art. 77 filing status, final outcome, and SENIAT disclaimer.
  - `src/services/share-url.ts` & `src/services/share-url.test.ts` — guarded URL hash extraction (`extractShareTokenFromHash`), synchronous location decoding (`readShareStateFromLocation`), GitHub Pages subpath-safe base URL resolution (`getShareBaseUrl`), and `history.replaceState` hash cleanup (`clearShareHashFromUrl`).
  - `src/services/clipboard.ts` & `src/services/clipboard.test.ts` — guarded `navigator.clipboard.writeText` wrapper classifying `unavailable`, `denied`, and `failed` states.
  - `src/components/SharedSimulationBanner.tsx` + `SharedSimulationBanner.module.css` — `<cr-alert variant="info">` shared-preview banner offering **Guardar en mi historial**, **Usar como mi borrador**, and **Volver a mi borrador** / **Ir a calculadora limpia**.
  - `src/components/ShareSimulationDialog.tsx` + `ShareSimulationDialog.module.css` — `<cr-dialog>` displaying the compact share link, privacy notice, length warnings (`> 2,000` warning / `> 8,000` danger with summary/print escape hatches), character count, 1-click copy, and always-selectable `<cr-textarea>` manual fallback.
  - `src/components/ManualCopyDialog.tsx` + `ManualCopyDialog.module.css` — `<cr-dialog>` automatic fallback when `navigator.clipboard` is unavailable or denied.
  - `src/components/PrintableTaxReport.tsx` + `PrintableTaxReport.test.tsx` & `src/styles/print.css` — dedicated print-only semantic light-DOM financial report styled for high-contrast black-on-white `@media print` rendering across dark/light themes, with `@page` margins, `break-inside: avoid`, generation timestamp (`America/Caracas`), applied fiscal parameters, entered data summary, 8-step breakdown, 8-bracket Tarifa N° 1 table, and reference legal disclaimer.
  - `e2e/share-copy-print.spec.ts` — Playwright E2E suite verifying AC1–AC5, root (`/`) and subpath (`/islr/`) offline URL reconstruction, shared-preview draft isolation and all banner actions, malformed/incompatible URL recovery, 1-click clipboard copy & denied fallback, dark-to-light `@media print` output & `window.print()`, high-entry URL length warnings, responsive viewports (`360`/`768`/`1280`), `ThemeToggle` DOM order, and zero `"calcular"` button labels.
- **Modified files:**
  - `package.json` & `pnpm-lock.yaml` — added runtime dependency `fflate@^0.8.3`.
  - `src/types/cr-elements.d.ts` — registered `cr-textarea` (`CrTextarea`, `oncr-input`, `oncr-change`).
  - `src/main.tsx` — imported `./styles/print.css` after `./styles/global.css`.
  - `src/hooks/useSimulationPersistence.ts` & `src/hooks/useSimulationPersistence.test.ts` — added `suspendDraftAutoSave`, `showFeedbackNotice`, `adoptCurrentDraft`, and `restoreDraftMetadata` to protect `islr:draft-v1` while previewing shared links.
  - `src/components/SaveSimulationDialog.tsx` — added optional `initialName` prop to pre-fill shared simulation names when saving.
  - `src/components/SimulationToolbar.tsx` & `SimulationToolbar.module.css` — added `Compartir enlace`, `Copiar resumen`, and `Imprimir / PDF` portability actions plus shared-preview badge/status copy.
  - `src/app/App.tsx` & `src/app/App.test.tsx` — wired synchronous `#s=` boot resolution, `hashchange` listener, shared preview lifecycle, copy/share/print actions, `beforeprint` timestamp refresh, `.no-print` shell class, `<PrintableTaxReport />`, and integration tests.
- **Minor implementation details:**
  - Used `fflate`'s streaming `Inflate` synchronously (`push(bytes, true)`) with a running byte counter to abort decompression immediately if untrusted payloads exceed `MAX_DECOMPRESSED_BYTES` (256 KB), protecting against decompression bombs.
  - Styled `src/styles/print.css` using cascade specificity (without `!important`) to satisfy Biome `lint/complexity/noImportantStyles` while still overriding dark-theme canvas tokens cleanly in Chromium print media.
- **Checks executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — passed (0 errors)
  - `pnpm lint` (`biome check .`) — passed (128 files checked, 0 errors, 0 warnings)
  - `pnpm test` (`vitest run`) — passed (32 test files, 179 tests)
  - `pnpm build` (`tsc -b && vite build`) — passed (`dist/` built cleanly)
  - `pnpm test:e2e` (`playwright test`) — passed (36/36 Chromium E2E tests)

## Verification Log
- **Date:** 2026-12-03
- **Verdict:** PASS (`done`)
- **Automated checks executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — passed (0 errors)
  - `pnpm lint` (`biome check .`) — passed (128 files checked, 0 errors, 0 warnings)
  - `pnpm test` (`vitest run`) — passed (32 test files, 179 tests)
  - `pnpm build` (`tsc -b && vite build`) — passed (`dist/` built cleanly)
  - `pnpm test:e2e` (`playwright test`) — passed (36/36 Chromium E2E tests including `e2e/share-copy-print.spec.ts` and all US-001..US-007 suites)
- **Summary of evidence:**
  - Verified all 5 acceptance criteria, edge-case constraints (clipboard fallback & shared-preview draft protection), and ADR-010 architectural alignment across pure domain modules (`src/domain/share-codec.ts`, `src/domain/share-summary.ts`), guarded browser services (`src/services/share-url.ts`, `src/services/clipboard.ts`), persistence suspension (`src/hooks/useSimulationPersistence.ts`), UI dialogs/banner/toolbar, and dedicated `@media print` report (`src/components/PrintableTaxReport.tsx`, `src/styles/print.css`).
  - Confirmed bounded streaming `fflate` inflation (`MAX_DECOMPRESSED_BYTES = 256_000`) mitigates decompression bombs, offline round-trip reconstruction works identically across `/` and `/islr/`, `@carlosreyesdev/ui` `cr-textarea` matches `custom-elements.json`, and dark-to-light print output renders cleanly with zero interactive chrome.
  - Zero `Blocker` or `Major` findings; 2 non-blocking `Minor` observations noted in the QA review report.
