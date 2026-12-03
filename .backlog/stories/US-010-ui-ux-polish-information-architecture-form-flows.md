---
id: US-010
title: End-to-end UX/UI visual polish, information architecture, and form-heavy flow refinement
epic: Quality & Modern Frontend Experience
status: done
priority: high
depends_on: [US-009]
created_at: 2026-12-01
updated_at: 2026-12-03
---

# US-010: End-to-end UX/UI visual polish, information architecture, and form-heavy flow refinement

## User Story
As a Venezuelan taxpayer navigating a form-heavy annual ISLR calculator with multiple financial flows (income entries, BCV rates, deductions, rebates, credits, breakdown, history, and export), I want a cohesive, intentional, and low-friction interface that follows both the `frontend-design` design methodology and the `@carlosreyesdev/ui` design system, so that I can complete complex tax simulations with clarity, visual calm, and confidence without feeling overwhelmed by dense forms.

## Scope
- **In scope:**
  - **Mandatory design-skill compliance:**
    - Explicitly follow the **`frontend-design` skill** (`.agents/skills/frontend-design/SKILL.md`): ground visual decisions in Venezuelan personal financial/tax filing, produce a deliberate design plan reviewed against generic/AI-templated defaults before modifying UI, establish clear typographic and structural hierarchy with restraint (one clear visual focal point, removing decorative clutter and repetitive identical card stacks), and perform screenshot-based visual self-critique.
    - Explicitly follow the **`carlosreyesdev-ui` skill** (`.agents/skills/carlosreyesdev-ui/SKILL.md`): use `@carlosreyesdev/ui` `<cr-*>` components and `--cr-*` design tokens exclusively (zero hardcoded color values), consult `node_modules/@carlosreyesdev/ui/custom-elements.json` as the API source of truth, replace any ad-hoc HTML/CSS widgets with canonical `<cr-*>` components where appropriate, and maintain per-component tree-shakeable imports.
  - **Information architecture & progressive disclosure for form-heavy flows:**
    - Review and refine the overall page structure, workspace rhythm, and section grouping so primary tasks (entering income, reviewing deductions/rebates, inspecting the live tax result) take visual precedence while secondary/advanced tasks (fiscal parameters, itemized housing caps, Tarifa N° 1 bracket details, local history, share/print actions) are cleanly structured via progressive disclosure without burying critical feedback.
    - Clarify navigation and scanning order across desktop (two-column workspace with live summary) and mobile/tablet (stacked flow with persistent summary) so users always know where they are in the tax simulation flow.
  - **Form ergonomics, density, and visual hierarchy:**
    - Harmonize spacing, alignment, label/input cadence, button hierarchy (primary vs. secondary vs. destructive actions), and multi-entry list density (income rows, itemized deduction fields, credits) to minimize cognitive load and visual fatigue.
    - Ensure consistent tabular numeric alignment and typographic hierarchy across `Bs`, `USD`, `UT`, and percentage figures across inputs, inline conversions, comparisons, and summary panels.
    - Refine empty states, loading/offline rate indicators, legal-cap notices, and validation feedback so every state gives clear direction without disruptive layout shifts.
  - **Venezuelan Spanish (`es-VE`) UX microcopy audit:**
    - Audit all headings, labels, helper hints, CTAs, confirmation dialogs, toasts, and error messages for active voice, consistent terminology across the entire flow, plain user-facing wording (no system jargon), and concise scannability.
  - **Cross-theme & cross-viewport visual QA:**
    - Visually verify key application states (empty state, lump-sum and itemized income with mixed `Bs`/`USD`, Single vs. Itemized comparison, bracket breakdown, fiscal parameters drawer, history panel, validation/cap errors) in both **dark and light themes** across mobile (`360px`), tablet (`768px`), and desktop (`1280px+`) viewports.
- **Out of scope:**
  - Changing tax calculation formulas, Tarifa N° 1 brackets, BCV conversion rules, or local storage/URL serialization schemas.
  - Adding net-new functional tax modules beyond US-001 through US-009.
  - Introducing external UI component libraries or custom hardcoded color palettes outside `@carlosreyesdev/ui` `--cr-*` tokens.

## Acceptance Criteria
- [x] Given the refinement and implementation phases of this story, when design decisions are documented and applied, then both the `frontend-design` skill (explicit design plan reviewed against generic defaults + screenshot self-critique) and the `carlosreyesdev-ui` skill (canonical `<cr-*>` components verified against `custom-elements.json`, `--cr-*` tokens only, per-component imports) are explicitly followed and recorded.
- [x] Given a user progressing through the complete calculator flow (income -> deductions -> rebates & withholdings -> live result, comparison, and breakdown), when viewing desktop (`≥ 1280px`), tablet (`768px`), and mobile (`360px`) viewports, then the information architecture presents a clear primary focal point, progressive disclosure for advanced/secondary panels, consistent visual rhythm, and zero horizontal overflow.
- [x] Given form-heavy sections (multi-row income entries, itemized deductions with housing caps, rebates/withholdings, and fiscal parameter editing), when users scan, add, edit, or trigger validation errors, then field alignment, action hierarchy, tabular numeric alignment (`Bs`/`USD`/`UT`), and inline feedback are visually consistent with zero unexpected layout shifts or ambiguous CTAs.
- [x] Given any interactive control, surface, or feedback state across the application, when inspected in both dark and light themes, then all styling derives from `@carlosreyesdev/ui` components and `--cr-*` tokens with balanced visual contrast and no mismatched or ad-hoc styling.
- [x] Given all user-facing copy in Venezuelan Spanish (`es-VE`), when audited across forms, empty states, notices, dialogs, and errors, then labels and CTAs use consistent active-voice terminology (e.g., matching button labels and confirmation feedback) and errors explain what happened and how to fix it clearly.
- [x] Given the visual and structural refinements applied in this story, when the full automated verification suite (`typecheck`, `lint`, unit/component tests, production build, E2E tests, and WCAG 2.1 AA accessibility checks from US-009) is executed, then 100% of existing functionality and accessibility guarantees continue to pass with zero regressions.

