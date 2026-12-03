# Architecture Overview — Venezuela ISLR Calculator

> Living technical reference for the repository. Updated whenever stories introduce structural or architectural changes.

## 1. System Purpose & Boundaries
- **Product:** Interactive Individual Annual Definitive ISLR Calculator for Venezuela (Tarifa N° 1, Art. 50 Venezuelan ISLR Law).
- **Runtime model:** 100% client-side static Single-Page Application (SPA) deployed to GitHub Pages. No custom backend, no user accounts, no server-side persistence.
- **Language conventions:**
  - Source code, comments, technical documentation, ADRs, backlog items, and git commits: **English**.
  - End-user UI copy, labels, tax terminology, and legal disclaimers: **Venezuelan Spanish (`es-VE`)**.

## 2. Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| Build & Dev Server | **Vite** + **pnpm** (`12.23.0`) | Fast HMR, tree-shaking, relative static bundling (`base: './'`) for GitHub Pages. |
| UI Framework | **React 19** + **TypeScript** (strict) | Native Custom Elements event/property support (`oncr-*`, JS props) and ergonomic reactive form state. |
| Design System | **`@carlosreyesdev/ui`** (`^1.6.0` from US-009) | Lit 3 Web Components (`<cr-*>`) and dark-first `--cr-*` CSS design tokens from GitHub Packages (WCAG AA contrast, `delegatesFocus`, `inputmode`, `live="off"`, localized labels). |
| Styling | **Native CSS & CSS Modules** | Built on `@carlosreyesdev/ui/tokens.css` + `@carlosreyesdev/ui/base.css` + dedicated `print.css`; semantic `--cr-*` tokens only. |
| URL Compression | **`fflate`** (`^0.8.3`) | Native ESM + TypeScript synchronous raw-DEFLATE (`deflateSync`/`inflateSync`) for compact hash-fragment simulation sharing (`US-008`). |
| Typography | **`@fontsource/roboto`** & **`@fontsource/roboto-mono`** | Self-hosted brand fonts; zero external CDN dependency, offline-ready. |
| Unit / Component Tests | **Vitest** + **Testing Library** (`jsdom`) | Fast deterministic verification of domain math, storage/codecs, and React hooks/components. |
| Browser E2E & A11y Tests | **Playwright** (Chromium headless) + **`@axe-core/playwright`** | Real browser verification of Shadow DOM, CSS/theming, FOUC, subpath loading, print, offline mode, and automated WCAG 2.1 AA audits (`US-009`). |
| Linting & Formatting | **Biome** | Unified fast linter and formatter. |
| Deployment | **GitHub Actions** -> **GitHub Pages** | Automated static build & deploy with GitHub Packages auth (`GITHUB_TOKEN`). |

## 3. Repository & Module Structure

```text
.
├── .backlog/                 # Backlog board, stories, ARCHITECTURE.md, and ADRs
├── .github/workflows/
│   └── deploy.yml            # CI/CD build & deploy to GitHub Pages
├── e2e/                      # Playwright browser tests & static subpath test server
├── public/                   # Static assets referenced with relative paths (e.g. ./favicon.svg)
├── src/
│   ├── app/                  # Top-level application shell & composition (App.tsx)
│   ├── components/           # Presentational & interactive UI components wrapping <cr-*>
│   ├── domain/               # Pure TypeScript tax engine, fiscal defaults, BCV math (US-002..006)
│   ├── hooks/                # React hooks bridging browser APIs and domain state (e.g. useTheme.ts)
│   ├── services/             # Side-effect boundaries: localStorage, theme, BCV client, URL codec
│   ├── styles/               # Global CSS setup, print styles (US-008), and layout CSS Modules
│   ├── types/                # Ambient & shared TypeScript types (incl. cr-elements.d.ts)
│   └── main.tsx              # Application entry point (tokens, fonts, component registrations)
├── index.html                # Document shell with lang="es-VE" and synchronous anti-FOUC script
├── biome.json                # Biome lint & format configuration
├── playwright.config.ts      # Playwright configuration (Chromium headless)
├── tsconfig.json             # TypeScript project references / strict compiler config
└── vite.config.ts            # Vite + Vitest config with relative base path
```

