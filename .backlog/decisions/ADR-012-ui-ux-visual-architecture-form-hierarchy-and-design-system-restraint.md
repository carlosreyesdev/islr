# ADR-012: End-to-End Visual Architecture, Form-Heavy Hierarchy, and Design-System Restraint

- **Date:** 2026-12-03
- **Status:** Accepted
- **Related Stories:** US-010

## Context
After implementing US-001 through US-009, all core ISLR calculation, BCV conversion, deduction comparison, breakdown, persistence, sharing, accessibility, and offline capabilities are complete and verified. However, a ground-truth visual and code audit of the rendered application across desktop (`1280×900`, `1280×800`) and mobile (`360×800`) viewports in dark and light themes surfaced structural UX/UI friction typical of incremental feature delivery:

1. **Above-the-fold chrome crowding & accent dilution:** `<AppHeader />` plus two stacked outlined `<cr-card>` utility bars (`<SimulationToolbar />` and `<FiscalSummaryBar />`) occupy ~390 px vertically before the user reaches the first input field or live tax figure. Solid mint (`--cr-accent`) simultaneously highlights 7+ competing badges and buttons above the fold, depriving the workspace of a single clear visual focal point.
2. **Box-in-box visual fatigue:** Multiple form sections nest 3–4 bordered layers (`cr-card` → bordered subsection panel → bordered field cards → bordered inner summary bars), notably inside `IncomeSection`, `DeductionsSection` (housing input inside housing card), and `RebatesAndCreditsSection`.
3. **Concrete layout & dense-data defects observed in baseline captures:**
   - **Mobile `360px` horizontal overflow:** `.monoValue { white-space: nowrap; }` in `RebatesAndCreditsSection.module.css` causes `Total rebajas: 30 UT · Bs. 1.290,00` to bleed outside its bordered box (masked only by body `overflow-x: clip`).
   - **Dependents stepper misalignment:** Hardcoded `padding-top: 1.4rem` on `.stepperGroup` leaves an awkward vertical gap when wrapping onto a second line on narrow viewports.
   - **Cramped `<cr-stat>` totals in `IncomeTotalsCard`:** Three `<cr-stat>` tiles inside the ~680 px left workspace column render `30px` (`--cr-text-3xl`) monospace figures, breaking `Bs.` from `200.000,00`, splitting `4.651,16` / `UT` onto two lines, and misaligning cards when labels wrap — severely degrading legibility on million/billion-Bolívar figures.
   - **Sticky summary vertical clipping:** At ~820 px tall, `<TaxResultSummaryCard />` clips its bottom rows and quick-jump link on `1280×800` / `1280×900` laptop viewports.
4. **Template/generic UI patterns conflicting with `frontend-design`:** 14 instances of `text-transform: uppercase` on repetitive labels/eyebrows, non-token `0.7rem` font sizes, and decorative badge inflation (`Anexo DPN-R-25`, `DPN-R-25`, `Art. 61 · Ley de ISLR`, `Carga real`, `Sin tope`, `Valores oficiales`) competing with meaningful status indicators.

US-010 must resolve all of these issues while strictly honoring **both** the `frontend-design` skill (deliberate two-pass design plan critiqued against generic defaults, restraint, clear hierarchy, screenshot self-critique) and the `carlosreyesdev-ui` skill (`<cr-*>` components verified against `custom-elements.json`, semantic `--cr-*` tokens only, per-component imports, zero hardcoded colors), without breaking any calculation math, storage/URL schemas, WCAG 2.1 AA guarantees, or existing E2E contracts.

## Design Plan (Two-Pass `frontend-design` Process)