## Edge Cases & Constraints
- Respect `@carlosreyesdev/ui` visual identity (sharp geometry, `Roboto Mono` / `Roboto` pairing, `--cr-*` tokens) while applying `frontend-design` principles — where the two intersect, `@carlosreyesdev/ui` tokens and component semantics act as the explicit brand brief and must not be broken with ad-hoc overrides.
- Avoid purely decorative motion or generic AI UI tropes (e.g., repetitive card chrome, gratuitous ALL-CAPS eyebrows on every section, staggered entrance animations on every block); keep motion strictly purposeful and respect `prefers-reduced-motion`.
- Dense real-world datasets (e.g., 12+ mixed `Bs`/`USD` monthly income rows, large Bolívares figures in millions/billions, simultaneous housing-cap and custom-parameter notices) must remain clean and legible without text clipping or overlapping controls.
- This story intentionally runs after US-009 so that all functional flows, forms, and accessibility primitives exist before finalizing end-to-end UI structure and visual polish.

---
<!-- Populated by the `refine` skill -->
## Technical Design

### 1. Architecture & Design References
- **Primary ADR:** [ADR-012: End-to-End Visual Architecture, Form-Heavy Hierarchy, and Design-System Restraint](../decisions/ADR-012-ui-ux-visual-architecture-form-hierarchy-and-design-system-restraint.md)
- **Skill Compliance:**
  - **`frontend-design`:** Two-pass "Venezuelan Fiscal Ledger" design plan documented and critiqued against generic/AI defaults in ADR-012. Removes all 14 `text-transform: uppercase` template eyebrows, eliminates non-token `0.7rem` font sizes, removes repetitive nested box-in-box chrome, spends visual boldness on a **single clear focal point** (the elevated sticky `<TaxResultSummaryCard />`), justifies `01`–`04` step navigation by the real legal ISLR sequence, and enforces screenshot-based visual self-critique across `360px`, `768px`, and `1280px+` in both dark and light themes.
  - **`carlosreyesdev-ui`:** Verified every component and token against `node_modules/@carlosreyesdev/ui/custom-elements.json`, `dist/components/accordion/accordion.d.ts`, and `dist/tokens.css`. Zero hardcoded hex/rgb/hsl colors in app stylesheets (`print.css` excluded by ADR-010). All `<cr-*>` modules remain individually tree-shakeable imports. Adds typed `<cr-accordion>` and `<cr-accordion-item>` JSX definitions to `src/types/cr-elements.d.ts`.

### 2. Design System & Token Compliance Rules
1. **Zero hardcoded colors & magic type sizes:** Every color must resolve through semantic `--cr-*` tokens (`--cr-bg`, `--cr-surface`, `--cr-surface-elevated`, `--cr-surface-stripe`, `--cr-text`, `--cr-text-secondary`, `--cr-text-muted`, `--cr-border`, `--cr-border-strong`, `--cr-accent`, `--cr-accent-text`, `--cr-accent-surface`, `--cr-secondary`, `--cr-warning`, `--cr-warning-text`, `--cr-danger`, `--cr-danger-surface`). Replace all occurrences of `font-size: 0.7rem` with `var(--cr-text-xs)`.
2. **Sentence-case typography & tabular numerals:** Remove `text-transform: uppercase` from all section eyebrows, KPI labels, callout labels, and table headers (`--cr-font-label` / `--cr-font-mono` at `--cr-text-xs`, normal or subtle tracking). Enforce `font-variant-numeric: tabular-nums` on every monetary (`Bs`, `USD`, `UT`), exchange-rate, and percentage display.
3. **Status-only badge hierarchy:**
   - **Solid `mint` (`variant="mint"`):** Reserved strictly for live high-signal outcomes and active selections (`Recomendado`, `Tramo activo`, `Crédito fiscal`, `Exento / Saldado`, `Óptimo`, `Activa`, `Automático` mode indicator when actively saving).
   - **`warning` / `danger`:** Reserved for actionable alerts, custom/error fiscal parameters, Art. 77 mandatory threshold, legal cap enforcement, offline/stale BCV states, and tax payable outcome.
   - **`violet`:** Reserved strictly for secondary manual overrides (`Manual`, `Tasa manual`, `Referencia manual`, active tariff bracket rate indicator).
   - **`outline` / `default` or plain inline monospace text:** Demote static contextual metadata (`Ejercicio fiscal 2026`, `Valores oficiales`, `Anexo DPN-R-25`, `DPN-R-25`, `Art. 61 · Ley de ISLR`, `Art. 59 vs. Art. 60`, `Solo una opción`, `Sin tope`, `Carga real`) so decorative pills never compete with live signals.
4. **Purposeful motion only:** Zero staggered entrance animations or decorative card hover lifts. Add global `@media (prefers-reduced-motion: reduce)` safeguard in `src/styles/global.css` disabling CSS transitions and smooth scroll behavior.

### 3. File-by-File Architectural & Component Plan

#### A. Types, Global Styles & Shell Layout
- **`src/types/cr-elements.d.ts` (modify):**
  - Import `CrAccordion` and `CrAccordionItem` from `@carlosreyesdev/ui/accordion` and declare `'cr-accordion'` and `'cr-accordion-item'` (including `'oncr-toggle'?: (event: CustomEvent<{ open: boolean }>) => void`) in `JSX.IntrinsicElements`.
- **`src/styles/global.css` (modify):**
  - Add `@media (prefers-reduced-motion: reduce)` rule setting `scroll-behavior: auto` and zeroing transition/animation durations.
  - Add scroll-margin-top on `#seccion-ingresos`, `#seccion-desgravamenes`, `#seccion-rebajas`, and `#desglose-calculo` so anchor jumps from `<WorkspaceStepNav />` land with breathing room across desktop and mobile.
  - Ensure focusable anchor targets (`#seccion-ingresos`, `#seccion-desgravamenes`, `#seccion-rebajas`, `#desglose-calculo`, `#main-content`) suppress mouse-click focus outlines via `:focus:not(:focus-visible)` while preserving keyboard `:focus-visible`.
