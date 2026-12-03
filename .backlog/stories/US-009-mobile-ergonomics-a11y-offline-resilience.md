---
id: US-009
title: Mobile ergonomics, WCAG AA accessibility, metadata, and offline resilience
epic: Quality & Modern Frontend Experience
status: done
priority: medium
depends_on: [US-006, US-007, US-008]
created_at: 2026-12-01
updated_at: 2026-12-03
---

# US-009: Mobile ergonomics, WCAG AA accessibility, metadata, and offline resilience

## User Story
As a user operating the calculator from a mobile phone, via keyboard/screen reader, or over an unreliable internet connection, I want an ergonomic, accessible, and resilient experience in all conditions, so that I can complete my ISLR simulation smoothly without friction, accessibility barriers, or interruptions.

## Scope
- **In scope:**
  - **Mobile ergonomics:** Compact sticky/accessible live summary bar on small viewports so the estimated tax remains visible while editing inputs, appropriate numeric virtual keyboards (`inputmode="decimal"` / `"numeric"`), and comfortable touch targets.
  - **Accessibility (WCAG 2.1 AA):** Full keyboard navigation with logical tab order and visible focus indicators, properly associated semantic labels, valid heading/landmark hierarchy, WCAG AA contrast in both light and dark themes, and restrained live-region announcements for validation errors and major state updates.
  - **Metadata & discoverability:** `lang="es-VE"` on the root document, descriptive page title, meta description, Open Graph tags for link previews, and favicon.
  - **Offline resilience & production quality:** Full offline usability once loaded (using manual or cached BCV rates) with a clear indicator when live rate refresh is unavailable, fast static load times, and zero console errors in the GitHub Pages production build.
- **Out of scope:**
  - Publishing native mobile apps to the App Store or Google Play.
  - Push notifications.

## Acceptance Criteria
- [x] Given a user on a mobile viewport (≤ 640px) scrolling through income and deduction inputs, when they modify any amount, then a compact persistent summary immediately reflects the updated result (tax payable / balance in favor and recommended regime) with quick navigation to the full breakdown.
- [x] Given a keyboard-only user (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`), when navigating the entire application (inputs, fiscal parameters, comparison, history, and share/export controls), then 100% of features are operable with visible focus and zero focus traps.
- [x] Given an accessibility audit in both light and dark themes, when contrast, labels, ARIA roles, and landmarks are evaluated, then the app meets WCAG 2.1 Level AA with zero critical or serious violations.
- [x] Given an offline browser (or blocked external rate requests) after initial page load, when the user enters `Bs` and `USD` values with manual or cached rates, then calculations, comparisons, local history, summary copying, and printing all work without errors or blocking overlays.
- [x] Given the deployed GitHub Pages build, when inspecting document metadata, then `lang="es-VE"`, title, meta description, favicon, and valid Open Graph tags are present.

## Edge Cases & Constraints
- The mobile sticky summary bar must not obscure bottom action buttons or collide awkwardly with the virtual keyboard when an input is focused.
- `aria-live` announcements must avoid firing on every keystroke while typing numbers (debounce or announce only on meaningful events such as errors, regime changes, or save/copy confirmations).

---
<!-- Populated by the `refine` skill -->
## Technical Design

> **Architectural Decision Record:** [ADR-011: Mobile Sticky Summary, Upstream Design-System WCAG AA Fixes, Restrained Live Regions, Open Graph Metadata, and Runtime Offline Resilience](../decisions/ADR-011-mobile-ergonomics-wcag-aa-metadata-and-offline-resilience.md)

### 1. Upstream Design System Upgrade (`@carlosreyesdev/ui@^1.6.0`) & Tooling
- **Upgrade `@carlosreyesdev/ui` to `^1.6.0`** (after verifying `node_modules/@carlosreyesdev/ui/custom-elements.json`):
  - Resolves all upstream design-system accessibility and mobile ergonomics gaps natively without consumer Shadow DOM monkey-patches:
    - `<cr-switch>` accessible name association on `button[role="switch"]`.
    - `<cr-popover>` / `<cr-dropdown>` valid trigger ARIA attributes (no `aria-expanded` on roleless `<div>`).
    - `<cr-drawer>` single modal `<dialog>` semantics (no duplicate nested `role="dialog"`).
    - `delegatesFocus: true` / focus delegation across interactive `<cr-*>` controls so `<cr-dialog>` and `<cr-drawer>` restore focus reliably to `<cr-button>` / `<cr-icon-button>` triggers.
    - `<cr-input>` forwarding of `inputmode`, `enterkeyhint`, and `autocomplete` to its inner Shadow DOM `<input part="input">`.
    - `<cr-alert>` `live="off"` support for static reference notes and live-updating numeric callouts.
    - Localized `closeLabel` / `dismissLabel` / `clearLabel` props for WCAG 3.1.2 (Language of Parts) compliance in `es-VE`.
    - WCAG AA `>= 4.5:1` token contrast for dark `--cr-on-danger` and both dark/light `--cr-surface-elevated`.
- **Add `@axe-core/playwright@^4.14.1`** as a `devDependency` for automated WCAG 2.1 Level AA E2E verification (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`).
- **Update `src/types/cr-elements.d.ts`** if any new `<cr-*>` attributes (`live`, `closeLabel`, `dismissLabel`, `clearLabel`, `enterKeyHint`, `autoComplete`) require explicit JSX typing beyond `CrCustomProps<T>`.

