# Venezuela ISLR Calculator (Tarifa N° 1)

An interactive, local-first calculator and standalone TypeScript engine for **Venezuelan Resident Individual Annual Definitive ISLR** (*Impuesto Sobre la Renta* — Tarifa N° 1).

**Live app:** [lab.carlosreyes.me/islr](https://lab.carlosreyes.me/islr/)

All tax calculations, Central Bank of Venezuela (BCV) exchange-rate conversions, scenario persistence, and shareable URL encoding run **100% client-side** in the browser with no backend required.

## Highlights

- **Standalone Zero-Dependency Engine (`@carlosreyesdev/islr-engine`)**: Pure deterministic ES2022 TypeScript calculation engine with no runtime dependencies, usable in Node.js (≥ 20), Bun, Deno, Web Workers, browsers, CLIs, and APIs.
- **Interactive Web Application (`@islr/web`)**: Local-first React 19 + Tailwind CSS v4 calculator with a Spanish (`es-VE`) user interface tailored for Venezuelan salaried workers, freelancers, and tax advisors.
- **Flexible Income Entry**: Supports lump-sum income (annual or monthly ×12), multi-date payment ledgers in Bolívares (`Bs.`) or US Dollars (`USD`) with historical BCV rate resolution, and **Art. 31 dependent labor income mode** (regular salary, accidental perceptions, and year-end bonuses with their legal exclusions).
- **Automatic UT Resolution (COT Art. 356)**: Resolves the UT from the official BCV EUR/Bs rate through 2028 (with manual override) and falls back to the bundled reference for 2029+ until the INPC series is supplied.
- **Automatic Deduction Optimization**: Compares the **Single Deduction** (Art. 58 — 8,400 UT via the 0% first bracket) against **Detailed Deductions** (Art. 57 — education, health, housing, food, and clothing with individual caps, a 50%-of-gross / statutory global cap, and a catastrophic-illness regime) and selects the most favorable regime automatically (or lets you override it).
- **Full 7-Step SENIAT Liquidation**: Reconciled step-by-step tax breakdown, Art. 75 filing obligation checks, AR-C withholdings/advances/prior credits, effective & marginal tax rates, and reformed Tarifa N° 1 bracket progress.
- **Offline-Resilient BCV Rates**: Fetches live and historical official BCV USD/Bs and EUR/Bs exchange rates from `ve.dolarapi.com` and automatically merges/falls back to a bundled local snapshot (`apps/web/public/bcv-rates-snapshot.json`), with optional manual overrides.
- **Scenarios, Sharing & Print**: Save multiple scenarios locally in `localStorage` with live delta comparison and undoable deletion, generate compressed shareable links (`#s=`), and print clean PDF summaries.

## Workspace Structure

This repository is a `pnpm` workspace monorepo:

```text
.
├── packages/
│   └── islr-engine/        # @carlosreyesdev/islr-engine — pure TypeScript calculation engine
├── apps/
│   └── web/                # @islr/web — React + Vite client-side web application
├── .github/workflows/
│   ├── ci.yml              # Pull request lint, typecheck, test, and build checks
│   └── deploy.yml          # Main branch checks + GitHub Pages deployment
├── biome.json              # Linting and formatting configuration
└── pnpm-workspace.yaml     # Workspace definition
```

## Fiscal & Legal Reference (Defaults)

Default parameters are sourced from Venezuelan statutory provisions and can be customized at runtime from the web app or passed as overrides to the engine:

- **Legal Basis**: *Reforma Parcial de la Ley de Impuesto Sobre la Renta* (approved Dec 21, 2026; effective upon Gaceta publication) + *Código Orgánico Tributario* Art. 356.
- **Tax Unit (*Unidad Tributaria*, UT)**: COT Art. 356 — until Dec 31, 2028, `1 UT` equals the BCV official exchange rate of the highest-value currency (currently EUR); from 2029 it adjusts monthly by INPC. Default fallback is `Bs. 1,015.2072` (BCV EUR reference of Dec 22, 2026); editable as an override.
- **Default Fiscal Year**: `2027`.
- **Filing Obligation (Art. 75)**: Net annual enrichment > `8,400 UT`.
- **Deductions**:
  - **Single Deduction (Art. 58)**: `8,400 UT`, materialized exclusively through the 0% first bracket of Tarifa N° 1 (not subtracted from the base).
  - **Detailed Deductions (Art. 57)**: Education (`2,730 UT`), health (`10,920 UT`; `25,200 UT` for certified catastrophic/rare/high-complexity diseases), housing (`2,730 UT`), food (`2,730 UT`), clothing (`2,730 UT`); global cap = lesser of 50% of gross taxable income and `10,920 UT` (`25,200 UT` under the catastrophic regime). All require legal invoices.
- **Tax Rebates**: Eliminated by the 2026 reform.

### Tarifa N° 1 Progressive Brackets

| Bracket | Taxable Net Income (UT) | Rate | Subtrahend (UT) |
| :-----: | :---------------------- | :--: | :-------------: |
|    1    | Up to 8,400             |  0%  |        0        |
|    2    | > 8,400 to 11,200       |  4%  |       336       |
|    3    | > 11,200 to 16,800      |  9%  |       896       |
|    4    | > 16,800 to 26,600      | 14%  |      1,736      |
|    5    | > 26,600 to 40,600      | 19%  |      3,066      |
|    6    | > 40,600 to 61,600      | 24%  |      5,096      |
|    7    | > 61,600 to 89,600      | 29%  |      8,176      |
|    8    | Over 89,600             | 34%  |     12,656      |

## Tech Stack

- **Language & Build**: TypeScript, Vite 8, pnpm workspaces
- **Web UI**: React 19, Tailwind CSS v4, `@ui-sdk/react`, Lucide icons
- **State & Data**: Zustand, TanStack Query, Zod, `lz-string`
- **Quality & Testing**: Vitest, Testing Library, Biome

## Getting Started

### Prerequisites

- **Node.js** `>= 20` (CI uses Node 22)
- **pnpm** `12.23.0` (managed via `packageManager` / Corepack)

### Installation

```bash
pnpm install
```

### Development

Start the web app development server (Vite resolves `@carlosreyesdev/islr-engine` directly from TypeScript source in dev mode):

```bash
pnpm dev
```

### Common Scripts

| Command                | Description                                                   |
| :--------------------- | :------------------------------------------------------------ |
| `pnpm dev`             | Run the web app locally with Vite HMR                         |
| `pnpm preview`         | Preview the production web build locally                      |
| `pnpm build`           | Build both `@carlosreyesdev/islr-engine` and `@islr/web`      |
| `pnpm build:engine`    | Compile `@carlosreyesdev/islr-engine` ESM + `.d.ts` output    |
| `pnpm build:web`       | Build the static web bundle into `apps/web/dist`              |
| `pnpm typecheck`       | Run strict TypeScript checks across engine and web packages   |
| `pnpm test`            | Run all Vitest unit and UI test suites                        |
| `pnpm test:engine`     | Run calculation engine tests only                             |
| `pnpm test:web`        | Run web application tests only                                |
| `pnpm lint`            | Check formatting and lint rules with Biome                    |
| `pnpm format`          | Format the codebase with Biome                                |

## Using the Calculation Engine Standalone

`@carlosreyesdev/islr-engine` can be consumed independently from the web UI:

```ts
import { evaluateIslrSimulation, type BcvRatePoint } from '@carlosreyesdev/islr-engine';

const bcvRates: BcvRatePoint[] = [
  { date: '2026-01-15', currency: 'USD', rateBs: 55.25 },
  { date: '2026-03-06', currency: 'USD', rateBs: 65.0 },
  { date: '2026-03-06', currency: 'EUR', rateBs: 71.5 },
];

const output = evaluateIslrSimulation({
  bcvRates,
  income: { amount: 2000, currency: 'USD', date: '2026-03-06' },
  laborIncome: {
    regularPermanent: { amount: 600, currency: 'USD' },
    accidentalNonPermanent: { amount: 100, currency: 'USD' },
    yearEndBonus: { amount: 200, currency: 'USD' },
  },
  deductions: {
    regimeSelection: 'auto',
    education: { amount: 25000, currency: 'Bs' },
    housing: { type: 'rent', amount: 40000, currency: 'Bs' },
  },
  credits: {
    withholdings: { amount: 1000, currency: 'Bs' },
  },
});

console.log(output.result.outcome);      // 'tax-payable' | 'tax-credit' | 'zero'
console.log(output.result.taxPayableBs); // Exact Bolívares payable
console.log(output.comparison.activeRegime); // 'single' | 'itemized'
```

See [`packages/islr-engine/README.md`](packages/islr-engine/README.md) for full module documentation and design guarantees.

## Deployment

Pushes to `main` automatically trigger `.github/workflows/deploy.yml`, which:

1. Installs dependencies with `pnpm install --frozen-lockfile`.
2. Builds the calculation engine and runs `lint`, `typecheck`, and `test`.
3. Builds `apps/web` with `VITE_BASE_PATH=/islr/`.
4. Publishes `apps/web/dist` to `carlosreyesdev/lab` (`gh-pages` → `islr/`), served at `https://lab.carlosreyes.me/islr/`.

## Documentation

- [`packages/islr-engine/README.md`](packages/islr-engine/README.md) — Engine API, module map, and design guarantees
- [`apps/web/PRODUCT.md`](apps/web/PRODUCT.md) — Product purpose, target users, and core capabilities
- [`apps/web/DESIGN.md`](apps/web/DESIGN.md) — Visual design system, typography, color tokens, layout, and UI primitives

## Disclaimer

This project is an **informational tax simulator** provided for estimation and educational purposes. It is not affiliated with SENIAT and does not replace official tax filings or advice from a licensed Venezuelan public accountant or tax attorney.

## Author & License

Created by [Carlos Reyes](https://carlosreyes.me) ([@carlosreyesdev](https://github.com/carlosreyesdev)).

Licensed under the [MIT License](LICENSE).