- **`src/styles/layout.module.css` (modify):**
  - Tighten header padding (`padding-block: var(--cr-space-3)` mobile, `var(--cr-space-4)` desktop) and main vertical padding (`var(--cr-space-4)` mobile, `var(--cr-space-5)` desktop) to pull the primary workspace firmly above the fold on `1280×800`.
  - Introduce `.utilityBands` container grouping `<SimulationToolbar />` and `<FiscalSummaryBar />` as crisp hairline-bordered full-width utility strips (`gap: 0`, separated by `1px solid var(--cr-border)` instead of spaced bulky card margins).
  - Refine `.workspaceGrid` (`grid-template-columns: minmax(0, 1.4fr) minmax(330px, 0.85fr)` at `>= 1024px`, `gap: var(--cr-space-5)`).
  - Constrain desktop sticky `.resultsColumn` with `max-height: calc(100dvh - 2rem); overflow-y: auto; scrollbar-gutter: stable;` so even with simultaneous warnings/callouts on `1280×800` screens, the sticky result card never clips unreachable bottom content.
- **`src/components/AppHeader.tsx` (modify):**
  - Keep title (`Calculadora ISLR Venezuela`) and concise subtitle (`Persona natural residente — Tarifa N° 1`) using `<cr-heading>` / `<cr-text>` (drop template middle-dot syntax).
  - Change fiscal year badge from solid `variant="mint"` to quiet `variant="outline"` so solid mint is reserved for the live workspace focal point; retain `warning` dot badges for `Parámetros personalizados` and `Sin conexión` (`data-testid="offline-status-badge"`).
- **`src/components/AppFooter.tsx` (modify):**
  - Refine footer metadata row (clear sentence-case labels without template middle dots) while preserving exact SENIAT disclaimer and Tarifa N° 1 reference assertions.

#### B. Top Utility Ribbons & Sequential Step Navigation
- **`src/components/SimulationToolbar.tsx` & `SimulationToolbar.module.css` (modify):**
  - Remove `<cr-card variant="outlined">` wrapper and ALL-CAPS `SIMULACIÓN` eyebrow; render inside a clean hairline-bordered surface strip (`border-bottom: 1px solid var(--cr-border)`, `background-color: var(--cr-surface)`).
  - Preserve `aria-label="Gestión de simulaciones locales"`, `data-testid="simulation-toolbar"`, `data-testid="active-simulation-badge"`, `data-testid="autosave-status"`, and all 6 direct 1-click button labels (`Guardar simulación`, `Historial` / `Historial (N)`, `Nueva simulación`, `Compartir enlace`, `Copiar resumen`, `Imprimir / PDF`).
  - Calm action hierarchy: change `Guardar simulación` from `variant="primary"` to `variant="outline"` (subtle elevated border) and group simulation management vs. portability actions cleanly with a vertical hairline divider on desktop and tidy flex wrap on mobile/tablet (`360px`–`1023px`).
- **`src/components/FiscalSummaryBar.tsx` & `FiscalSummaryBar.module.css` (modify):**
  - Remove `<cr-card variant="outlined">` wrapper and ALL-CAPS `PARÁMETROS FISCALES` eyebrow; render as a single-row compact fiscal context ribbon on desktop (`flex-wrap: wrap`, hairline bottom border).
  - Demote `Valores oficiales` badge from solid `variant="mint"` to `variant="outline"` (preserving exact text `'Valores oficiales'`, `'Parámetros personalizados'`, `'Valores con error'`, `'774 UT · Bs. 33.282,00'`, `Gaceta Oficial` reference, `region "Resumen de parámetros fiscales"`, and `'Configurar parámetros'` button).
- **`src/components/WorkspaceStepNav.tsx` & `WorkspaceStepNav.module.css` (create):**
  - New lightweight semantic `<nav aria-label="Pasos de la simulación">` positioned between the top ribbons and the workspace grid.
  - Renders 4 concise sequential step links corresponding to the true legal ISLR funnel:
    1. `01` `Ingresos` → `#seccion-ingresos`
    2. `02` `Desgravámenes` → `#seccion-desgravamenes`
    3. `03` `Rebajas y créditos` → `#seccion-rebajas`
    4. `04` `Desglose y Tarifa N° 1` → `#desglose-calculo`
  - Uses subtle live completion/context readouts (e.g., active income count or total UT, active deduction regime, active tariff bracket) in `Roboto Mono` `--cr-text-xs` with `tabular-nums`, horizontal scroll-safe flex/grid layout (`overflow-x: auto` only inside nav pill track if needed, zero document horizontal overflow at `360px`), and `44px` coarse-pointer tap height on mobile.
- **`src/app/App.tsx` (modify):**
  - Wrap `<SimulationToolbar />` + `<FiscalSummaryBar />` in `.utilityBands` and render `<WorkspaceStepNav />` right above `.workspaceGrid`.
  - Keep all notice slots (`SharedSimulationBanner`, `shareErrorNotice`, `storageNotice`, `feedbackNotice`) cleanly aligned above the workspace without layout jitter.

#### C. Form-Heavy Sections — Flattening Chrome, Alignment & Bug Fixes
- **`src/components/BcvReferenceBar.tsx` & `BcvReferenceBar.module.css` (modify):**
  - Flatten boxed `.panel` into a hairline-separated top utility band inside `IncomeSection` (no redundant outer box border, no ALL-CAPS `TIPO DE CAMBIO BCV` eyebrow).
  - Demote normal `BCV oficial · DD/MM/YYYY` badge from screaming solid `mint` to `variant="outline"` with `dot` (or subtle accent text), keeping `warning` badges when offline/stale and `violet` when manually overridden.
  - Align the BCV rate `<cr-input size="sm">` and `<cr-icon-button>` refresh control on the exact same input baseline (`align-items: flex-end`).
