---
id: US-001
title: Base app shell with @carlosreyesdev/ui, light/dark theme, and GitHub Pages deployment
epic: App Foundation & Deployment
status: done
priority: high
depends_on: []
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-001: Base app shell with @carlosreyesdev/ui, light/dark theme, and GitHub Pages deployment

## User Story
As a Venezuelan taxpayer accessing the calculator from a desktop or mobile browser, I want to open a fast, responsive web app styled with `@carlosreyesdev/ui`, with light/dark theme support and hosted on GitHub Pages, so that I can use the tool reliably and comfortably from any device without installing anything.

## Scope
- **In scope:**
  - Purely static frontend application shell (no custom backend).
  - Integration of `@carlosreyesdev/ui` base styles, design tokens, and components.
  - Responsive main layout with a header (calculator title, active fiscal year indicator, and theme toggle), main workspace area, and footer containing an informational/legal disclaimer (reference calculation only; does not replace professional tax advice or the official SENIAT filing portal).
  - Light/dark theme toggle that respects the user's OS preference on first visit and persists the user's choice locally.
  - Static production build and automated deployment configuration compatible with GitHub Pages (including hosting under a repository subpath).
- **Out of scope:**
  - User authentication, cloud accounts, or any custom backend.
  - Detailed tax calculation logic (covered in US-002 through US-006).
  - Multi-language UI beyond Venezuelan Spanish (`es-VE`).

## Acceptance Criteria
- [x] Given a user opening the deployed app on GitHub Pages (both at root and under a `/<repo>/` subpath), when the page finishes loading, then all styles, fonts, scripts, and static assets load with zero 404 errors in the browser console.
- [x] Given the main interface, when viewed across mobile (≥ 360px), tablet, and desktop viewports, then UI components and visual tokens come from `@carlosreyesdev/ui` and the layout adapts without horizontal overflow.
- [x] Given a first-time visitor, when the app loads, then the initial theme matches the system preference (`prefers-color-scheme`).
- [x] Given a user switching between light and dark themes, when they reload the page, then their chosen theme persists without visual inconsistencies across `@carlosreyesdev/ui` components.
- [x] Given any primary view of the application, when the user inspects the footer or informational banner, then they see a clear disclaimer in Spanish stating that the calculator is for reference purposes for Venezuelan Individual Annual Definitive ISLR returns (Tarifa N° 1) and does not replace official SENIAT filing.

## Edge Cases & Constraints
- The application must be 100% client-side and output static assets deployable to GitHub Pages.
- If `localStorage` is unavailable (e.g., strict private browsing mode), theme toggling must continue working for the current session without uncaught errors.
- Avoid a visible flash of the wrong theme (FOUC) when reloading in dark mode.

---
<!-- Populated by the `refine` skill -->
## Technical Design

### Related Architecture Decisions
- [ADR-001: Frontend Stack, Design System Integration, and Typography](../decisions/ADR-001-frontend-stack-and-design-system.md)
- [ADR-002: Testing Strategy and Code Quality Tooling](../decisions/ADR-002-testing-and-code-quality-tooling.md)
- [ADR-003: Static GitHub Pages Deployment and GitHub Packages Registry Auth](../decisions/ADR-003-static-github-pages-deployment-and-package-auth.md)
- [Architecture Overview](../ARCHITECTURE.md)

### Package & Tooling Configuration
1. **`package.json`**
   - Runtime dependencies: `react` (`^19`), `react-dom` (`^19`), `@carlosreyesdev/ui` (`^1.5.1`).
   - Dev dependencies: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `@fontsource/roboto`, `@fontsource/roboto-mono`, `@biomejs/biome`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@playwright/test`.
   - Scripts:
     - `dev`: `vite`
     - `build`: `tsc -b && vite build`
     - `preview`: `vite preview`
     - `typecheck`: `tsc -b --noEmit` (or `tsc --noEmit`)
     - `lint`: `biome check .`
     - `format`: `biome format --write .`
     - `test`: `vitest run`
     - `test:watch`: `vitest`
     - `test:e2e`: `playwright test`
2. **`vite.config.ts`**
   - Uses `@vitejs/plugin-react` and Vitest config (`test.environment = 'jsdom'`, `test.setupFiles = ['./src/test/setup.ts']`, `test.exclude = ['e2e/**', 'node_modules/**']`).
   - Sets `base: process.env.BASE_PATH ?? './'` so a single static build works at both `/` and `/<repo>/` without 404 errors.
3. **`tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`**
   - Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `jsx: "react-jsx"`, `moduleResolution: "bundler"`).
4. **`biome.json`**
   - Enables Biome linter + formatter on `src/` and `e2e/`, ignoring `dist/`, `coverage/`, `playwright-report/`, `test-results/`.
5. **`.gitignore` & `.npmrc.example`**
   - Ignore `node_modules/`, `dist/`, `.npmrc`, `coverage/`, `playwright-report/`, `test-results/`.
   - Commit `.npmrc.example` showing `@carlosreyesdev:registry=https://npm.pkg.github.com` and `//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}` (never commit real tokens).