### 2. Mobile Ergonomics (`<= 640px` / `< 1024px`)

#### 2.1 Compact Persistent Mobile Summary Bar
- **Hook: `src/hooks/useMobileStickyBarVisibility.ts`**
  - Signature:
    ```ts
    export interface UseMobileStickyBarVisibilityOptions {
      summaryCardRef: RefObject<HTMLElement | null>;
      keyboardHeightThresholdPx?: number; // default: 150
    }

    export interface MobileStickyBarVisibilityState {
      isSummaryCardVisible: boolean;
      isVirtualKeyboardOpen: boolean;
      shouldShowBar: boolean;
    }
    ```
  - **Summary card overlap suppression:** Observes `summaryCardRef.current` with `IntersectionObserver` (`threshold: 0.25`). When `entry.isIntersecting` is `true`, sets `isSummaryCardVisible = true` so the compact bar yields to the full `<TaxResultSummaryCard />`. Gracefully defaults to `isSummaryCardVisible = false` when `IntersectionObserver` is unavailable.
  - **Virtual keyboard collision prevention:** Subscribes to `window.visualViewport` (`resize` event) when available. Marks `isVirtualKeyboardOpen = true` ONLY when `window.innerHeight - window.visualViewport.height > keyboardHeightThresholdPx` AND an editable element (`input`, `textarea`, `select`, `[contenteditable="true"]`, or a `cr-input` / `cr-textarea` host) is currently focused. Resets to `false` on `focusout` or when viewport height recovers. This prevents collisions with real iOS/Android soft keyboards while keeping instant reactive updates visible when editing on narrow viewports without an overlaid keyboard.
  - `shouldShowBar = !isSummaryCardVisible && !isVirtualKeyboardOpen`.

- **Component: `src/components/MobileStickySummaryBar.tsx` + `MobileStickySummaryBar.module.css`**
  - Props:
    ```ts
    export interface MobileStickySummaryBarProps {
      result: IslrCalculationResult;
      comparison: DeductionComparisonResult;
      visible: boolean;
      onNavigateToBreakdown: () => void;
    }
    ```
  - Rendered as a `.no-print` sibling in `<div className={styles.shell}>` with `role="region"` and `aria-label="Resumen rápido del resultado ISLR"` and `data-testid="mobile-sticky-summary-bar"`.
  - Hidden unconditionally via CSS at `@media (min-width: 1024px) { display: none; }` (desktop already has the sticky right sidebar). When `!visible`, renders `hidden` / `aria-hidden="true"` (or returns `null` so closed controls do not trap or pollute keyboard tab order).
  - Compact 2-zone horizontal layout (`position: fixed; inset-inline: 0; bottom: 0; z-index: var(--cr-z-sticky)`), styled strictly with `--cr-*` tokens (`--cr-surface`, `1px solid var(--cr-border-strong)` top border, `--cr-shadow-md`, `padding-bottom: max(var(--cr-space-2), env(safe-area-inset-bottom, 0px))`):
    - **Left readout:**
      - Outcome label (`Impuesto a pagar` / `Saldo a favor` / `Sin impuesto a pagar`) + live Bolívares amount (`Roboto Mono`, `tabular-nums`, `--cr-danger` for payable, `--cr-accent-text` for credit, `--cr-text` for zero).
      - Compact regime subline showing the recommended/active regime (e.g., `Régimen: Desgravamen único` / `Recomendado: Detallado` / `Óptimo: Detallado`, plus USD reference when available) with `data-testid="mobile-summary-regime"`.
    - **Right quick action:**
      - Compact `<cr-button variant="primary" size="sm">` (or styled `<a href="#desglose-calculo">` with `min-height: 2.75rem`) labeled `"Ver desglose"` that jumps smoothly to `#desglose-calculo` and moves programmatic focus to `#desglose-calculo` (`focus({ preventScroll: true })` after scroll or native anchor focus) for keyboard and screen-reader users.
      - Button label strictly avoids the word `"calcular"`.

- **Bottom Clearance & Scroll Margins (`src/styles/layout.module.css`, `src/styles/global.css`):**
  - Under `@media (max-width: 1023px)`:
    - Add `padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px))` on `.footer` so bottom controls and the SENIAT disclaimer are never obscured behind the fixed bar.
    - Add `scroll-margin-bottom: 6rem; scroll-margin-top: 1.5rem;` on form sections, `cr-input`, `cr-button`, `input`, and `#desglose-calculo`.

#### 2.2 Numeric Virtual Keyboards & Touch Targets (`<= 640px`)
- **Input attributes audit across all numeric fields:**
  - Verify every numeric `<cr-input>` in `BcvReferenceBar`, `IncomeSection`, `IncomeEntryRow`, `DeductionExpenseField`, `CurrencyAmountField`, `RebatesAndCreditsSection`, and `FiscalParametersDrawer` sets:
    - `inputMode="decimal"` for Bolívares, USD, exchange rates, UT values, and percentages.
    - `inputMode="numeric"` for integer fields (`fiscalYear`, `dependentCount`).
    - `autoComplete="off"` and appropriate `enterKeyHint` (`"done"` on standalone/final inputs, `"next"` on multi-field rows).
  - Verify `<cr-input>` (`@carlosreyesdev/ui@^1.6.0`) forwards `inputmode` onto its inner Shadow DOM `<input part="input">`.