### Pass 1: Grounded Concept — "Venezuelan Fiscal Ledger"
- **Subject & audience:** Individual Venezuelan taxpayers and independent professionals preparing their annual *Declaración Definitiva de ISLR* (Tarifa N° 1, Art. 50) in a dual-currency (`Bs` / `USD` BCV) environment. The mental model is a crisp, authoritative **accounting ledger / fiscal worksheet** where numbers align effortlessly, legal caps and BCV conversions are transparent, and the bottom-line tax obligation updates calmly in real time.
- **Color system (100% `@carlosreyesdev/ui` semantic `--cr-*` tokens, zero hardcoded hex):**
  - Canvas & structural surfaces: `--cr-bg` (`#0A0A0A` dark / `#FFFFFF` light), `--cr-surface` (`#121212` / `#F6F8F9`), `--cr-surface-elevated` (`#1B1B1B` / `#EEF1F4`), hairline rules `--cr-border` / `--cr-border-strong`.
  - Primary interactive & positive-outcome accent: Mint (`--cr-accent` / `--cr-accent-text` / `--cr-accent-surface`) reserved strictly for the primary focal ledger, active controls, optimal recommendations, active Tarifa N° 1 bracket, and tax-credit outcomes.
  - Secondary structural accent: Violet (`--cr-secondary` / `--cr-secondary-text`) reserved strictly for manual overrides / secondary metadata markers (`Manual`, `Tasa manual`, active bracket rate badge).
  - Semantic status: Warning (`--cr-warning` / `--cr-warning-text`) for Art. 77 filing thresholds, legal caps, custom parameters, and offline/stale states; Danger (`--cr-danger` / `--cr-danger-surface`) for tax payable balances, validation errors, and destructive confirmations.
- **Typography & alignment:**
  - `Roboto Mono` (`--cr-font-display` / `--cr-font-label` / `--cr-font-mono`) with `font-variant-numeric: tabular-nums` for headings, KPIs, step numbers, currency figures (`Bs`, `USD`, `UT`, `%`), and compact sentence-case labels (`--cr-text-xs` minimum — zero `0.7rem` magic sizes).
  - `Roboto` (`--cr-font-sans`) for body copy, helper hints, legal notices, and form inputs, constrained to readable line lengths (`<= 75ch` / `--cr-measure-wide`).
  - Left-aligned prose and form labels; right-aligned tabular numeric columns in summary rows and tables.
- **Layout concept (ASCII wireframe — Desktop `>= 1024px`):**
  ```text
  +------------------------------------------------------------------------+
  | Header: Calculadora ISLR Venezuela  [2026] [Estado opcional] [Theme]   |
  +------------------------------------------------------------------------+
  | Command ribbon (hairline): [Borrador local · status]  [Save|Hist|New] | [Share|Copy|PDF]
  +------------------------------------------------------------------------+
  | Fiscal ribbon (hairline):  UT Bs. 43,00 (?) | Único 774 UT | G.O. ...  [Configurar parámetros]
  +------------------------------------------------------------------------+
  | Flow nav (4 real steps):   01 Ingresos | 02 Desgravámenes | 03 Rebajas | 04 Desglose
  +------------------------------------------------------------------------+
  |  [Left: Quiet Hairline Form Sheets]        | [Right: Sticky FOCAL]     |
  |  +---------------------------------------+ | +=======================+ |
  |  | 01 Ingresos del ejercicio   [Mode]    | | | Resultado estimado    | |
  |  |  -- BCV inline reference strip --     | | | [Art. 77 compact bar] | |
  |  |  Form controls (direct, no inner box) | | | +-------------------+ | |
  |  |  -- Responsive tabular totals bar --  | | | | IMPUESTO A PAGAR  | | |
  |  +---------------------------------------+ | | | Bs. 15.185,00     | | |
  |  | 02 Desgravámenes (Art. 59 y 60)       | | | | UT | Ref. USD     | | |
  |  |  -- Compact doc note & total strip -- | | | +-------------------+ | |
  |  |  Hairline-divided Art. 59 rows        | | | Compact 7-line ledger | |
  |  |  -- Single vs. Itemized comparison -- | | | [Ver desglose ↓]      | |
  |  +---------------------------------------+ | +=======================+ |
  |  | 03 Rebajas, retenciones y créditos    | | (Fits cleanly in 800px)   |
  |  +---------------------------------------+ |                           |
  +------------------------------------------------------------------------+
  | 04 Desglose del cálculo y Tarifa N° 1 (Full-width analytical sheet)    |
  |   [3 balanced Rate KPIs] -> [8-step table] -> [8-bracket Tarifa N° 1]  |
  +------------------------------------------------------------------------+
  ```