### Architectural Boundaries
1. **`src/domain/` stays pure:** No DOM, `window`, `localStorage`, `fetch`, or React imports. Every tax formula, bracket lookup, cap enforcement, fiscal parameter validator, and rounding/formatting helper is a deterministic pure function.
   - `src/domain/numeric.ts`: Zero-dependency financial rounding (`roundTo`, `roundBs`, `roundUsd`, `roundUt`, `roundRate`), `bsToUt` / `utToBs` / `usdToBs` / `bsToUsd` conversions with finite/positive guards, `es-VE` locale-aware parsing, and deterministic `Bs.` / `USD` / `UT` / `%` / rate formatting.
   - `src/domain/fiscal-parameters.ts`: Official Venezuelan ISLR defaults (Decreto-Ley de ISLR, G.O. Ext. N° 6.210; UT Bs. 43,00 per G.O. N° 43.140 / Providencia SNAT/2025/000048), draft conversion, strict parameter & bracket validation, and customization detection.
   - `src/domain/bcv-rates.ts`: Pure BCV historical series normalization (`bcv.today` and `ve.dolarapi.com`), ISO date validation, `America/Caracas` date helper, and `O(log n)` binary-search date lookup resolving exact business days, prior-business-day carry-forward (weekends/holidays), future dates, and out-of-range dates.
   - `src/domain/income.ts`: Dual-mode (`lump-sum` | `itemized`) income state draft, per-entry `Bs`/`USD` resolution with exact `Bs` preservation and explicit `AppliedRateSource` tagging, and reactive annual consolidation (`totalIncomeBs`, `totalIncomeUt`, `referenceTotalUsd`).
   - `src/domain/tax-adjustments.ts`: Dual-layer draft/effective validation for family dependents (`0..50` integer), 3 SENIAT-aligned tax credit fields (`withholdings`, `advances`, `priorCredits`), and optional Art. 77 annual gross income override (`Bs` exact preservation + `USD` reference/manual rate conversion).
   - `src/domain/islr.ts`: Pure Venezuelan Resident Individual Tarifa N° 1 tax engine computing progressive tax in `UT` through `Impuesto del Ejercicio` (floored at `0`), reconciling final payable/credit balance in `Bs`, evaluating Art. 77 mandatory filing thresholds, and exposing regime-agnostic deduction seams (`US-005`) and bracket/effective-rate outputs (`US-006`).
   - `src/domain/itemized-deductions.ts`: Pure Art. 59 itemized deduction resolver (`education`, `hcmInsurance`, `medicalServices`, mutually exclusive `mortgage` | `rent` housing with configurable UT caps and date-based BCV conversion) and `compareDeductionRegimes` engine evaluating Single vs. Itemized through `calculateIslr` with explicit tie handling and exact `Bs`/`USD`/`UT` savings (`US-005`).
   - `src/domain/tax-glossary.ts`: Pure Venezuelan Spanish (`es-VE`) glossary definitions and legal references for key ISLR terms (`ut`, `sustraendo`, `desgravamen`, `carga-familiar`, `tasa-efectiva`, `tasa-marginal`) powering `<TaxTermHelp />` (`US-006`).
   - `src/domain/tax-breakdown.ts`: Pure view-model builder (`buildTaxBreakdownModel`) transforming `IslrCalculationResult` + `FiscalParameters` into the 8-step reconciled waterfall (`Bs`/`UT`/`USD`), 8 Tarifa N° 1 bracket rows with fill/status metadata, rate indicators, and next-bracket margin — shared by `US-006` UI and `US-008` clipboard/print exports.
   - `src/domain/simulation.ts`: Pure canonical `SimulationSnapshot` (`schemaVersion: 1`), `SavedSimulation` / storage envelope validators and migration seam, `hasSimulationData`, BCV rate snapshot anchoring (`mergeBcvSeriesWithSnapshot`, `prepareLoadedSimulation`), and Spanish naming/timestamp helpers — shared across `US-007` local persistence and `US-008` URL sharing.
   - `src/domain/share-codec.ts`: Pure versioned (`v1`) delta/sparse URL share codec backed by `fflate` synchronous raw-DEFLATE + Base64URL (`#s=1.<payload>`), strict decode size/schema guards, and safe URL length classification (`US-008`).
   - `src/domain/share-summary.ts`: Pure Venezuelan Spanish plain-text report formatter (`formatSimulationSummaryText`) producing structured clipboard summaries directly from calculation and breakdown domain models (`US-008`).