- **Touch target sizing (`<= 640px` and `@media (pointer: coarse)`):**
  - `src/components/TaxTermHelp.module.css`: increase `.trigger` visual size from `1.25rem` (`20px`) to `1.5rem` (`24px`, meeting WCAG 2.2 AA `24×24px` target minimum) and add `position: relative` + an expanded transparent touch hit area (`::after { content: ''; position: absolute; inset: -10px; }` -> `44×44px`) under `@media (pointer: coarse)` and `@media (max-width: 640px)`.
  - `src/styles/global.css`: under `@media (max-width: 640px)`, ensure `min-height: 2.75rem` (`44px`) on mobile interactive controls via exposed Shadow DOM parts (`cr-button::part(base)`, `cr-icon-button::part(base)`, `cr-input::part(control)`, `cr-segmented-control::part(option)`) and `min-width: 2.75rem` on `cr-icon-button::part(base)`.
  - `src/components/IncomeSection.module.css`, `IncomeEntryRow.module.css`, and `DeductionExpenseField.module.css`: ensure `.nativeDateInput` has `min-height: 2.75rem` on `@media (max-width: 640px)`.

### 3. Accessibility (WCAG 2.1 Level AA), Focus Management & Restrained Live Regions

#### 3.1 Restrained Screen-Reader Announcements (Zero Keystroke Spam)
- **Remove keystroke-chatty live regions:**
  - Remove `aria-live="polite"` from `.heroBlock` in `src/components/TaxResultSummaryCard.tsx`.
  - Remove `aria-live="polite"` from `.banner` in `src/components/DeductionComparisonPanel.tsx`.
  - Pass `live="off"` on static informational `<cr-alert>` blocks and live-updating numeric `<cr-alert>` callouts:
    - `AppFooter.tsx` (legal disclaimer)
    - `DeductionsSection.tsx` (documentary support note)
    - `FiscalParametersDrawer.tsx` (official reference info note)
    - `SimulationHistoryDrawer.tsx` (local privacy note)
    - `Tarifa1BracketsTable.tsx` (custom brackets note)
    - `TaxResultSummaryCard.tsx` (Art. 77 status card interpolating live UT)
    - `DeductionComparisonPanel.tsx` (suboptimal manual selection penalty interpolating live Bs/UT)
    - `DeductionExpenseField.tsx` (housing cap callout interpolating live UT excess)
    - `RebatesAndCreditsSection.tsx` (gross < net callout interpolating live Bs)
  - Keep active live announcements (`live="auto"` / `"polite"` / `"assertive"`) strictly on discrete event notices (`shareErrorNotice`, `persistence.storageNotice`, `persistence.feedbackNotice`, `FiscalParametersDrawer` validation error summary, `ShareSimulationDialog` copy feedback, `BcvReferenceBar` offline/stale alert).
- **Create `src/hooks/useCalculationAnnouncements.ts` & `src/components/LiveAnnouncer.tsx`:**
  - `LiveAnnouncer`: renders a single `.sr-only` `<div role="status" aria-live="polite" aria-atomic="true" data-testid="live-announcer">{message}</div>`.
  - `useCalculationAnnouncements({ comparison, isOnline })`:
    - Skips initial mount (never announces on initial page load).
    - Tracks previous semantic state keys via `useRef`:
      1. `recommendedRegime` (`single` | `itemized` when `!comparison.isTie`): announces `"Régimen recomendado actualizado: Desgravamen detallado."` or `"Régimen recomendado actualizado: Desgravamen único."`.
      2. `isFilingMandatory` (`boolean`): announces `"Estado de declaración actualizado: Obligado a declarar ISLR."` or `"Estado de declaración actualizado: Por debajo del umbral obligatorio de declaración."`.
      3. `outcome` (`tax-payable` | `tax-credit` | `zero`): debounced `700ms` so rapid numeric typing crossing thresholds never fires per-keystroke announcements; announces `"Resultado actualizado: Impuesto a pagar."`, `"Resultado actualizado: Saldo a favor."`, or `"Resultado actualizado: Sin impuesto a pagar."`.
      4. `isOnline` (`boolean`): announces `"Sin conexión a internet. La calculadora sigue funcionando con tasas guardadas o manuales."` on disconnect and `"Conexión restablecida."` on reconnect.
    - Never interpolates rapidly changing raw numbers on every keystroke.