- **`src/components/IncomeSection.tsx` & `IncomeSection.module.css` (modify):**
  - Add `id="seccion-ingresos"` and `tabIndex={-1}` on `<section>` with subtle step prefix (`01`) alongside `Ingresos del ejercicio`.
  - Flatten `.lumpSumPanel` (remove redundant bordered card chrome inside the parent `<cr-card>`; use clean vertical spacing and hairline divider above totals).
  - In `itemized` mode, keep toolbar compact (`Agregar ingreso` as `variant="outline"` or `primary` scoped only to the active add action) and tighten spacing between `IncomeEntryRow` items so 12+ monthly rows scan cleanly without vertical bloat.
- **`src/components/IncomeEntryRow.tsx` & `IncomeEntryRow.module.css` (modify):**
  - Remove `text-transform: uppercase` on `.rowIndex` (`Ingreso #1`).
  - Refine row density and alignment: sleek hairline-divided item frame (`border-left: 2px solid var(--cr-border-strong)`, highlighting to `--cr-accent` on `:focus-within`), compact header with `#N` + `Duplicar ingreso` / `Eliminar ingreso` icon buttons, and aligned 4-column desktop grid (`description`, `date`, `currency`, `amount`) where native `<input type="date">` matches `<cr-input>` height (`2.5rem` desktop, `2.75rem` mobile `<= 640px`) and `<cr-segmented-control>` height cleanly.
  - Ensure `.readoutValues` wraps gracefully on `360px` mobile without overflowing even on 9-digit Bolívar totals.
- **`src/components/IncomeTotalsCard.tsx` & `IncomeTotalsCard.module.css` (modify):**
  - **Fix critical screenshot defect:** Replace the 3 cramped `<cr-stat>` boxes (which rendered `30px` font and split `Bs.` from `200.000,00` across two lines) with a dedicated responsive **tabular totals ledger strip** (`<dl>` inside `<section aria-label="Totales consolidados de ingresos">`) styled strictly with `--cr-*` tokens.
  - Layout: 3 equal/weighted columns at `>= 768px` (`grid-template-columns: minmax(0, 1.35fr) repeat(2, minmax(0, 1fr))`), 1 column stacked on narrow mobile (`< 640px`), `clamp(1.05rem, 1.6vw, 1.3rem)` `Roboto Mono` bold `tabular-nums`, `overflow-wrap: break-word` fallback, and non-breaking currency prefix handling so large Bolívares totals (e.g., `Bs. 125.000.000,00`) remain crisp and aligned.
  - Keep exact text labels (`Ingresos anuales (Bs)`, `Equivalente en UT`, `Equivalente referencial (USD)`, `UT activa: ...`, `Tasa ref. ...`) and itemized breakdown bar (`Registros`, `Directo en Bs`, `Convertido desde USD`) with clean wrapping on mobile.
- **`src/components/DeductionsSection.tsx` & `DeductionsSection.module.css` (modify):**
  - Add `id="seccion-desgravamenes"` and `tabIndex={-1}` on `<section>` with step prefix (`02`).
  - Remove `text-transform: uppercase` and `0.7rem` on `.controlLabel`; remove decorative `Anexo DPN-R-25` and `Solo una opción` badge clutter (render concise legal ref inline as muted caption where helpful).
  - Compact the `Respaldo documental` `<cr-alert>` copy while preserving exact legal content (`desgravamen detallado (Art. 59)`, `facturas fiscales`, `desgravamen único (774 UT · ...)`).
  - Flatten `.fieldsList` into a clean hairline-divided vertical ledger (`border-top: 1px solid var(--cr-border)` between expense fields) instead of stacking 4 thick bordered cards.
  - Flatten `.housingCard` so selecting `mortgage` or `rent` renders its `DeductionExpenseField` seamlessly inside the housing block with a subtle top hairline divider rather than nesting a bordered card inside another bordered card!
- **`src/components/DeductionExpenseField.tsx` & `DeductionExpenseField.module.css` (modify):**
  - Flatten `.fieldCard` chrome (remove outer card box padding/border when placed inside hairline list; use crisp top hairline separation + subtle `:focus-within` left accent rail) so form density feels calm and unified.
  - Demote static `'Sin tope'` badge to subtle inline muted label (`Sin tope legal`), keeping a `warning` badge ONLY when a cap is actively exceeded (`Tope 1.000 UT` / `Tope 800 UT`) and an `outline` badge when a cap exists but is not yet exceeded.
  - Align `.nativeDateInput` height (`2.5rem` desktop, `2.75rem` mobile) cleanly with `<cr-input>` and allow `.equivReadout` to wrap safely on `360px` mobile without overflow.
- **`src/components/DeductionComparisonPanel.tsx` & `DeductionComparisonPanel.module.css` (modify):**
  - Remove decorative `Art. 59 vs. Art. 60` pill (move inline to muted subtitle), remove `text-transform: uppercase` and `0.7rem` on `.savingsLabel` / `.balanceSubLabel`.
  - Keep exact `data-testid`s (`deduction-comparison`, `comparison-savings-bs`, `comparison-savings-ut`, `comparison-savings-usd`, `suboptimal-regime-warning`), recommendation banner, and side-by-side comparison cards with clean tabular right alignment and subtle visual contrast between recommended/active cards in both dark and light themes.