### Files to Create / Modify
- **Document & Static Assets:**
  - `index.html`: `<html lang="es-VE">`, viewport meta, title (`Calculadora ISLR Venezuela — Tarifa N° 1`), relative favicon link (`./favicon.svg`), and synchronous anti-FOUC inline `<script>` in `<head>`.
  - `public/favicon.svg`: Minimal high-contrast geometric SVG favicon matching the brand dark/mint aesthetic.
- **TypeScript JSX Definitions:**
  - `src/types/cr-elements.d.ts`: Maps `<cr-*>` custom elements from `HTMLElementTagNameMap` + custom `oncr-*` React 19 event handler props into `react`'s `JSX.IntrinsicElements` so `<cr-heading>`, `<cr-text>`, `<cr-badge>`, `<cr-icon-button>`, `<cr-card>`, `<cr-alert>`, `<cr-divider>`, etc. typecheck cleanly.
- **Styles & Fonts:**
  - `src/main.tsx`: Imports `@fontsource/roboto/{300,400,500,700}.css`, `@fontsource/roboto-mono/{400,500,700}.css`, `@carlosreyesdev/ui/tokens.css`, `@carlosreyesdev/ui/base.css`, `./styles/global.css`, and mounts `<App />`.
  - `src/styles/global.css`: Minimal host resets/layout helpers built exclusively on `--cr-*` tokens (e.g., `min-height: 100dvh`, `overflow-x: clip`, skip-to-content link, responsive container constraints). Zero hardcoded hex colors.
  - `src/styles/layout.module.css`: Responsive shell grid/flex rules for header, main workspace container (`max-width: 1120px`, fluid mobile-first padding `var(--cr-space-4)` to `var(--cr-space-6)`), and footer; guarantees zero horizontal overflow at `>= 360px`.
- **Theme Service & Hook:**
  - `src/services/theme.ts`:
    ```ts
    export type Theme = 'dark' | 'light';
    export const THEME_STORAGE_KEY = 'islr:theme';

    export function readStoredTheme(storage?: Pick<Storage, 'getItem'> | null): Theme | null;
    export function writeStoredTheme(theme: Theme, storage?: Pick<Storage, 'setItem'> | null): boolean;
    export function getSystemTheme(matchMediaFn?: typeof window.matchMedia): Theme;
    export function resolveInitialTheme(): Theme;
    export function applyThemeToDocument(theme: Theme, root?: HTMLElement): void;
    export function subscribeToSystemTheme(
      onChange: (theme: Theme) => void,
      matchMediaFn?: typeof window.matchMedia,
    ): () => void;
    ```
    - All `localStorage` reads/writes are wrapped in `try { ... } catch { return null / false; }` so strict private browsing never throws uncaught exceptions.
    - `applyThemeToDocument` sets `root.dataset.theme = theme` (matching `@carlosreyesdev/ui/tokens.css` selectors `[data-theme=dark]` and `[data-theme=light]`).
  - `src/hooks/useTheme.ts`:
    - Exposes `{ theme, toggleTheme, setTheme }`.
    - Initializes from `resolveInitialTheme()` and synchronizes `document.documentElement.dataset.theme`.
    - Tracks whether an explicit user preference exists in storage; while none exists, subscribes to `prefers-color-scheme` media changes so OS theme switches apply live.
    - Calling `toggleTheme()` updates React state, writes to `document.documentElement.dataset.theme`, and attempts `writeStoredTheme(next)` (continuing in-memory seamlessly if storage is blocked).