#### 3.2 Keyboard Navigation, Landmarks, Focus Targets & Localized Control Labels
- Add `.sr-only` utility class in `src/styles/global.css`.
- Add `tabIndex={-1}` on `<main id="main-content" tabIndex={-1}>` (`App.tsx`) and `<section id="desglose-calculo" tabIndex={-1}>` (`TaxBreakdownSection.tsx`), with `:focus:not(:focus-visible) { outline: none; }` so skip-link (`Saltar al contenido principal`) and `"Ver desglose"` move programmatic focus reliably for keyboard/screen-reader users without flashing outlines on mouse click.
- Pass Venezuelan Spanish accessible labels to `@carlosreyesdev/ui@^1.6.0` overlays and dismissible alerts (`closeLabel="Cerrar diálogo"` on `<cr-dialog>`, `closeLabel="Cerrar panel"` on `<cr-drawer>`, `dismissLabel="Cerrar aviso"` on dismissible `<cr-alert>`).
- Verify all modals (`SaveSimulationDialog`, `ResetSimulationDialog`, `ShareSimulationDialog`, `ManualCopyDialog`), drawers (`FiscalParametersDrawer`, `SimulationHistoryDrawer`), and popovers (`TaxTermHelp`) support `Escape` close + focus restoration to the triggering control with zero focus traps.
- Preserve existing landmark and contract invariants: `ThemeToggle` remains the first `<cr-icon-button>` in DOM order, `<aside aria-label="Resumen del cálculo de ISLR">` stays intact for `e2e/islr-calculation.spec.ts`, and zero buttons match `/calcular/i`.

### 4. Metadata & Discoverability (`index.html`, `public/og-image.png`, `vite.config.ts`, `.github/workflows/deploy.yml`)
- **Create `public/og-image.png` (`1200×630` PNG):**
  - Brand-aligned dark-first preview card (`#0A0A0A` background, `#33DFBD` mint geometric accent bar, `#7F65EF` violet pill, crisp `"Calculadora ISLR Venezuela"` title, `"Persona Natural Residente · Tarifa N° 1 · Cálculo local 100% privado"` subtitle, and concise feature chips: `Bs / USD (BCV)`, `Único vs. Detallado`, `Art. 50 · Ley de ISLR`).
- **Update `index.html`:**
  - Keep `<html lang="es-VE">`, `<title>Calculadora ISLR Venezuela — Tarifa N° 1</title>`, `<meta name="description" ...>`, and `<link rel="icon" type="image/svg+xml" href="./favicon.svg" />`.
  - Add:
    - `theme-color` (`#0a0a0a` dark / `#ffffff` light)
    - Open Graph: `og:type="website"`, `og:locale="es_VE"`, `og:site_name`, `og:title`, `og:description`, `og:image="./og-image.png"`, `og:image:type="image/png"`, `og:image:width="1200"`, `og:image:height="630"`, `og:image:alt`
    - Twitter Card: `twitter:card="summary_large_image"`, `twitter:title`, `twitter:description`, `twitter:image="./og-image.png"`, `twitter:image:alt`
- **Optional absolute OG URL promotion at build time (`vite.config.ts` & `.github/workflows/deploy.yml`):**
  - Add a small Vite `transformIndexHtml` plugin in `vite.config.ts`: when `process.env.SITE_URL` is non-empty (trimmed, trailing slash stripped), replace `./og-image.png` in `og:image` / `twitter:image` with `${siteUrl}/og-image.png` and inject `<meta property="og:url" content="${siteUrl}/" />` + `<link rel="canonical" href="${siteUrl}/" />`. When `SITE_URL` is unset (local builds and Playwright `/` / `/islr/` static tests), keep relative `./og-image.png`.
  - In `.github/workflows/deploy.yml`, move `actions/configure-pages@v5` (`id: pages`) before `pnpm build` and pass `SITE_URL: ${{ steps.pages.outputs.base_url }}` to `pnpm build`.

### 5. Offline Resilience & Zero Console Errors
- **Create `src/services/network.ts` & `src/services/network.test.ts`:**
  - `getNavigatorOnlineStatus(): boolean` — returns `navigator.onLine` when available, defaulting to `true`.
  - `subscribeOnlineStatus(listener: (isOnline: boolean) => void): () => void` — subscribes to `window` `'online'` and `'offline'` events with clean unsubscribe.
- **Create `src/hooks/useOnlineStatus.ts` & `src/hooks/useOnlineStatus.test.ts`:**
  - Returns `{ isOnline: boolean }`, initialized synchronously from `getNavigatorOnlineStatus()` and updated via `subscribeOnlineStatus`.
- **Update `src/services/bcv-rates.ts` & `src/services/bcv-rates.test.ts`:**
  - Add optional `isOnline?: boolean` to `LoadBcvRateSeriesOptions` (default: `getNavigatorOnlineStatus()`).
  - Before invoking `fetchBcvRateSeries(...)`, if `!isOnline`:
    - Return immediately with `origin: 'cache-stale'` (when cached rates exist) or `origin: 'unavailable'` (when no cache exists) and offline-specific Venezuelan Spanish messaging—**never invoking `fetch()` while offline**, preventing browser `net::ERR_INTERNET_DISCONNECTED` console errors.
- **Update `src/hooks/useBcvRates.ts` & add `src/hooks/useBcvRates.test.ts`:**
  - Integrate `useOnlineStatus()` and expose `isOnline` on `UseBcvRatesResult`.
  - When `isOnline` transitions `false -> true` and `status` is `'offline'` or `'stale'`, automatically trigger `runLoad(true)` in the background so live rates recover without reloading.
  - When `isOnline` transitions `true -> false`:
    - Keep any already-loaded in-memory or cached `series` fully usable.
    - Surface a clear offline `noticeMessage` (and `'stale'` when `series` exists or `'offline'` when none exists) without wiping loaded rates or blocking any calculator workflow.