- **`src/components/RebatesAndCreditsSection.tsx` & `RebatesAndCreditsSection.module.css` (modify):**
  - Add `id="seccion-rebajas"` and `tabIndex={-1}` on `<section>` with step prefix (`03`).
  - **Fix critical mobile `360px` overflow bug:** Remove `white-space: nowrap` from `.monoValue` (replace with `white-space: normal; overflow-wrap: anywhere;` and clean flex column/row stacking on `< 480px`) so `Total rebajas: 30 UT · Bs. 1.290,00` and `Total créditos aplicables` never overflow their containers on any viewport or large Bolívar amount.
  - **Fix dependents stepper alignment bug:** Remove hardcoded `padding-top: 1.4rem` on `.stepperGroup`. Structure `.dependentsControlRow` with a dedicated label + input/stepper alignment grid (`grid-template-columns: minmax(0, 1fr) auto; align-items: start;`) where the stepper sits directly beside the input control on all viewports (including `360px` mobile) without dropping to a detached row with floating whitespace.
  - Flatten nested borders inside `personalRebateRow`, `dependentsCard` + `dependentsSummaryBar`, and `.creditsList` into clean hairline-separated form rows; demote decorative `Art. 61 · Ley de ISLR`, `DPN-R-25`, and `Art. 77 · 1.500 UT` badges to quiet inline metadata text; remove `text-transform: uppercase` on `.subtotalLabel`.
- **`src/components/CurrencyAmountField.tsx` & `CurrencyAmountField.module.css` (modify):**
  - Harmonize with `DeductionExpenseField` hairline form row treatment (remove heavy nested card borders, tighten vertical cadence, allow `.equivReadout` to wrap cleanly on `360px` mobile, keep `Bs`/`USD` segmented control + amount input aligned identically across all sections).

#### D. Single Visual Focal Point & Breakdown Section
- **`src/components/TaxResultSummaryCard.tsx` & `TaxResultSummaryCard.module.css` (modify):**
  - Upgrade card surface to `<cr-card variant="elevated" padding="md">` with a crisp top accent rail (`border-top: 2px solid var(--cr-accent)` for zero/credit, `--cr-danger` for payable) so it stands out unmistakably as the workspace's **single visual focal point**.
  - **Fix `1280×800` vertical clipping:** Tighten internal vertical rhythm (`gap: var(--cr-space-3)` instead of `var(--cr-space-4)`, compact `.heroBlock` padding `var(--cr-space-3) var(--cr-space-4)`, tighter `.summaryRow` padding `var(--cr-space-2)`, compact Art. 77 status alert) so the entire card — including the quick-jump link `Ver desglose paso a paso y Tarifa N° 1` — fits comfortably inside an `800px`-tall desktop viewport.
  - Remove `text-transform: uppercase` and `0.7rem` on `.calloutLabel`, `.heroLabel`, and `.heroMetricLabel`.
  - Keep WCAG AA contrast verified in US-009 (`.savingsCallout`, `.suboptimalCallout`, and `.heroBlock` remain on `var(--cr-bg)` for `>= 5.5:1` contrast in both dark and light themes).
- **`src/components/MobileStickySummaryBar.tsx` & `MobileStickySummaryBar.module.css` (modify):**
  - Polish spacing, tabular numeric alignment, and wrapping behavior on `360px` viewports with large million-Bolívar totals so `primaryBs` and `Ver desglose` never collide or truncate ungracefully.
- **`src/components/TaxBreakdownSection.tsx` & `TaxBreakdownSection.module.css` (modify):**
  - Add subtle step prefix (`04`) beside `Desglose del cálculo y Tarifa N° 1` (preserving `#desglose-calculo` and `tabIndex={-1}`).
  - Keep header metadata clean and restrained (`outline` badge for exercise/UT, `mint` only when itemized regime is active).
- **`src/components/TaxRateIndicatorsCard.tsx` & `TaxRateIndicatorsCard.module.css` (modify):**
  - Remove `text-transform: uppercase` on `.kpiLabel` and `.comparisonTitle`; remove decorative `Carga real` solid mint badge (replace with subtle `outline` or clean caption).
  - Ensure all 3 KPI cards have balanced height and clean alignment across `360px`, `768px`, and `1280px+`.
- **`src/components/TaxStepBreakdownTable.tsx/.module.css` & `Tarifa1BracketsTable.tsx/.module.css` (modify):**
  - Remove `text-transform: uppercase` and `0.7rem` on table headers and `.statusLabel` (use crisp sentence-case `--cr-font-label` at `--cr-text-xs`).
  - Refine row padding and subtle horizontal scroll hint shadow/border contrast so tables remain effortless to scan on `360px` mobile and `768px` tablet without horizontal document overflow.
- **`src/components/TaxTermHelp.tsx` & `TaxTermHelp.module.css` (modify):**
  - Keep `24×24px` visual trigger + `44×44px` coarse-pointer `::after` hit area (US-009 guarantee) while harmonizing border/hover contrast in dark and light themes.

#### E. Drawers, Dialogs & Banners
- **`src/components/FiscalParametersDrawer.tsx` & `FiscalParametersDrawer.module.css` (modify):**
  - Introduce canonical `@carlosreyesdev/ui/accordion` (`<cr-accordion multiple>`) wrapping the 3 logical parameter groups (`Unidad Tributaria y umbrales de declaración`, `Desgravámenes, topes de vivienda y rebajas`, `Tarifa N° 1 — Tramos progresivos (Art. 50)`), all **`open` by default** so existing E2E tests and immediate scanning work without extra clicks while users can fold completed groups when editing dense Tarifa N° 1 brackets.
  - Remove `text-transform: uppercase` on `.bracketTitle`.
  - Keep exact input `name` attributes, error messages, `'Restaurar valores oficiales'`, and `'Cerrar'` button labels.
- **`src/components/SimulationHistoryDrawer.tsx/.module.css`, `SaveSimulationDialog.tsx/.module.css`, `ResetSimulationDialog.tsx`, `ShareSimulationDialog.tsx/.module.css`, `ManualCopyDialog.tsx`, `SharedSimulationBanner.tsx` (modify):**
  - Harmonize action hierarchy (primary vs. outline vs. ghost vs. danger), consistent `gap`/padding rhythm, and tabular numeric alignment inside history cards and save preview box.
  - Ensure `SimulationHistoryDrawer` cards handle long simulation names and large Bolívares totals cleanly at `360px` without horizontal overflow.