### Pass 2: Critique Against Generic/Templated Defaults & Revisions
Reviewing Pass 1 against `frontend-design` anti-patterns led to five explicit revisions before coding:
1. **Cut ALL-CAPS template eyebrows everywhere:** Removed all 14 `text-transform: uppercase` labels (`SIMULACIÓN`, `PARÁMETROS FISCALES`, `TIPO DE CAMBIO BCV`, `RÉGIMEN ACTIVO`, `SIN IMPUESTO A PAGAR`, etc.). Replaced with clean sentence-case `--cr-font-label` at `--cr-text-xs` so labels read naturally in Spanish rather than stamped-on dashboard chrome.
2. **Eliminate gratuitous middle-dot meta strings and decorative badge pills:** Removed decorative pills (`Anexo DPN-R-25`, `DPN-R-25`, `Art. 61 · Ley de ISLR`, `Art. 59 vs. Art. 60`, `Solo una opción`, `Carga real`, `Sin tope`) or demoted them to quiet inline text/subtle `outline` metadata so badges strictly encode dynamic states.
3. **Justify sequential numbering (`01`–`04`) strictly by true sequence:** Because Venezuelan ISLR calculation is legally a 4-stage sequential funnel (Gross/Net Income → Deductions → Rebates & Credits → Progressive Tariff & Final Balance), numbered flow anchors encode real procedural order rather than decoration.
4. **Spend boldness in ONE place:** Demoted top utility cards and `Guardar simulación` from solid mint / outlined card chrome to quiet hairline ribbons so the **elevated sticky `<TaxResultSummaryCard />`** is the unmistakable visual anchor of the entire page.
5. **Restrain motion strictly to user-triggered state changes:** Zero staggered page-load animations or hover lifts on static cards; honor `prefers-reduced-motion` across all CSS transitions and smooth anchor scrolling.

## Options Considered

### Decision 1: Top Utility Chrome (`SimulationToolbar` & `FiscalSummaryBar`)
1. **Option A (Chosen): Borderless hairline ribbons with direct 1-click actions.**
   - *Summary:* Remove `<cr-card variant="outlined">` wrappers and ALL-CAPS eyebrows from both bars; render them as two slim hairline-separated horizontal bands. Demote `Guardar simulación` from `variant="primary"` to `variant="outline"` (or `secondary` without screaming solid mint) while keeping all 6 simulation/export buttons and `Configurar parámetros` visible at 1 click.
   - *Pros:* Recovers ~130–150 px above the fold, removes competing mint clutter, preserves 1-click ergonomics for frequent export/copy tasks, and maintains 100% compatibility with existing E2E suites.
   - *Cons:* Slightly wider action row on tablet/mobile (mitigated cleanly with balanced two-group wrapping and `44px` mobile touch targets).
2. **Option B: Collapse export actions into a `<cr-dropdown>` ("Exportar") and hide fiscal summary behind a header button.**
   - *Summary:* Move `Compartir enlace`, `Copiar resumen`, and `Imprimir / PDF` into a dropdown menu.
   - *Pros:* Fewer visible buttons on the top row.
   - *Cons:* Adds an extra click for primary portability actions, hides the active UT / Gaceta Oficial reference from immediate verification, and breaks direct button/region locators across US-002 and US-008 E2E tests.

### Decision 2: Form-Heavy Layout Architecture & Progressive Disclosure
1. **Option A (Chosen): Flat hairline-divided form sheets + elevated sticky result focal point + responsive tabular totals + non-blocking progressive disclosure.**
   - *Summary:* Flatten nested bordered cards inside `IncomeSection`, `DeductionsSection`, and `RebatesAndCreditsSection` into hairline-divided form rows; elevate `<TaxResultSummaryCard />` (`variant="elevated"`, tightened vertical cadence + `max-height: calc(100dvh - 2rem)` overflow safety); add a compact `<WorkspaceStepNav />` for the 4 sequential calculation stages; replace cramped `<cr-stat>` tiles in `IncomeTotalsCard` with a responsive tabular ledger strip that cleanly formats million/billion-Bolívar figures; use `<cr-accordion multiple>` (all 3 groups open by default) inside `<FiscalParametersDrawer />` so users can optionally collapse sections while editing UT/brackets. Keep primary form inputs and both breakdown tables directly visible on the main canvas.
   - *Pros:* Eliminates box-in-box fatigue, fixes all observed mobile/desktop clipping bugs, improves orientation across long forms, preserves immediate scannability of comparisons and breakdown tables, and keeps all US-002..US-009 E2E tests passing without regressions.
   - *Cons:* Page remains full-length vertically (mitigated directly by `<WorkspaceStepNav />`, tighter row density, and persistent desktop/mobile live summaries).