- **Update `src/components/AppHeader.tsx` & `src/components/BcvReferenceBar.tsx`:**
  - `AppHeader`: accept `isOnline: boolean`; when `!isOnline`, render a compact non-blocking `<cr-badge variant="warning" size="sm" dot data-testid="offline-status-badge">Sin conexión</cr-badge>`.
  - `BcvReferenceBar`: accept `isOnline: boolean`; show explicit offline badge copy (`"Sin conexión · caché local"` when cached series exists, `"Sin conexión BCV"` otherwise), disable the refresh `<cr-icon-button>` with descriptive `label="Sin conexión — actualización BCV no disponible"` when `!isOnline`, and render the non-blocking offline guidance alert explaining that cached/manual rates continue working.

### 6. Files to Create or Modify
- **Modify:**
  - `package.json` & `pnpm-lock.yaml` (bump `@carlosreyesdev/ui` to `^1.6.0`; add devDependency `@axe-core/playwright@^4.14.1`)
  - `index.html` (Open Graph, Twitter Card, `theme-color` metadata)
  - `vite.config.ts` (optional `SITE_URL` `transformIndexHtml` plugin for absolute OG URLs in GitHub Pages CI)
  - `.github/workflows/deploy.yml` (run `actions/configure-pages@v5` before `pnpm build` and pass `SITE_URL`)
  - `src/types/cr-elements.d.ts` (verify/sync `@carlosreyesdev/ui@^1.6.0` JSX props)
  - `src/styles/global.css` (`.sr-only`, mobile `<= 640px` `44px` touch-target part rules, `scroll-margin-bottom`, `:focus:not(:focus-visible)` on programmatic focus targets)
  - `src/styles/layout.module.css` (mobile `< 1024px` footer bottom clearance for sticky summary bar)
  - `src/services/bcv-rates.ts` & `src/services/bcv-rates.test.ts` (`navigator.onLine` short-circuit + offline messages)
  - `src/hooks/useBcvRates.ts` (integrate `useOnlineStatus`, auto-refresh on reconnect, expose `isOnline`)
  - `src/components/AppHeader.tsx` (non-blocking offline badge)
  - `src/components/BcvReferenceBar.tsx` (offline badge/message + disabled refresh with descriptive label when offline + `autoComplete="off"` / `enterKeyHint`)
  - `src/components/TaxResultSummaryCard.tsx` (remove keystroke `aria-live="polite"`, set `live="off"` on Art. 77 `<cr-alert>`)
  - `src/components/DeductionComparisonPanel.tsx` (remove keystroke `aria-live="polite"`, set `live="off"` on suboptimal `<cr-alert>`)
  - `src/components/DeductionExpenseField.tsx`, `DeductionExpenseField.module.css`, `DeductionsSection.tsx`, `RebatesAndCreditsSection.tsx`, `IncomeSection.tsx`, `IncomeSection.module.css`, `IncomeEntryRow.tsx`, `IncomeEntryRow.module.css`, `CurrencyAmountField.tsx`, `Tarifa1BracketsTable.tsx`, `TaxBreakdownSection.tsx`, `AppFooter.tsx` (`live="off"` on static/live-numeric `<cr-alert>`, `tabIndex={-1}` on `#desglose-calculo`, `44px` mobile `.nativeDateInput`, `autoComplete="off"` / `enterKeyHint` on numeric `<cr-input>`)
  - `src/components/TaxTermHelp.module.css` (`24×24px` visual trigger + `44×44px` coarse-pointer touch target)
  - `src/components/FiscalParametersDrawer.tsx`, `SimulationHistoryDrawer.tsx`, `SaveSimulationDialog.tsx`, `ResetSimulationDialog.tsx`, `ShareSimulationDialog.tsx`, `ManualCopyDialog.tsx` (localized Spanish `closeLabel` / `dismissLabel` + `live="off"` on static reference/privacy alerts)
  - `src/app/App.tsx` & `src/app/App.test.tsx` (`main[tabIndex={-1}]`, `summaryCardRef`, `useMobileStickyBarVisibility`, `<MobileStickySummaryBar />`, `useCalculationAnnouncements`, `<LiveAnnouncer />`, `isOnline` wiring, Spanish `dismissLabel` on dismissible alerts)
- **Create:**
  - `public/og-image.png` (`1200×630` brand social preview image)
  - `src/services/network.ts` & `src/services/network.test.ts`
  - `src/hooks/useOnlineStatus.ts` & `src/hooks/useOnlineStatus.test.ts`
  - `src/hooks/useBcvRates.test.ts`
  - `src/hooks/useMobileStickyBarVisibility.ts` & `src/hooks/useMobileStickyBarVisibility.test.ts`
  - `src/hooks/useCalculationAnnouncements.ts` & `src/hooks/useCalculationAnnouncements.test.ts`
  - `src/components/MobileStickySummaryBar.tsx`, `src/components/MobileStickySummaryBar.module.css`, & `src/components/MobileStickySummaryBar.test.tsx`
  - `src/components/LiveAnnouncer.tsx`
  - `e2e/mobile-a11y-offline.spec.ts`