2. **`src/services/` isolates browser side effects:** All `localStorage`, `matchMedia`, `navigator.clipboard`, `fetch`, and URL hash/query access lives in guarded services with graceful degradation (e.g. private browsing / offline mode).
   - `src/services/bcv-rates.ts`: Client-side dual-provider BCV fetcher (`bcv.today` primary → `ve.dolarapi.com` fallback, 8 s `AbortController` timeout) with compact `localStorage` caching (`islr:bcv-rates-v1`, 6 h TTL + stale-cache offline fallback).
   - `src/services/simulation-storage.ts`: Guarded `localStorage` persistence for active working drafts (`islr:draft-v1`) and saved simulation history (`islr:history-v1`) with explicit error classification (`unavailable`, `quota-exceeded`, `corrupted`, `unsupported-version`) and partial-history recovery (`US-007`).
   - `src/services/share-url.ts`: Guarded hash-fragment reader (`#s=...`), GitHub Pages subpath-safe URL builder, and `history.replaceState` cleanup (`US-008`).
   - `src/services/clipboard.ts`: Guarded `navigator.clipboard.writeText` wrapper classifying `unavailable`, `denied`, and `failed` states so UI falls back cleanly to manual-copy dialogs (`US-008`).
   - `src/services/network.ts`: Guarded `navigator.onLine` reader and `online`/`offline` event subscription powering `useOnlineStatus` and `bcv-rates.ts` offline short-circuiting (`US-009`).
3. **`src/components/` & `src/app/` own UI composition:** Consume `@carlosreyesdev/ui` components via per-component tree-shakeable entry points (`@carlosreyesdev/ui/<component>`). Never invent custom props/events/tokens — verify against `node_modules/@carlosreyesdev/ui/custom-elements.json` and `dist/tokens.css`.
   - Editable domain configuration (e.g., fiscal parameters) uses a dual-layer state model (`draft` raw strings + always-valid `effectiveParameters`) rendered in a `<cr-drawer>` so active simulation inputs remain mounted and downstream calculations never receive `NaN` or `Infinity`.
   - Local simulation and portability controls live in `<SimulationToolbar />` at the top of `<main>` above `<FiscalSummaryBar />`, paired with `<SimulationHistoryDrawer />` (`<cr-drawer placement="right">` with inline rename & inline two-step delete confirmation), `<SaveSimulationDialog />`, `<ResetSimulationDialog />`, `<ShareSimulationDialog />`, `<ManualCopyDialog />` (`<cr-dialog>`), and `<SharedSimulationBanner />` (`<cr-alert>`) when viewing a shared URL (`US-007`, `US-008`).
   - Print / Save as PDF uses a dedicated print-only semantic light-DOM `<PrintableTaxReport />` styled via `src/styles/print.css` (high-contrast black-on-white `@media print` token overrides, `@page` margins, and `break-inside: avoid` pagination) so exports stay crisp across dark/light themes without Shadow DOM print quirks (`US-008`).
   - Desktop workspace layout (`>= 1024px`) follows a **Venezuelan Fiscal Ledger** hierarchy (`US-010`, `ADR-012`): compact hairline utility ribbons (`<SimulationToolbar />` + `<FiscalSummaryBar />`), a 4-step sequential anchor bar (`<WorkspaceStepNav />`), and an asymmetric 2-column grid pairing flat hairline-divided form sheets (left) with a single elevated sticky focal point (`<TaxResultSummaryCard variant="elevated" />` right, bounded to viewport height), stacking cleanly into 1 column on `< 1024px` viewports paired with `<MobileStickySummaryBar />` (`IntersectionObserver` + `visualViewport` virtual-keyboard aware) and `<LiveAnnouncer />` (`US-006`, `US-009`), followed by the full-width `<TaxBreakdownSection />` (`US-006`). `<FiscalParametersDrawer />` organizes its three parameter groups inside collapsible `<cr-accordion multiple>` panels (open by default).

## 4. Design System & Theming Conventions
- **Import order in `src/main.tsx`:**
  1. `@fontsource/roboto` (300, 400, 500, 700) and `@fontsource/roboto-mono` (400, 500, 700)
  2. `@carlosreyesdev/ui/tokens.css`
  3. `@carlosreyesdev/ui/base.css`
  4. Local `src/styles/global.css`
  5. Per-component `@carlosreyesdev/ui/<component>` side-effect imports (or co-located in the component file that renders them).
