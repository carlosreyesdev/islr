# @carlosreyesdev/islr-engine

Standalone, zero-dependency TypeScript calculation engine for **Venezuelan Resident Individual Annual Definitive ISLR** (Tarifa N° 1 — Venezuelan Income Tax Law / _Ley de ISLR_).

## Design Guarantees

- **Zero runtime dependencies**: pure ES2022 TypeScript/JavaScript only (no React, no DOM, no Node-only APIs, no third-party packages).
- **100% deterministic & source-agnostic**: receives plain numeric inputs and caller-supplied BCV rate lists (`BcvRatePoint[]`) — never performs network requests, never couples to external rate providers, and never depends on UI form state or locale formatting.
- **Verified at compile time**: compiled with `"lib": ["ES2022"]` and `"types": []`.
- **Universal ESM**: runs identically in Node.js (≥ 20), Bun, Deno, Web Workers, browsers, CLIs, TUIs, MCP servers, and backend APIs.

## Quick Start

```ts
import { evaluateIslrSimulation, type BcvRatePoint } from '@carlosreyesdev/islr-engine';

const bcvRates: BcvRatePoint[] = [
  { date: '2026-01-15', currency: 'USD', rateBs: 55.25 },
  { date: '2026-02-20', currency: 'USD', rateBs: 60.5 },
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
    health: { amount: 50000, currency: 'Bs' },
    housing: { type: 'rent', amount: 40000, currency: 'Bs' },
    food: { amount: 30000, currency: 'Bs' },
    clothing: { amount: 10000, currency: 'Bs' },
  },
  credits: {
    withholdings: { amount: 1000, currency: 'Bs' },
  },
});

console.log(output.result.outcome); // 'tax-payable' | 'tax-credit' | 'zero'
console.log(output.result.taxPayableBs); // exact Bolívares payable
console.log(output.comparison.activeRegime); // 'single' | 'itemized'
console.log(output.breakdown.steps); // 7 reconciled arithmetic steps
console.log(output.breakdown.rates); // effective/marginal rates & next-bracket margin
console.log(output.warnings); // structured, locale-free warning codes
```

## Modules

| Module              | Responsibility                                                                                                                                    |
| :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| `evaluate`          | High-level `evaluateIslrSimulation` facade (JSON-friendly in/out)                                                                                 |
| `islr`              | Core Tarifa N° 1 engine (`calculateIslr`, `matchTarifa1Bracket`, `evaluateFilingObligation`) with Art. 58 0% base exemption and Art. 75 threshold |
| `labor-income`      | Art. 31 dependent labor-income depuration (regular salary, accidental perceptions, year-end bonus 25% exclusion)                                  |
| `deductions`        | Art. 57 detailed deduction caps, global limit & Art. 57 vs. Art. 58 regime comparison (`compareDeductionRegimes`)                                 |
| `breakdown`         | Locale-free 7-step ledger, bracket progress, rate indicators & reconciliation (`buildTaxBreakdown`)                                               |
| `monetary`          | Pure numeric Bs/USD dated & undated currency resolution (`resolveDatedMonetaryAmount`, `resolveUndatedMonetaryAmount`)                            |
| `bcv-rates`         | Source-agnostic USD/EUR BCV rate list normalization, merging & binary-search date lookup                                                          |
| `fiscal-parameters` | Official reformed defaults (fiscal year 2027), UT provenance metadata, structural guards & partial override resolution                            |
| `numeric`           | Deterministic half-away-from-zero rounding & Bs/UT/USD math                                                                                       |

## Scripts

```bash
pnpm build      # Emit ESM + .d.ts into dist/
pnpm typecheck  # Strict ES2022 library + test typecheck
pnpm test       # Run standalone unit & invariant test suite in Node
```