## Implementation Subtasks
- [x] **T1:** Upgrade `@carlosreyesdev/ui` to `^1.6.0`, install `@axe-core/playwright@^4.14.1` as a devDependency, verify `node_modules/@carlosreyesdev/ui/custom-elements.json`, and synchronize `src/types/cr-elements.d.ts` for any new attributes (`live`, `closeLabel`, `dismissLabel`, `clearLabel`, `enterKeyHint`, `autoComplete`).
- [x] **T2:** Implement `src/services/network.ts` (`getNavigatorOnlineStatus`, `subscribeOnlineStatus`) and `src/hooks/useOnlineStatus.ts` with unit tests (`src/services/network.test.ts`, `src/hooks/useOnlineStatus.test.ts`).
- [x] **T3:** Add `navigator.onLine` short-circuiting and offline messaging to `src/services/bcv-rates.ts`, integrate `useOnlineStatus` + automatic reconnect refresh in `src/hooks/useBcvRates.ts`, and add/update unit tests (`src/services/bcv-rates.test.ts`, `src/hooks/useBcvRates.test.ts`).
- [x] **T4:** Wire non-blocking offline status indicators in `src/components/AppHeader.tsx` and `src/components/BcvReferenceBar.tsx` (disabling refresh cleanly while offline with descriptive `label` and preserving cached/manual rate workflows).
- [x] **T5:** Build `src/hooks/useMobileStickyBarVisibility.ts` (`IntersectionObserver` + `visualViewport` virtual-keyboard detection) and `src/components/MobileStickySummaryBar.tsx` + `MobileStickySummaryBar.module.css` with unit tests (`useMobileStickyBarVisibility.test.ts`, `MobileStickySummaryBar.test.tsx`), and add `< 1024px` footer bottom clearance and `scroll-margin-bottom` in `src/styles/layout.module.css` and `src/styles/global.css`.
- [x] **T6:** Harden mobile touch targets (`<= 640px` / `@media (pointer: coarse)`) in `src/styles/global.css`, `src/components/TaxTermHelp.module.css`, `src/components/IncomeSection.module.css`, `src/components/IncomeEntryRow.module.css`, and `src/components/DeductionExpenseField.module.css`, and audit all numeric `<cr-input>` usages to include `inputMode` (`decimal`/`numeric`), `autoComplete="off"`, and `enterKeyHint`.
- [x] **T7:** Implement restrained screen-reader announcements via `src/hooks/useCalculationAnnouncements.ts` (with unit tests in `useCalculationAnnouncements.test.ts`) and `src/components/LiveAnnouncer.tsx`; remove per-keystroke `aria-live="polite"` from `TaxResultSummaryCard.tsx` and `DeductionComparisonPanel.tsx`; set `live="off"` on static and live-numeric `<cr-alert>` blocks; localize Spanish `closeLabel`/`dismissLabel` across drawers, dialogs, and dismissible alerts; and add `tabIndex={-1}` programmatic focus targets on `#main-content` and `#desglose-calculo`.
- [x] **T8:** Wire `<MobileStickySummaryBar />`, `summaryCardRef`, `<LiveAnnouncer />`, and `isOnline` in `src/app/App.tsx`, updating `src/app/App.test.tsx` to cover offline indicators, mobile sticky summary integration, and restrained live announcements.
- [x] **T9:** Create static `1200×630` brand preview image `public/og-image.png`, add Open Graph / Twitter Card / `theme-color` metadata to `index.html`, add optional `SITE_URL` `transformIndexHtml` absolute-URL promotion in `vite.config.ts`, and update `.github/workflows/deploy.yml` so `configure-pages` runs before `pnpm build` and injects `SITE_URL`.
- [x] **T10:** Add comprehensive Playwright browser E2E suite `e2e/mobile-a11y-offline.spec.ts` covering AC1–AC5: mobile sticky summary live updates & quick jump at `360×800` / `375×667`, Shadow DOM `<input inputmode>` verification, full keyboard-only traversal (`Tab`/`Shift+Tab`/`Enter`/`Space`/`Escape` with focus restoration and zero traps), `@axe-core/playwright` WCAG 2.1 AA audits in BOTH light and dark themes across interactive states, offline mode (network offline + blocked BCV routes) end-to-end calculation/history/copy/print with zero console errors, and document metadata / Open Graph / `og-image.png` HTTP 200 verification on both `/` and `/islr/`.

## Verification Plan

### Unit & Component Tests (`pnpm test`)
1. **`src/services/network.test.ts` & `src/hooks/useOnlineStatus.test.ts`:**
   - Reads initial `navigator.onLine` safely and updates reactively on `window` `'offline'` and `'online'` events; cleans up listeners on unmount.
2. **`src/services/bcv-rates.test.ts` & `src/hooks/useBcvRates.test.ts`:**
   - When `isOnline: false`, `loadBcvRateSeries` NEVER invokes `fetchFn`, immediately returning `cache-stale` (if cached) or `unavailable` (if empty) with clear Spanish offline copy.
   - `useBcvRates` keeps loaded rates usable when going offline and automatically triggers a background refresh when returning online from `stale`/`offline`.
