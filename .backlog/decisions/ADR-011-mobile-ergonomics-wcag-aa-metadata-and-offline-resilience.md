# ADR-011: Mobile Sticky Summary, Upstream Design-System WCAG AA Fixes, Restrained Live Regions, Open Graph Metadata, and Runtime Offline Resilience

- **Date:** 2026-12-03
- **Status:** Accepted
- **Related Stories:** US-009, US-010

## Context
With the full functional ISLR calculator complete (`US-001` through `US-008`), `US-009` hardens the application for real-world production usage across mobile phones, keyboard and screen-reader users, social link previews, and unreliable Venezuelan internet connections:
1. **Mobile ergonomics (`<= 640px` and `< 1024px`):** On single-column viewports (`< 1024px`), `<TaxResultSummaryCard />` stacks below the income, deduction, and rebate forms, forcing users to scroll down to see how edits affect their tax payable or recommended deduction regime. Numeric inputs also must invoke mobile decimal/numeric virtual keyboards and maintain comfortable touch targets without a sticky summary colliding with bottom buttons or the soft keyboard.
2. **WCAG 2.1 Level AA compliance & restrained live regions:** Auditing `@carlosreyesdev/ui@1.5.1` and our consumer components revealed:
   - Upstream design-system gaps in `@carlosreyesdev/ui@1.5.1`: `<cr-switch>` missing an accessible name on `button[role="switch"]`; `<cr-popover>` / `<cr-dropdown>` placing `aria-expanded` / `aria-haspopup` on a roleless `<div>`; `<cr-drawer>` nesting a redundant `role="dialog"` inside `<dialog>`; missing `delegatesFocus: true` breaking modal focus restoration on `<cr-button>` triggers; `<cr-input>` not forwarding `inputmode` / `enterkeyhint` / `autocomplete` to its Shadow DOM `<input>`; `<cr-alert>` lacking an opt-out for static/live-number callouts; hardcoded English internal `aria-label`s; and token contrast below `4.5:1` for dark `--cr-on-danger` (`3.48:1`) and `--cr-surface-elevated` (`3.94:1`–`4.35:1`).
   - Consumer-side live-region chatter: `TaxResultSummaryCard` and `DeductionComparisonPanel` wrap rapidly changing live numbers in `aria-live="polite"` and live `<cr-alert>` banners, firing announcements on every numeric keystroke.
3. **Metadata & discoverability:** `index.html` currently lacks Open Graph (`og:*`), Twitter Card, and `theme-color` metadata as well as a raster `og:image` preview asset, and GitHub Pages builds benefit from absolute `og:image` / `og:url` URLs while local builds must remain subpath-safe.
4. **Offline resilience:** Once loaded, the calculator uses self-hosted fonts and `localStorage`, but `src/services/bcv-rates.ts` does not short-circuit when `navigator.onLine === false` (causing browser network console errors) and the app lacks reactive `online`/`offline` indicators and automatic reconnect recovery.

Four architectural decisions need to be locked in cleanly:
1. **Mobile sticky summary bar placement and virtual-keyboard / obstruction prevention.**
2. **Upstream `@carlosreyesdev/ui` accessibility fixes vs. app-layer Shadow DOM patches, plus automated WCAG verification tooling.**
3. **Restrained screen-reader announcement architecture (`<LiveAnnouncer />`).**
4. **Runtime offline resilience (no Service Worker) and Open Graph metadata/asset pipeline.**

## Options Considered

### 1. Mobile Sticky Summary Bar Placement & Collision Avoidance
1. **Bottom fixed `<MobileStickySummaryBar />` below `1024px` + `IntersectionObserver` suppression + `visualViewport` virtual-keyboard detection + safe bottom clearance (Selected):**
   - *Pros:*
     - Preserves top-of-screen form space on compact `360×640` phones while keeping the live tax result, recommended/active regime, and quick `"Ver desglose"` jump accessible at thumb reach.
     - `IntersectionObserver` automatically hides the bar when the full `<TaxResultSummaryCard />` is already visible (`>= 25%` intersecting), avoiding redundant summaries.
     - `window.visualViewport` height-delta detection (`window.innerHeight - visualViewport.height > 150` while an editable input is focused) hides the bar strictly when a real mobile virtual keyboard opens—preventing keyboard collisions without suppressing live updates when editing on non-keyboard-overlay viewports (desktop narrow windows, external keyboards, Playwright `360×800`/`375×667`).
     - Reserving `padding-bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px))` on `.footer` and `scroll-margin-bottom: 6rem` on interactive controls guarantees bottom action buttons and the legal disclaimer are never obscured.
   - *Cons:* Adds one focused hook (`useMobileStickyBarVisibility`) and one presentational component (`MobileStickySummaryBar`).