#### F. Venezuelan Spanish (`es-VE`) Microcopy Audit (Contract-Preserving)
Audit and harmonize every user-facing string across components and notices while **strictly preserving all asserted E2E & unit test text contracts**:
- **Active voice & CTA/feedback vocabulary alignment:**
  - Toolbar & dialogs: ensure button verbs match confirmation feedback consistently (`Guardar simulación` → `Simulación "..." guardada en tu historial.`, `Copiar resumen` → `Resumen copiado al portapapeles.`, `Compartir enlace` → `Enlace compartido copiado al portapapeles.`, `Limpiar simulación` → `Calculadora reiniciada. Tu historial guardado permanece intacto.`). Note: verify existing `App.test.tsx` / `useSimulationPersistence.test.ts` assertions before modifying hook notice strings and update unit tests only if a wording improvement intentionally refines them.
  - Eliminate passive/system-jargon phrasing where not asserted by tests (e.g., clarify `Auto-guardado local activo` / `Sin almacenamiento local (solo en memoria)` cleanly while preserving `Borrador guardado automáticamente` and `Borrador local protegido` asserted by E2E; keep `localStorage` in `history-privacy-notice` since `SimulationHistoryDrawer.test.tsx` and `e2e/simulation-history.spec.ts` explicitly assert `/localStorage/i`).
  - Actionable empty states & errors: ensure empty states (`Sin ingresos registrados`, `Aún no tienes simulaciones guardadas`) and inline validation/cap alerts state clearly what happened and the concrete next action without apologetic or vague language.

### 4. Edge Cases & Non-Regression Guarantees
- **Dense real-world datasets:** Test with 12+ mixed `Bs`/`USD` itemized monthly income rows, large Bolívares amounts (`Bs. 125.000.000,00+`), simultaneous housing cap warning + custom UT indicator + Art. 77 mandatory filing alert, verifying zero text clipping, zero overlapping controls, and `document.documentElement.scrollWidth <= window.innerWidth` at `360px`, `768px`, and `1280px`.
- **Theme parity:** Every new/modified CSS rule uses semantic `--cr-*` tokens exclusively; verified visually and via `@axe-core/playwright` WCAG 2.1 AA in both `dark` and `light` themes.
- **Zero domain/schema changes:** No changes to `src/domain/islr.ts`, `src/domain/itemized-deductions.ts`, `src/domain/bcv-rates.ts`, `src/domain/simulation.ts`, or `src/domain/share-codec.ts`.

## Implementation Subtasks
- [x] **T1:** Add `<cr-accordion>` and `<cr-accordion-item>` JSX declarations to `src/types/cr-elements.d.ts`, add `prefers-reduced-motion` safeguards and section anchor `scroll-margin-top` rules in `src/styles/global.css`, and refine shell/utility/sticky-summary grid rules in `src/styles/layout.module.css`.
- [x] **T2:** Refine `<AppHeader />`, `<AppFooter />`, `<SimulationToolbar />`, and `<FiscalSummaryBar />` (and their CSS Modules) to strip redundant outer `<cr-card>` wrappers and ALL-CAPS eyebrows, calm badge/button hierarchy, and recover above-the-fold height while preserving all 1-click actions and landmarks.
- [x] **T3:** Create `<WorkspaceStepNav />` (`src/components/WorkspaceStepNav.tsx` + `WorkspaceStepNav.module.css`) for the 4 sequential ISLR steps (`01 Ingresos`, `02 Desgravámenes`, `03 Rebajas y créditos`, `04 Desglose y Tarifa N° 1`) and wire it with section anchor IDs in `src/app/App.tsx`.
- [x] **T4:** Refine the Income flow (`BcvReferenceBar`, `IncomeSection`, `IncomeEntryRow`, and `IncomeTotalsCard` + CSS Modules): flatten nested box-in-box panels, remove ALL-CAPS eyebrows, align date/currency/amount controls cleanly, and replace cramped `<cr-stat>` tiles in `IncomeTotalsCard` with a responsive tabular ledger strip supporting million/billion-Bolívar figures without awkward wrapping.
- [x] **T5:** Refine the Deductions flow (`DeductionsSection`, `DeductionExpenseField`, `DeductionComparisonPanel` + CSS Modules): flatten nested expense cards and double-boxed housing fields into hairline-divided form rows, remove decorative pills and `0.7rem`/ALL-CAPS labels, tighten `Respaldo documental` copy, and keep cap progress/alerts visually crisp.
- [x] **T6:** Refine the Rebates & Credits flow (`RebatesAndCreditsSection`, `CurrencyAmountField` + CSS Modules): fix the `360px` mobile `Total rebajas` horizontal overflow bug, fix `.stepperGroup` alignment across all viewports (eliminating hardcoded `padding-top: 1.4rem`), flatten nested borders into hairline rows, and harmonize currency/amount alignment with Deductions.
- [x] **T7:** Elevate and compact the single visual focal point (`TaxResultSummaryCard` + `MobileStickySummaryBar`) and polish the Breakdown section (`TaxBreakdownSection`, `TaxRateIndicatorsCard`, `TaxStepBreakdownTable`, `Tarifa1BracketsTable`, `TaxTermHelp`): switch summary card to `variant="elevated"` fitting cleanly in `1280×800`, remove ALL-CAPS/`0.7rem` labels and decorative badges, and verify table legibility across viewports.
- [x] **T8:** Polish drawers, dialogs, banners, and `es-VE` microcopy (`FiscalParametersDrawer` with `<cr-accordion multiple>` default-open groups, `SimulationHistoryDrawer`, `SaveSimulationDialog`, `ResetSimulationDialog`, `ShareSimulationDialog`, `ManualCopyDialog`, `SharedSimulationBanner`), ensuring active voice, consistent CTA/confirmation vocabulary, and clean `360px` mobile layouts.
- [x] **T9:** Add component tests for `<WorkspaceStepNav />` (`src/components/WorkspaceStepNav.test.tsx`), update any component tests affected by refined structure/copy, and add Playwright E2E regression suite `e2e/ui-ux-polish.spec.ts` validating zero overflow/clipping, dense 12-row mixed `Bs`/`USD` + million-Bs legibility, above-the-fold workspace visibility, token-only styling (zero hardcoded colors), and WCAG 2.1 AA across `360px`, `768px`, and `1280px` in dark and light themes.
- [x] **T10:** Execute full automated validation (`typecheck`, `lint`, `test`, `build`, `test:e2e`) AND perform a mandatory Playwright screenshot-based visual self-critique across empty, populated, itemized, comparison, breakdown, fiscal drawer, history drawer, and error/cap states in both **dark and light themes** at `360px`, `768px`, and `1280px`, fixing any subtle visual imperfections before final verification.