3. **`src/hooks/useMobileStickyBarVisibility.test.ts` & `src/components/MobileStickySummaryBar.test.tsx`:**
   - Hides bar when `IntersectionObserver` reports `<TaxResultSummaryCard />` intersecting (`>= 0.25`).
   - Hides bar when `visualViewport.height` shrinks by `> 150px` while an editable input is focused, and restores visibility when keyboard closes or focus blurs.
   - Renders live tax payable, tax credit, and zero-tax states, active/recommended regime indicator, and invokes `onNavigateToBreakdown` on `"Ver desglose"`.
4. **`src/hooks/useCalculationAnnouncements.test.ts`:**
   - Produces no announcement on initial mount.
   - Does NOT fire announcements when only numeric Bolívares/UT amounts change within the same outcome/regime.
   - Fires concise Spanish announcements on discrete transitions: recommended regime change, Art. 77 mandatory filing threshold change, debounced outcome category change, and online/offline connectivity transitions.
5. **`src/app/App.test.tsx`:**
   - Verifies skip link -> `#main-content[tabindex="-1"]`, `<LiveAnnouncer />` presence, offline badge visibility when browser transitions offline, and zero regressions on all existing US-001..US-008 integration tests.

### Browser E2E Tests (`pnpm test:e2e`)
- **`e2e/mobile-a11y-offline.spec.ts`:**
  1. **AC1 (Mobile ergonomics `<= 640px`):** At `375×667` and `360×800`, scroll through income and deduction inputs, edit amounts, verify `[data-testid="mobile-sticky-summary-bar"]` is visible, immediately reflects updated tax payable / credit and recommended regime, does not cause horizontal overflow, does not obscure bottom footer/buttons when scrolled to bottom, and clicking `"Ver desglose"` navigates cleanly to `#desglose-calculo`. Also assert every numeric `<cr-input>` renders inner Shadow DOM `input[inputmode="decimal"]` or `input[inputmode="numeric"]`, and verify comfortable mobile touch target heights (`>= 44px` on mobile controls and `TaxTermHelp` touch hit area).
  2. **AC2 (100% keyboard-only navigation & zero focus traps):** Traverse the app using only `Tab`, `Shift+Tab`, `Enter`, `Space`, Arrow keys, and `Escape` across skip link, theme toggle, toolbar actions, income inputs, deduction regime segmented control, Art. 77 switch, `TaxTermHelp` popover (`Escape` returns focus to trigger), `FiscalParametersDrawer` (`Escape` closes and returns focus to trigger), `SimulationHistoryDrawer`, and `ShareSimulationDialog`. Verify visible focus indicators and zero focus traps.
  3. **AC3 (Automated WCAG 2.1 Level AA audit in light & dark themes):** Run `new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()` with `expect(results.violations).toEqual([])` in **dark theme** and **light theme** across:
     - Default empty state (desktop & mobile `360×800`)
     - Populated calculation state (itemized deductions, tax payable, savings callout, Art. 77 warning, breakdown tables)
     - Validation error state (invalid numeric input & fiscal parameter error)
     - Open overlays (`FiscalParametersDrawer`, `SimulationHistoryDrawer`, `ShareSimulationDialog`, `TaxTermHelp` popover)
  4. **AC4 (Offline resilience & zero console errors):** After initial page load on production `dist/`, switch browser context to offline (`context.setOffline(true)`) and block external BCV hosts; verify non-blocking offline indicators appear, enter `Bs` and `USD` values with cached or manual rates, verify reactive calculation, Single vs. Itemized comparison, saving/loading local history, clipboard summary copy, and print media emulation all work with **zero `console.error`**, **zero `pageerror`**, and **zero blocking overlays**.
  5. **AC5 (Metadata & Open Graph on GitHub Pages root `/` and subpath `/islr/`):** Verify `html[lang="es-VE"]`, non-empty `<title>`, `<meta name="description">`, `<link rel="icon" href="./favicon.svg">` (HTTP 200), `<meta property="og:type" content="website">`, `<meta property="og:locale" content="es_VE">`, `og:title`, `og:description`, `og:image`, `og:image:alt`, `twitter:card`, and confirm `og-image.png` resolves with HTTP 200 and valid PNG dimensions (`1200×630`) with zero console errors.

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
- **Design system & tooling (`T1`):** Upgraded `@carlosreyesdev/ui` to `1.6.0` (verified via `node_modules/@carlosreyesdev/ui/custom-elements.json` and `dist/components/*/*.d.ts`), installed `@axe-core/playwright@4.14.1`, and typed `inputMode`, `enterKeyHint`, `autocomplete`, and `autoComplete` on `<cr-input>` in `src/types/cr-elements.d.ts`.
- **Offline resilience (`T2`–`T4`):** Added `src/services/network.ts` + `src/hooks/useOnlineStatus.ts`, short-circuited `loadBcvRateSeries` in `src/services/bcv-rates.ts` when offline to prevent failed network `fetch()` calls, integrated reconnect auto-refresh in `src/hooks/useBcvRates.ts`, and wired non-blocking offline badges/disabled refresh controls in `AppHeader.tsx` and `BcvReferenceBar.tsx`.
- **Mobile ergonomics & touch targets (`T5`–`T6`):** Built `src/hooks/useMobileStickyBarVisibility.ts` (`IntersectionObserver` + `visualViewport` virtual-keyboard suppression) and `src/components/MobileStickySummaryBar.tsx`, added `< 1024px` footer bottom clearance and `scroll-margin-bottom` in `layout.module.css` / `global.css`, hardened `44px` mobile touch targets across controls, native date inputs, and `TaxTermHelp.module.css`, and audited all numeric `<cr-input>` fields for `inputMode`, `enterKeyHint`, and `autocomplete="off"`.
- **Accessibility & restrained live regions (`T7`–`T8`):** Added `src/hooks/useCalculationAnnouncements.ts` and `src/components/LiveAnnouncer.tsx`, removed per-keystroke `aria-live="polite"` wrappers from `TaxResultSummaryCard.tsx` and `DeductionComparisonPanel.tsx`, set `live="off"` on static/numeric `<cr-alert>` blocks, localized Spanish `closeLabel`/`dismissLabel`/`clearLabel` on drawers, dialogs, alerts, and clearable inputs, and added `tabIndex={-1}` programmatic focus targets on `#main-content` and `#desglose-calculo`.
- **Contrast fix discovered by axe-core:** Switched `.savingsCallout` and `.suboptimalCallout` backgrounds in `src/components/TaxResultSummaryCard.module.css` from tinted `--cr-accent-surface`/`--cr-warning-surface` (which produced 4.28:1 contrast over `--cr-surface-elevated` in light mode) to `var(--cr-bg)` matching `.heroBlock`, achieving full WCAG 2.1 AA contrast (`>= 5.5:1`) in both light and dark themes.
- **Metadata & CI (`T9`):** Generated `public/og-image.png` (`1200×630` dark-first brand preview card), added Open Graph, Twitter Card, and `theme-color` tags to `index.html`, added `SITE_URL`-driven absolute URL promotion in `vite.config.ts`, and moved `actions/configure-pages@v5` ahead of `pnpm build` in `.github/workflows/deploy.yml`.
- **E2E tests (`T10`):** Added `e2e/mobile-a11y-offline.spec.ts` covering AC1–AC5 (including 14 full `@axe-core/playwright` WCAG 2.1 AA audits across dark and light themes) and updated existing drawer close locators in `e2e/*.spec.ts` to `{ name: 'Cerrar', exact: true }` to disambiguate from the newly localized Spanish drawer header close button (`aria-label="Cerrar panel"`).
- **Checks run:**
  - `pnpm typecheck` — passed
  - `pnpm lint` — passed (`biome check .`, 142 files)
  - `pnpm test` — passed (38 files, 195 tests)
  - `pnpm build` — passed (verified both default relative `./og-image.png` and `SITE_URL` absolute URL promotion)
  - `pnpm test:e2e` — passed (42/42 Playwright browser tests across Chromium)