2. **Top sticky bar pinned below `<AppHeader />`:**
   - *Pros:* Never interacts with the bottom virtual keyboard.
   - *Cons:* Consumes valuable upper viewport height on small mobile screens alongside the browser address bar and `<AppHeader />`.

### 2. Design-System Accessibility Fixes & Automated WCAG Auditing
1. **Fix design-system gaps upstream in `@carlosreyesdev/ui@^1.6.0` + adopt localized labels and `live="off"` + add `@axe-core/playwright@^4.14.1` for automated WCAG 2.1 AA E2E verification (Selected):**
   - *Pros:*
     - Solves root causes cleanly inside `@carlosreyesdev/ui` (`cr-switch` label association, `cr-popover` trigger ARIA, `cr-drawer` dialog semantics, `delegatesFocus: true`, `cr-input` `inputmode`/`enterkeyhint`/`autocomplete`, `cr-alert` `live="off"`, localized `closeLabel`/`dismissLabel`, and WCAG AA contrast tokens) with zero fragile Shadow DOM monkey-patches in `islr`.
     - Preserves 100% canonical `<cr-*>` usage for `US-010`.
     - `@axe-core/playwright` (devDependency only, zero production bundle impact) runs automated `wcag2a` / `wcag2aa` / `wcag21a` / `wcag21aa` scans across open Shadow DOM in both light and dark themes and interactive states.
   - *Cons:* Depends on releasing and installing `@carlosreyesdev/ui@^1.6.0` before `US-009` implementation completes.
2. **Patch `@carlosreyesdev/ui@1.5.1` Shadow DOM from `islr` via `MutationObserver` and CSS token overrides:**
   - *Pros:* Unblocked without updating `@carlosreyesdev/ui`.
   - *Cons:* Brittle consumer-side workaround that masks library bugs and duplicates maintenance burden.
3. **Replace affected `<cr-*>` components with custom native HTML controls:**
   - *Pros:* Full local control.
   - *Cons:* Violates ADR-001 and creates rework for `US-010`.

### 3. Screen-Reader Live-Region Architecture
1. **Centralized visually-hidden `<LiveAnnouncer />` + `useCalculationAnnouncements` hook + `live="off"` on numeric/static `<cr-alert>` blocks (Selected):**
   - *Pros:*
     - Eliminates per-keystroke screen-reader chatter by removing `aria-live="polite"` from live figure wrappers and marking static or continuously updating `<cr-alert>` blocks with `live="off"`.
     - Announces only discrete, meaningful semantic transitions (recommended regime change, Art. 77 mandatory filing threshold crossing, debounced outcome category change, connectivity offline/online transitions) while existing `<cr-alert>` error/feedback banners announce discrete errors and save/copy confirmations.
   - *Cons:* Requires passing `live="off"` on static/live-numeric `<cr-alert>` callouts and tracking previous transition keys in `useCalculationAnnouncements`.
2. **Debounce the entire `<TaxResultSummaryCard />` render tree:**
   - *Pros:* Fewer DOM mutations.
   - *Cons:* Breaks the core reactive instant-update experience (`US-004`).