## Verification Plan

### Static & Token Compliance Audits
- Verify zero hardcoded hex/rgb/hsl colors in `src/**/*.css` (excluding `src/styles/print.css`), zero `text-transform: uppercase` on form/section labels/eyebrows, and zero hardcoded `0.7rem` font sizes.
- Verify all `<cr-*>` imports use per-component entry points (`@carlosreyesdev/ui/<component>`) and every attribute/event/slot/part matches `node_modules/@carlosreyesdev/ui/custom-elements.json`.

### Unit & Component Tests (`pnpm test`)
1. **`src/components/WorkspaceStepNav.test.tsx` (new):**
   - Renders semantic navigation landmark with all 4 sequential step anchors (`#seccion-ingresos`, `#seccion-desgravamenes`, `#seccion-rebajas`, `#desglose-calculo`) and live numeric/regime context labels.
2. **Existing component & integration suites (non-regression + updates):**
   - `src/app/App.test.tsx`, `IncomeSection.test.tsx`, `DeductionsSection.test.tsx`, `RebatesAndCreditsSection.test.tsx`, `TaxResultSummaryCard.test.tsx`, `TaxBreakdownSection.test.tsx`, `TaxTermHelp.test.tsx`, `FiscalParametersDrawer.test.tsx`, `SimulationHistoryDrawer.test.tsx`, `MobileStickySummaryBar.test.tsx`, `PrintableTaxReport.test.tsx` — 100% pass with zero regressions.

### Browser E2E & Visual Layout Regression Tests (`pnpm test:e2e`)
- **`e2e/ui-ux-polish.spec.ts` (new):**
  1. **Above-the-fold & single focal point (`1280×800` & `1280×900`):** Confirm both `#seccion-ingresos` heading/primary input and the `<TaxResultSummaryCard />` hero outcome sit above the fold on initial load, and the entire sticky summary card fits comfortably within the viewport without unscrollable bottom clipping.
  2. **Dense real-world dataset & zero overflow/clipping (`360×800`, `768×1024`, `1280×800`):** Populate 12 mixed `Bs`/`USD` monthly income entries with multi-million Bolívar totals (`Bs. 125.000.000,00+`), capped housing mortgage deduction, custom UT parameter, and dependents; assert:
     - `document.documentElement.scrollWidth <= window.innerWidth` at all three viewports.
     - Zero right-edge bounding-box overflow on `.dependentsSummaryBar`, `IncomeTotalsCard`, `IncomeEntryRow`, `FiscalSummaryBar`, `SimulationToolbar`, and `SimulationHistoryDrawer` cards (specifically proving the baseline `360px` `Total rebajas` overflow bug is permanently fixed).
     - Dependents stepper buttons align cleanly with the dependents input without floating gaps.
  3. **Sequential step navigation & progressive disclosure:** Clicking each step anchor in `<WorkspaceStepNav />` scrolls smoothly to its target section; toggling `<cr-accordion-item>` groups inside `<FiscalParametersDrawer />` collapses/expands cleanly while preserving live input values and validation errors.
  4. **Dual-theme WCAG 2.1 AA parity:** Run `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) in both `dark` and `light` themes on desktop (`1280×800`), tablet (`768×1024`), and mobile (`360×800`) across empty, dense-populated, cap-warning, and drawer states with `0` violations.
- **Full existing E2E suite non-regression:** All US-001 through US-009 specs (`app-shell`, `fiscal-parameters`, `income-bcv`, `islr-calculation`, `itemized-deductions`, `tax-breakdown`, `simulation-history`, `share-copy-print`, `mobile-a11y-offline`) pass 100%.

### Manual Screenshot Self-Critique (Mandatory per `frontend-design` & AC1/AC5)
Capture and visually inspect screenshots from the built production `dist/` across:
- **Themes:** Dark (`data-theme="dark"`) and Light (`data-theme="light"`).
- **Viewports:** Mobile (`360×800`), Tablet (`768×1024`), Desktop (`1280×800` / `1280×900`).
- **Key states:** Empty state, lump-sum & itemized 12-row mixed `Bs`/`USD` income, Single vs. Itemized comparison with housing cap warning, Tarifa N° 1 breakdown, `FiscalParametersDrawer` (with validation errors), and `SimulationHistoryDrawer`.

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
- **Design & System Compliance (`frontend-design` + `carlosreyesdev-ui`):**
  - Executed the two-pass "Venezuelan Fiscal Ledger" design architecture defined in `ADR-012`.
  - Audited `src/**/*.css` (excluding `src/styles/print.css`) for zero hardcoded color values (`#hex`/`rgb`/`hsl`), zero `text-transform: uppercase` template eyebrows, and zero hardcoded `0.7rem` font sizes.
  - Added `<cr-accordion>` / `<cr-accordion-item>` JSX declarations in `src/types/cr-elements.d.ts` verified against `node_modules/@carlosreyesdev/ui/custom-elements.json` and `dist/components/accordion/accordion.d.ts`, using per-component imports throughout.