2. **Option B: Collapse itemized deductions or split `TaxBreakdownSection` tables into `<cr-tabs>` by default.**
   - *Summary:* Hide Art. 59 fields or Tarifa N° 1 table behind tabs/accordions until expanded.
   - *Pros:* Shorter initial page scroll.
   - *Cons:* Hides core live comparison data behind extra clicks and conflicts with existing automated E2E tests expecting direct access to Art. 59 inputs and simultaneous breakdown tables.

### Decision 3: Typography, Badge Restraint, and `es-VE` Microcopy Audit
1. **Option A (Chosen): Token-strict sentence-case typography + status-only badges + active-voice `es-VE` microcopy audit (contract-preserving).**
   - *Summary:* Eliminate all `text-transform: uppercase` labels and `0.7rem` hardcoded sizes; restrict solid `mint` badges to live outcome/recommendation/active-bracket highlights; audit user-facing copy across forms, dialogs, empty states, and notices for active voice, consistent CTA/toast verbs, and plain Venezuelan Spanish without altering asserted legal/test strings (`SENIAT`, `Tarifa N° 1`, `Gaceta Oficial`, `localStorage` where asserted in privacy test, exact button accessible names).
   - *Pros:* Achieves studio-grade typographic polish and clear UX writing while guaranteeing zero regression across all 195 unit tests and 42+ E2E tests.
   - *Cons:* Minor wording constraints where existing tests assert exact phrases (documented explicitly in US-010 Technical Design).

## Decision
Adopt **Option A** across all three decisions:
1. Consolidate top utility chrome into compact hairline ribbons (`<SimulationToolbar />` + `<FiscalSummaryBar />`) with calm action hierarchy and direct 1-click access.
2. Refactor the calculator into a cohesive **Venezuelan Fiscal Ledger** layout: `<WorkspaceStepNav />` 4-step anchor navigation, flat hairline-divided form sheets, responsive tabular `<IncomeTotalsCard />`, elevated compact sticky `<TaxResultSummaryCard />`, and `<cr-accordion multiple>` progressive disclosure in `<FiscalParametersDrawer />` (default-open).
3. Enforce strict `--cr-*` token usage (zero hardcoded colors, zero `0.7rem`, zero ALL-CAPS template eyebrows), status-only badge restraint, active-voice `es-VE` microcopy consistency, and automated multi-viewport / dual-theme visual and dense-data E2E verification.

## Consequences
- **Positive:**
  - Calculator inputs and live result appear immediately above the fold on desktop (`1280×800`).
  - Fixes real visual defects caught in baseline screenshots (mobile `Total rebajas` overflow, misaligned dependents stepper, wrapped `Bs.` figures in `IncomeTotalsCard`, clipped sticky summary card on `1280×800`).
  - Dramatic reduction in visual clutter, box-in-box nesting, and competing mint badges across both dark and light themes.
  - Establishes reusable `<cr-accordion>` / `<cr-accordion-item>` JSX typings in `src/types/cr-elements.d.ts` and a dedicated Playwright UI/UX layout & dense-data regression suite (`e2e/ui-ux-polish.spec.ts`).
- **Trade-offs & constraints:**
  - Existing unit and E2E selectors (`data-testid`, landmark `aria-label`s, button names, and domain wording contracts) must be preserved or carefully synchronized during implementation.
  - Because `IncomeTotalsCard` moves from `<cr-stat>` to a custom tabular ledger strip built strictly on `--cr-*` tokens, `IncomeTotalsCard.tsx` no longer imports `@carlosreyesdev/ui/stat` (reducing unused bundle weight while preventing 30px overflow on multi-million Bolívar inputs).
  - Visual polish requires mandatory Playwright screenshot self-critique across `360px`, `768px`, and `1280px+` in both dark and light themes during `implement` before marking the story ready for `verify`.