- **UI Components (per-component `@carlosreyesdev/ui` imports):**
  - `src/app/constants.ts`: `DEFAULT_FISCAL_YEAR = 2026` (replaced by reactive fiscal parameters in US-002).
  - `src/components/ThemeToggle.tsx`: Imports `@carlosreyesdev/ui/icon-button`. Renders `<cr-icon-button variant="outline" size="md" label={...} oncr-click={onToggle}>` with crisp inline sun/moon SVG (`aria-hidden="true"`). Dynamic Spanish accessible label: `"Cambiar a modo claro"` (when dark) / `"Cambiar a modo oscuro"` (when light).
  - `src/components/AppHeader.tsx`: Imports `@carlosreyesdev/ui/heading`, `@carlosreyesdev/ui/text`, `@carlosreyesdev/ui/badge`. Semantic `<header>` containing:
    - Calculator title (`<cr-heading level={1} size="lg">Calculadora ISLR Venezuela</cr-heading>`) and compact subtitle (`<cr-text as="p" size="xs" tone="muted" mono>Persona Natural Residente · Tarifa N° 1</cr-text>`).
    - Active fiscal year badge (`<cr-badge variant="mint" size="sm" dot>Ejercicio fiscal {fiscalYear}</cr-badge>`).
    - `<ThemeToggle />`.
    - Wraps cleanly on narrow viewports (`>= 360px`) without overflow.
  - `src/components/WorkspacePlaceholder.tsx`: Imports `@carlosreyesdev/ui/card`, `@carlosreyesdev/ui/heading`, `@carlosreyesdev/ui/text`, `@carlosreyesdev/ui/badge`. Clean initial `<main id="main-content">` workspace shell structured with `<cr-card variant="outlined" padding="lg">` introducing the annual definitive ISLR calculator scope (ready to be populated by US-002..US-006 modules).
  - `src/components/AppFooter.tsx`: Imports `@carlosreyesdev/ui/alert`, `@carlosreyesdev/ui/divider`, `@carlosreyesdev/ui/text`. Semantic `<footer>` with `<cr-divider />` and a non-dismissible `<cr-alert variant="info" heading="Aviso informativo y de referencia">` clearly stating in Venezuelan Spanish (`es-VE`) that calculations are strictly referential for Individual Annual Definitive ISLR returns in Venezuela (Tarifa N° 1), do not replace professional tax/accounting advice, and do not replace filing on the official SENIAT portal.
  - `src/app/App.tsx`: Composes skip link, `<AppHeader />`, `<main>`, and `<AppFooter />`, wired to `useTheme()`.
- **Anti-FOUC Bootstrap in `index.html`:**
  - Synchronous inline script inside `<head>` before stylesheets/app bundle:
    ```html
    <script>
      (() => {
        try {
          const saved = window.localStorage.getItem('islr:theme');
          if (saved === 'light' || saved === 'dark') {
            document.documentElement.dataset.theme = saved;
            return;
          }
        } catch {}
        const prefersLight =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-color-scheme: light)').matches;
        document.documentElement.dataset.theme = prefersLight ? 'light' : 'dark';
      })();
    </script>
    ```
  - Guarantees `document.documentElement.dataset.theme` is set before first paint for both dark and light modes, eliminating FOUC even on reload.
