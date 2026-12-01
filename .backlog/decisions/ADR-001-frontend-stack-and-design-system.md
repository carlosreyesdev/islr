# ADR-001: Frontend Stack, Design System Integration, and Typography

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-001, US-002, US-003, US-004, US-005, US-006, US-007, US-008, US-009

## Context
The Venezuela ISLR Calculator is a 100% client-side, interactive financial web application deployed statically to GitHub Pages. It requires:
- Real-time reactive recalculation across many interconnected inputs (income entries in `Bs`/`USD`, BCV exchange rates, fiscal parameters, itemized vs. single deductions, rebates, withholdings).
- Full integration with `@carlosreyesdev/ui` (`^1.5.1`), a framework-agnostic Lit 3 Web Components library (`<cr-*>`) with dark-first `--cr-*` CSS design tokens.
- Reliable offline operation once loaded (US-009) and clean print/PDF layout (US-008).
- Maintainable separation between pure Venezuelan tax domain logic and UI presentation.

## Options Considered
1. **Vite + React 19 + TypeScript + Native CSS (`--cr-*` tokens) + `@fontsource` (Selected):**
   - *Pros:* React 19 provides native Custom Elements support (direct `oncr-*` custom event listeners and JS property assignment for arrays/objects like `options`, `columns`, `rows`). Fast Vite HMR and static bundling with relative paths. Native CSS Modules paired with `@carlosreyesdev/ui/tokens.css` and `@carlosreyesdev/ui/base.css` avoid utility-framework bloat while enforcing semantic `--cr-*` tokens and sharp geometry. Self-hosted `@fontsource/roboto` and `@fontsource/roboto-mono` guarantee offline typography with zero external CDN requests.
   - *Cons:* Adds the React runtime alongside Lit; requires a small TypeScript JSX declaration (`src/types/cr-elements.d.ts`) for `<cr-*>` custom elements.
2. **Vite + Lit 3 + TypeScript (Pure Web Components):**
   - *Pros:* Shares a single Lit runtime with `@carlosreyesdev/ui` and produces the smallest bundle.
   - *Cons:* More boilerplate for complex reactive forms and derived state; Shadow DOM in app-level components adds friction for `@media print` styling unless forced into Light DOM.
3. **Vite + Svelte 5 (or Vue 3) + TypeScript:**
   - *Pros:* Fine-grained reactivity and native Custom Elements support.
   - *Cons:* Introduces a framework outside the project's preferred React/TypeScript workflow.
4. **Astro static site + client islands:**
   - *Pros:* Great for content/MDX sites.
   - *Cons:* Unnecessary SSR/island indirection for a single-page reactive calculator.

## Decision
Use **Vite + React 19 + TypeScript** with:
- Tree-shakeable per-component imports from `@carlosreyesdev/ui` (`@carlosreyesdev/ui/<component>`) plus `@carlosreyesdev/ui/tokens.css` and `@carlosreyesdev/ui/base.css`.
- Native CSS (global tokens/base + CSS Modules) consuming `--cr-*` semantic tokens exclusively (no Tailwind CSS, no hardcoded hex colors).
- Self-hosted typography via `@fontsource/roboto` (weights 300, 400, 500, 700) and `@fontsource/roboto-mono` (weights 400, 500, 700).
- Pure TypeScript domain modules (`src/domain/`) decoupled from React so tax calculation logic is framework-independent and trivially unit-testable.

## Consequences
- All `<cr-*>` JSX typings are centralized in `src/types/cr-elements.d.ts` using `@carlosreyesdev/ui`'s `HTMLElementTagNameMap` augmentations.
- Every UI component must follow `@carlosreyesdev/ui` visual rules (dark-first `:root`, `[data-theme="light"]`, `0px` sharp radii, mint primary / violet secondary hierarchy, `Roboto Mono` for headings/KPIs/numbers and `Roboto` for body/controls).
- Fonts are bundled into Vite's static assets, slightly increasing build output size while eliminating runtime CDN dependencies and enabling offline resilience.