- **Key Files Created:**
  - `src/components/WorkspaceStepNav.tsx`, `src/components/WorkspaceStepNav.module.css`, `src/components/WorkspaceStepNav.test.tsx` — 4-step sequential ISLR navigation bar (`01`–`04`) with live UT/regime/bracket readouts and focus/scroll navigation.
  - `e2e/ui-ux-polish.spec.ts` — Playwright E2E regression suite verifying above-the-fold layout on `1280×800`/`1280×900`, dense 12-row mixed `Bs`/`USD` + `Bs. 129.900.000,00` dataset with zero overflow across `360px`/`768px`/`1280px`, dependents stepper alignment, step navigation, accordion state persistence, and dual-theme WCAG 2.1 AA parity.
- **Key Files Modified:**
  - Shell & utility ribbons: `src/styles/global.css`, `src/styles/layout.module.css`, `src/app/App.tsx`, `src/components/AppHeader.tsx`, `src/components/AppFooter.tsx`, `src/components/SimulationToolbar.tsx/.module.css`, `src/components/FiscalSummaryBar.tsx/.module.css`.
  - Form-heavy flows: `src/components/BcvReferenceBar.tsx/.module.css`, `src/components/IncomeSection.tsx/.module.css/.test.tsx`, `src/components/IncomeEntryRow.tsx/.module.css`, `src/components/IncomeTotalsCard.tsx/.module.css`, `src/components/DeductionsSection.tsx/.module.css`, `src/components/DeductionExpenseField.tsx/.module.css`, `src/components/DeductionComparisonPanel.tsx/.module.css`, `src/components/RebatesAndCreditsSection.tsx/.module.css`, `src/components/CurrencyAmountField.tsx/.module.css`.
  - Focal summary, breakdown & overlays: `src/components/TaxResultSummaryCard.tsx/.module.css`, `src/components/MobileStickySummaryBar.module.css`, `src/components/TaxBreakdownSection.tsx/.module.css`, `src/components/TaxRateIndicatorsCard.tsx/.module.css`, `src/components/TaxStepBreakdownTable.module.css`, `src/components/Tarifa1BracketsTable.module.css`, `src/components/TaxTermHelp.module.css`, `src/components/FiscalParametersDrawer.tsx/.module.css`, `src/components/SimulationHistoryDrawer.tsx/.module.css`, `src/components/SaveSimulationDialog.module.css`, `src/components/ShareSimulationDialog.tsx`.
- **Screenshot Visual Self-Critique Findings & Fixes:**
  - Captured and inspected rendered production `dist/` screenshots across dark & light themes at `360×800`, `768×1024`, and `1280×800`.
  - Caught and fixed mobile vertical phantom height caused by `flex: 1 1 <N>px` inside `flex-direction: column` containers across `SimulationToolbar`, `FiscalSummaryBar`, `BcvReferenceBar`, `IncomeEntryRow`, `IncomeSection`, and `CurrencyAmountField` (scoped flex-basis strictly to desktop/tablet row media queries).
  - Caught and fixed `Tarifa N° 1` orphan wrap at `768px` in `WorkspaceStepNav` using non-breaking spaces (`Tarifa\u00A0N°\u00A01`).
  - Caught and fixed `360px` two-line label wrap on `Cargas familiares` so the numeric input and `-`/`+` stepper align on the exact same row across all viewports.
  - Applied CSS `subgrid` on `IncomeTotalsCard` (`>= 768px`) so all three tabular figures align on the exact same horizontal baseline even when column labels wrap.
  - Compacted `TaxResultSummaryCard` (`padding="sm"`, tightened vertical rhythm) so the complete focal ledger fits cleanly inside `1280×800` without clipping.
- **Validation Executed:**
  - `pnpm typecheck` — passed (0 errors)
  - `pnpm lint` — passed (`biome check .`, 146 files, 0 errors, 0 warnings)
  - `pnpm test` — passed (39 test files, 198/198 tests)
  - `pnpm build` — passed (production bundle built cleanly)
  - `pnpm test:e2e` — passed (46/46 Playwright tests including all US-001..US-010 specs and dual-theme WCAG 2.1 AA audits)

## Verification Log
- **Date:** 2026-12-03
- **Verdict:** PASS (`done`)
- **Automated Checks Executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — PASS (0 errors)
  - `pnpm lint` (`biome check .`) — PASS (146 files checked, 0 errors, 0 warnings)
  - `pnpm test` (`vitest run`) — PASS (39 test files, 198/198 tests)
  - `pnpm build` (`tsc -b && vite build`) — PASS (production bundle built cleanly)
  - `pnpm test:e2e` (`playwright test`) — PASS (46/46 tests across all US-001..US-010 specs, including `e2e/ui-ux-polish.spec.ts` dense-dataset overflow checks and dual-theme WCAG 2.1 AA `@axe-core/playwright` audits with 0 violations)
- **Static & Visual QA Evidence:**
  - Confirmed zero hardcoded colors (`#hex`/`rgb`/`hsl`), zero `text-transform: uppercase` rules, and zero `0.7rem` magic font sizes across `src/**/*.css` (excluding `src/styles/print.css`).
  - Confirmed zero changes to `src/domain/` or `src/services/` in commit `ffcf934`, per-component `@carlosreyesdev/ui/<component>` imports throughout, and `<cr-accordion>` / `<cr-accordion-item>` JSX definitions in `src/types/cr-elements.d.ts` matching `node_modules/@carlosreyesdev/ui/custom-elements.json`.
  - Visually inspected production `dist/` screenshots across dark & light themes at `1280×800`, `768×1024`, and `360×800` (populated calculation, `FiscalParametersDrawer`, mobile rebates & sticky bar), verifying clear single focal point, aligned subgrid tabular totals, calm ribbon/form hierarchy, and zero horizontal overflow.