## Verification Log
- **Date:** 2026-12-03
- **Verdict:** PASS (`done`)
- **Automated checks executed:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — passed (0 errors)
  - `pnpm lint` (`biome check .`) — passed (142 files checked, 0 errors, 0 warnings)
  - `pnpm test` (`vitest run`) — passed (38 test files, 195 tests)
  - `pnpm build` (`tsc -b && vite build`) — passed (`dist/` built cleanly; also verified `SITE_URL="https://example.github.io/islr/" pnpm vite build` promotes `og:image`, `twitter:image`, `og:url`, and `<link rel="canonical">` to absolute URLs)
  - `pnpm test:e2e` (`playwright test`) — passed (42/42 Chromium E2E tests including `e2e/mobile-a11y-offline.spec.ts` with 14 `@axe-core/playwright` WCAG 2.1 AA audits across dark & light themes and all US-001..US-008 suites)
- **Summary of evidence:**
  - Verified all 5 acceptance criteria, edge-case constraints (virtual-keyboard collision suppression, bottom clearance, restrained non-keystroke `aria-live` announcements), and ADR-011 architectural alignment across `@carlosreyesdev/ui@^1.6.0`, `MobileStickySummaryBar` + `useMobileStickyBarVisibility`, `LiveAnnouncer` + `useCalculationAnnouncements`, `services/network.ts` + `useOnlineStatus` + offline `bcv-rates.ts` short-circuiting, `index.html` + `public/og-image.png` (`1200×630` visually inspected) + `vite.config.ts` `siteMetadataPlugin` + `.github/workflows/deploy.yml`.
  - Audited all `<cr-input>`, `<cr-alert>`, `<cr-dialog>`, `<cr-drawer>`, `aria-live`, and `console.*` occurrences across `src/` (zero debug logs, all numeric inputs carry `inputMode` + `enterKeyHint` + `autocomplete="off"`, all drawers/dialogs carry Venezuelan Spanish `closeLabel`).
  - Zero `Blocker` or `Major` findings; 3 non-blocking `Minor` observations noted in the QA review report.