- **Theme model:**
  - Dark-first (`:root, [data-theme="dark"]` is dark; `[data-theme="light"]` is light).
  - Storage key: `islr:theme` (`'light' | 'dark'`).
  - Anti-FOUC: Synchronous inline script in `index.html` `<head>` resolves stored preference (inside `try/catch`) or falls back to `window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'` and writes `document.documentElement.dataset.theme` before first paint.
  - Runtime updates: `useTheme` manages the active theme, syncs with `prefers-color-scheme` changes only while no explicit user override is saved, and degrades to in-memory state when `localStorage` throws.
- **Visual language:**
  - Use only semantic `--cr-*` tokens (`--cr-bg`, `--cr-surface`, `--cr-text`, `--cr-border`, `--cr-accent`, etc.) and `--cr-text-*` type scale (zero hardcoded hex colors or magic sizes).
  - Sharp `0px` geometry (`--cr-radius-control`), hairline `1px` borders (`--cr-border`), sentence-case `Roboto Mono` (`tabular-nums`) for headings/KPIs/numeric values/labels (no template ALL-CAPS eyebrows), `Roboto` for body and form copy.
  - Mint (`--cr-accent`) reserved strictly for primary interactive accents, optimal recommendations, active tariff bracket, and positive tax outcomes; Violet (`--cr-secondary`) strictly for secondary manual overrides and highlights.

## 5. Build, Registry & Deployment
- **Registry:** `@carlosreyesdev/ui` is resolved from `https://npm.pkg.github.com`. Local development uses either user-level `~/.npmrc` or a gitignored repo `.npmrc` (documented in `.npmrc.example`).
- **Base path:** `base: process.env.BASE_PATH ?? './'` in `vite.config.ts`. Static files in `public/` are referenced with relative paths (`./favicon.svg`) so a single build runs identically at `/` and `/<repo>/`.
- **CI/CD:** `.github/workflows/deploy.yml` runs typecheck, lint, unit tests, production build, and deploys `dist/` via `actions/upload-pages-artifact` and `actions/deploy-pages`.

## 6. Architectural Decision Records
- [ADR-001: Frontend Stack, Design System Integration, and Typography](decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-003: Static GitHub Pages Deployment and GitHub Packages Registry Auth](decisions/ADR-003-static-github-pages-deployment-and-package-auth.md)
- [ADR-004: Financial Arithmetic, Locale Parsing, and Fiscal Parameter Validation State](decisions/ADR-004-financial-arithmetic-and-fiscal-parameters-state.md)
- [ADR-005: Client-Side BCV Exchange Rate Lookup, Caching, and Dual-Mode Income State](decisions/ADR-005-bcv-exchange-rate-client-and-income-model.md)
- [ADR-006: Tarifa N° 1 ISLR Tax Engine, SENIAT Credits Model, and Sticky Two-Column Workspace Layout](decisions/ADR-006-islr-tax-engine-credits-and-workspace-layout.md)
- [ADR-007: Itemized Deductions Input Model, Housing Mutual Exclusion & Caps, and Regime Comparison Engine](decisions/ADR-007-itemized-deductions-housing-caps-and-regime-comparison.md)
- [ADR-008: Pure Tax Breakdown View-Model, Semantic Tarifa N° 1 Tables, and Popover Contextual Help](decisions/ADR-008-tax-breakdown-view-model-bracket-table-and-contextual-help.md)
- [ADR-009: Local Simulation Persistence, Snapshot BCV Rate Anchoring, and History Drawer UX](decisions/ADR-009-local-simulation-persistence-bcv-anchoring-and-history-ux.md)
- [ADR-010: Hash-Based URL Sharing (`fflate`), Structured Clipboard Summary, and Dedicated Print/PDF Report](decisions/ADR-010-url-sharing-clipboard-summary-and-print-pdf.md)
- [ADR-011: Mobile Sticky Summary, Upstream Design-System WCAG AA Fixes, Restrained Live Regions, Open Graph Metadata, and Runtime Offline Resilience](decisions/ADR-011-mobile-ergonomics-wcag-aa-metadata-and-offline-resilience.md)
- [ADR-012: End-to-End Visual Architecture, Form-Heavy Hierarchy, and Design-System Restraint](decisions/ADR-012-ui-ux-visual-architecture-form-hierarchy-and-design-system-restraint.md)