- **GitHub Pages CI/CD Workflow:**
  - `.github/workflows/deploy.yml`:
    - Triggers on `push` to `main` and `workflow_dispatch`.
    - Permissions: `contents: read`, `packages: read`, `pages: write`, `id-token: write`.
    - Concurrency group `pages` (`cancel-in-progress: false`).
    - `build` job: `actions/checkout`, `pnpm/action-setup` (using `packageManager` field), `actions/setup-node` (Node 24/LTS with pnpm cache), generates transient `.npmrc` with `GITHUB_TOKEN` for `@carlosreyesdev:registry=https://npm.pkg.github.com`, runs `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `actions/upload-pages-artifact` (`path: dist`).
    - `deploy` job: `environment: github-pages`, runs `actions/deploy-pages`.
- **Playwright E2E Harness:**
  - `playwright.config.ts`: Chromium headless project targeting `e2e/`.
  - `e2e/helpers/static-server.ts`: Minimal Node `http` server that serves `dist/` at a configurable mount prefix (`'/'` or `'/islr/'`), returning `404` for any request outside the mounted prefix (strictly catching accidentally root-relative `/assets/...` URLs!).
  - `e2e/app-shell.spec.ts`: Browser verification covering root & `/islr/` subpath zero-404 loading, `prefers-color-scheme`, theme persistence & anti-FOUC reload, blocked `localStorage` resilience, responsive viewports (`360px`, `768px`, `1280px`) with zero horizontal overflow, upgraded `<cr-*>` Shadow DOM elements, and Spanish legal disclaimer visibility.

## Implementation Subtasks
- [x] T1: Bootstrap project tooling in `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `biome.json`, `.gitignore`, and `.npmrc.example`, and install dependencies (`react`, `react-dom`, `@carlosreyesdev/ui`, `@fontsource/roboto`, `@fontsource/roboto-mono`, Vitest, Testing Library, Biome, Playwright).
- [x] T2: Create `index.html` (with `lang="es-VE"`, relative `./favicon.svg`, and synchronous anti-FOUC theme bootstrap script) and `public/favicon.svg`.
- [x] T3: Create `src/types/cr-elements.d.ts` for typed React 19 JSX usage of `@carlosreyesdev/ui` `<cr-*>` custom elements and `oncr-*` events.
- [x] T4: Implement `src/services/theme.ts` and `src/hooks/useTheme.ts` with `prefers-color-scheme` detection, `localStorage` persistence (`islr:theme`), live system-theme sync when unset, and `try/catch` fallback when storage is unavailable.
- [x] T5: Set up design system entry styles (`src/main.tsx`, `src/styles/global.css`, `src/styles/layout.module.css`) loading `@fontsource/*`, `@carlosreyesdev/ui/tokens.css`, and `@carlosreyesdev/ui/base.css` with semantic `--cr-*` tokens only.
- [x] T6: Implement shell components (`src/app/constants.ts`, `src/components/ThemeToggle.tsx`, `src/components/AppHeader.tsx`, `src/components/WorkspacePlaceholder.tsx`, `src/components/AppFooter.tsx`, `src/app/App.tsx`) using per-component `@carlosreyesdev/ui` imports and Venezuelan Spanish (`es-VE`) copy including the SENIAT/Tarifa N° 1 reference disclaimer.
- [x] T7: Add `.github/workflows/deploy.yml` for automated GitHub Pages static build and deployment with GitHub Packages authentication.
- [x] T8: Add Vitest unit and component tests (`src/test/setup.ts`, `src/services/theme.test.ts`, `src/app/App.test.tsx`) covering theme resolution, persistence, storage failure fallback, header/fiscal-year rendering, theme toggle interaction, and Spanish legal disclaimer.
- [x] T9: Set up Playwright (`playwright.config.ts`, `e2e/helpers/static-server.ts`, `e2e/app-shell.spec.ts`) to verify the production `dist/` bundle at both `/` and `/islr/` subpaths, theme/FOUC/storage behavior, responsive viewports (`360px`, `768px`, `1280px`), and `@carlosreyesdev/ui` rendering.

## Verification Plan

### Automated Unit & Component Tests (Vitest)
- `src/services/theme.test.ts`:
  - Resolves `'light'` or `'dark'` from `localStorage` when valid; ignores corrupt/unknown values.
  - Falls back to `prefers-color-scheme` when no stored preference exists.
  - Gracefully handles `localStorage.getItem` / `setItem` throwing `SecurityError` without uncaught errors.
  - Updates `document.documentElement.dataset.theme` via `applyThemeToDocument`.
- `src/app/App.test.tsx`:
  - Renders `<header>`, `<main>`, and `<footer>` landmarks with Spanish title, active fiscal year badge, theme toggle, and SENIAT/Tarifa N° 1 disclaimer text.
  - Clicking the theme toggle (`cr-click`) switches `document.documentElement.dataset.theme` between `'dark'` and `'light'`, updates accessible label, and works even when `localStorage` throws.

### Automated Browser E2E Tests (Playwright against built `dist/`)
- `e2e/app-shell.spec.ts`:
  - **AC1 (Root & Subpath zero 404s):** Serves `dist/` at `/` and on a strict `/islr/` mount (404 outside `/islr/`); verifies zero console errors, zero page errors, zero HTTP responses with `status >= 400`, and loaded Roboto/Roboto Mono font faces.
  - **AC2 (Responsive + `@carlosreyesdev/ui`):** Checks `360x800`, `768x1024`, and `1280x800` viewports; verifies `document.documentElement.scrollWidth <= window.innerWidth` and confirms `<cr-heading>`, `<cr-badge>`, `<cr-icon-button>`, `<cr-card>`, and `<cr-alert>` have attached Shadow Roots.
  - **AC3 (`prefers-color-scheme`):** Fresh context with `colorScheme: 'light'` boots with `data-theme="light"` and light `--cr-bg` (`rgb(255, 255, 255)`); fresh context with `colorScheme: 'dark'` boots with `data-theme="dark"` and dark `--cr-bg` (`rgb(10, 10, 10)`).
  - **AC4 (Persistence & Anti-FOUC):** Toggles theme, reloads page, verifies `data-theme` is persisted immediately (including via an `addInitScript` observer verifying no wrong-theme attribute flip before load) and matches computed `--cr-bg`.
  - **Edge case (`localStorage` disabled):** Overrides `Storage.prototype.getItem`/`setItem` to throw `SecurityError`; verifies page loads cleanly and theme toggles for the session with zero uncaught exceptions.
  - **AC5 (Spanish disclaimer):** Verifies visible disclaimer copy in Spanish referencing Tarifa N° 1 and official SENIAT filing.