### 4. Offline Resilience Strategy & Open Graph Metadata Pipeline
1. **Runtime offline resilience without a Service Worker (`useOnlineStatus` + `navigator.onLine` short-circuit in `services/bcv-rates.ts` + auto-refresh on reconnect) + static `public/og-image.png` (`1200×630`) with optional build-time `SITE_URL` resolution (Selected):**
   - *Pros:*
     - Satisfies AC4 verbatim (*"after initial page load"*) with zero Service Worker cache-staleness or GitHub Pages subpath invalidation risks.
     - Short-circuiting `loadBcvRateSeries` when `navigator.onLine === false` prevents failed network `fetch()` calls and guarantees zero `net::ERR_INTERNET_DISCONNECTED` console errors while keeping cached/manual BCV rates, calculations, history, clipboard copy, and printing fully operational.
     - Automatically refreshes stale/unavailable BCV rates when the browser fires `'online'`.
     - Static `public/og-image.png` works cleanly with relative `./og-image.png` on local root/subpath builds while a tiny Vite `transformIndexHtml` plugin promotes `og:image`, `og:url`, and `canonical` to absolute `https://...` URLs when `SITE_URL` is injected from `actions/configure-pages@v5` in `.github/workflows/deploy.yml`.
   - *Cons:* Does not support cold-reloading the HTML document while offline (explicitly out of scope for `US-009`).
2. **Add `vite-plugin-pwa` / Workbox Service Worker:**
   - *Pros:* Enables offline cold reload.
   - *Cons:* Introduces SW lifecycle, update prompts, subpath scope pitfalls on GitHub Pages, and extra build dependencies beyond `US-009` requirements.

## Decision
1. Upgrade `@carlosreyesdev/ui` to **`^1.6.0`** (with upstream fixes for `cr-switch`, `cr-popover`, `cr-drawer`, `delegatesFocus`, `cr-input` `inputmode`/`enterkeyhint`/`autocomplete`, `cr-alert` `live`, localized close/dismiss labels, and WCAG AA dark/light contrast tokens) and add devDependency **`@axe-core/playwright@^4.14.1`**.
2. Build **`<MobileStickySummaryBar />`** and **`useMobileStickyBarVisibility`** for `< 1024px` viewports (optimized for `<= 640px`) with `IntersectionObserver` full-summary suppression, `visualViewport` virtual-keyboard suppression, bottom safe-area clearance, `44px` mobile touch targets (including `<TaxTermHelp />` hit area expansion), and verified `inputMode` / `enterKeyHint` / `autoComplete="off"` on all numeric inputs.
3. Replace keystroke-chatty live regions with **`<LiveAnnouncer />`** + **`useCalculationAnnouncements`**, set `live="off"` on static and live-numeric `<cr-alert>` blocks, localize modal/drawer/alert close labels to Venezuelan Spanish (`es-VE`), and add programmatic focus targets (`tabIndex={-1}`) on `#main-content` and `#desglose-calculo`.
4. Add **`public/og-image.png`** (`1200×630`), full Open Graph / Twitter Card / `theme-color` metadata in `index.html`, and an optional `SITE_URL`-driven Vite `transformIndexHtml` plugin wired into `.github/workflows/deploy.yml`.
5. Add **`src/services/network.ts`**, **`src/hooks/useOnlineStatus.ts`**, `navigator.onLine` short-circuiting in **`src/services/bcv-rates.ts`**, automatic reconnect refresh in **`src/hooks/useBcvRates.ts`**, and non-blocking offline status indicators in **`<AppHeader />`** and **`<BcvReferenceBar />`**.

## Consequences
- Zero consumer-side Shadow DOM monkey-patches are required; `@carlosreyesdev/ui@^1.6.0` remains the clean single source of truth for UI components and `--cr-*` tokens.
- Mobile users (`<= 640px`) see live tax payable / credit and the active/recommended regime while scrolling through inputs, get native numeric/decimal virtual keyboards, and never experience bottom-button or soft-keyboard overlap.
- Automated Playwright + `@axe-core/playwright` checks enforce zero WCAG 2.1 AA violations across dark and light themes and interactive overlays as a regression gate for `US-010` and future changes.
- Offline operation after initial load produces zero console errors and zero blocking overlays, and recovers live BCV rates automatically upon reconnection.
- GitHub Pages deployments emit complete, valid Open Graph metadata with absolute preview URLs while local static builds remain subpath-agnostic (`./`).
