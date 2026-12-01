# ADR-002: Testing Strategy and Code Quality Tooling

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-001, US-002, US-003, US-004, US-005, US-006, US-007, US-008, US-009

## Context
This calculator performs legal/financial tax computations (Tarifa N° 1 brackets, deductions, caps, rebates, BCV conversions) and relies heavily on real browser behaviors: Lit Shadow DOM rendering, CSS custom properties, `prefers-color-scheme`, anti-FOUC theme persistence, subpath static asset loading, responsive layout without horizontal overflow, print media, and WCAG 2.1 AA accessibility.

We need fast local feedback for pure logic and React state, real browser verification for Shadow DOM / CSS / static build constraints, and low-overhead linting/formatting.

## Options Considered
1. **Vitest + Testing Library + Lightweight Playwright (from US-001) + Biome (Selected):**
   - *Pros:* Vitest shares Vite's transform pipeline and runs unit/component tests in milliseconds. Adding a lightweight Playwright setup (Chromium headless, dedicated `pnpm test:e2e` script) in US-001 validates real browser criteria that `jsdom` cannot prove (zero 404s under `/<repo>/`, Shadow DOM rendering, `prefers-color-scheme`, FOUC prevention, mobile overflow) and provides an immediate foundation for incremental E2E coverage and `@axe-core/playwright` WCAG audits in US-009. Biome unifies linting and formatting in a single fast binary.
   - *Cons:* Requires installing Playwright's Chromium browser binary in local/CI environments when running E2E tests.
2. **Vitest only in US-001, defer Playwright to US-004 or US-009:**
   - *Pros:* Slightly faster initial setup in US-001.
   - *Cons:* Leaves subpath 404s, FOUC, `prefers-color-scheme`, and Shadow DOM responsive checks manual in US-001 and forces retroactive E2E setup later.
3. **ESLint + Prettier instead of Biome:**
   - *Pros:* Broader plugin ecosystem.
   - *Cons:* More dependencies and configuration files for a greenfield TypeScript + React project.

## Decision
Adopt:
- **TypeScript (`tsc --noEmit`)** in strict mode for static type checking.
- **Biome** (`@biomejs/biome`) for linting and code formatting (`pnpm lint`, `pnpm format`).
- **Vitest** (`jsdom` environment) + `@testing-library/react` for fast unit and component tests (`pnpm test`).
- **Playwright** (`@playwright/test`, Chromium headless) introduced in US-001 with a focused E2E smoke suite (`pnpm test:e2e`) running against the built static bundle (`dist/`).

## Consequences
- Fast unit/component test runs (`pnpm test`) stay decoupled from browser E2E runs (`pnpm test:e2e`).
- Each story from US-001 onward adds unit tests for logic/state and targeted Playwright assertions only where real browser behavior matters.
- `@axe-core/playwright` will plug directly into the existing Playwright harness in US-009.