### Validation Commands
```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```

### Manual Checks
- Inspect rendered app in `pnpm preview` in both dark and light modes across desktop and mobile DevTools to visually verify `@carlosreyesdev/ui` sharp geometry, contrast, typography (`Roboto Mono` / `Roboto`), and spacing.
- After pushing to GitHub, confirm GitHub Pages deployment succeeds in Actions and loads cleanly without 404s.

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
- **Tooling & Configuration:** Configured Vite 8 (`base: process.env.BASE_PATH ?? './'`), React 19, strict TypeScript 7 project references (`tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`), Biome 2 (`biome.json`), Vitest 5 (`jsdom`), Playwright (`playwright.config.ts`), `.gitignore`, `.npmrc.example`, and `pnpm-workspace.yaml` (auto-created by pnpm 12 for `@carlosreyesdev/ui@1.5.1` release-age exclusion).
- **Document & Theme Architecture:** Created `index.html` (`lang="es-VE"`, `./favicon.svg`, synchronous anti-FOUC inline theme script), `public/favicon.svg`, `src/services/theme.ts`, and `src/hooks/useTheme.ts` supporting `prefers-color-scheme` on first visit, `islr:theme` persistence, live OS theme sync until overridden, and `try/catch` fallback when `localStorage` is blocked.
- **Design System & Shell UI:** Loaded `@fontsource/roboto`, `@fontsource/roboto-mono`, `@carlosreyesdev/ui/tokens.css`, `@carlosreyesdev/ui/base.css`, and semantic-token-only styles (`src/styles/global.css`, `src/styles/layout.module.css`). Implemented typed React 19 custom element bindings (`src/types/cr-elements.d.ts`) and shell components (`src/app/constants.ts`, `src/app/App.tsx`, `src/components/AppHeader.tsx`, `src/components/ThemeToggle.tsx`, `src/components/WorkspacePlaceholder.tsx`, `src/components/AppFooter.tsx`) with Venezuelan Spanish (`es-VE`) copy and the Tarifa N° 1 / SENIAT reference disclaimer.
- **Deployment & Verification:** Added `.github/workflows/deploy.yml` for GitHub Pages deployment with GitHub Packages authentication. Implemented 14 Vitest unit/component tests (`src/test/setup.ts`, `src/services/theme.test.ts`, `src/app/App.test.tsx`) and 7 Playwright E2E tests (`e2e/helpers/static-server.ts`, `e2e/app-shell.spec.ts`).
- **Checks Executed:**
  - `pnpm typecheck` — passed
  - `pnpm lint` — passed (20 files checked)
  - `pnpm test` — passed (2 test files, 14 tests)
  - `pnpm build` — passed (relative `./assets/*` and `./favicon.svg` output in `dist/`)
  - `pnpm test:e2e` — passed (7 Chromium tests against built `dist/` at `/` and `/islr/`)
- **Minor Deviations:** Added `@types/node` to `devDependencies` for strict typechecking of `vite.config.ts`, `playwright.config.ts`, and `e2e/helpers/static-server.ts`; added `"DOM"` and `"DOM.Iterable"` to `tsconfig.node.json` `lib` for Playwright `page.evaluate` browser globals; migrated `biome.json` `linter.rules.recommended` to Biome v2 `preset` syntax via `biome migrate`.

## Verification Log
- **Date:** 2026-12-01
- **Verdict:** PASS (`done`) — Commit `016dae8`
- **Automated Checks:**
  - `pnpm typecheck` (`tsc -b --noEmit`) — passed
  - `pnpm lint` (`biome check .`) — passed (20 files, 0 issues)
  - `pnpm test` (`vitest run`) — passed (2 files, 14/14 tests)
  - `pnpm build` (`tsc -b && vite build`) — passed (`dist/index.html` and built CSS emit relative `./` asset URLs)
  - `pnpm test:e2e` (`playwright test`) — passed (7/7 Chromium E2E tests against `dist/` at `/` and strict `/islr/` mount)
- **Audit Summary:**
  - All 5 acceptance criteria and all edge cases (100% static client-side bundle, blocked `localStorage` resilience, zero FOUC across reloads) verified with automated tests and direct code/artifact inspection.
  - Zero hardcoded hex colors in `src/`, zero debug statements, zero tracked secrets or `.npmrc` files, full alignment with ADR-001, ADR-002, and ADR-003.
  - Visual review confirmed `@carlosreyesdev/ui` sharp geometry, contrast, typography (`Roboto Mono` / `Roboto`), and zero overflow in dark desktop, light desktop, and 360px mobile viewports.
