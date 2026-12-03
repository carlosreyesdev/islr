# Venezuelan ISLR Calculation Engine (`src/engine`)

Standalone, zero-dependency TypeScript engine for Venezuelan Resident Individual Annual Definitive ISLR (Tarifa N° 1 — Ley de ISLR).

## Design Guarantees

- **Zero dependencies**: pure ES2022 TypeScript only (no React, no DOM, no Node-only APIs, no npm packages).
- **Verified at compile time**: `tsconfig.engine.json` compiles `src/engine` with `"lib": ["ES2022"]` and `"types": []`.
- **Verified by tests**: `src/engine/engine-boundaries.test.ts` enforces strict one-way boundaries.
- **Portable**: copy the `src/engine/` directory directly into any TypeScript/JavaScript project (MCP server, AI agent skill, CLI, TUI, Web UI, Web Worker, or backend API).

## Quick Start (Headless Facade)

```ts
import { evaluateIslrSimulation } from './engine';

const output = evaluateIslrSimulation({
  globalReferenceRateBs: 65,
  income: { amount: 2000, currency: 'USD', manualRateBs: 65 },
  dependentCount: 2,
  deductions: {
    regimeSelection: 'auto',
    education: { amount: 25000, currency: 'Bs' },
    housing: { type: 'rent', amount: 40000, currency: 'Bs' },
  },
  credits: {
    withholdings: { amount: 1000, currency: 'Bs' },
  },
});

console.log(output.result.outcome); // 'tax-payable' | 'tax-credit' | 'zero'
console.log(output.result.taxPayableBs); // exact Bolívares payable
console.log(output.comparison.activeRegime); // 'single' | 'itemized'
console.log(output.breakdown.steps); // 8 reconciled arithmetic steps
console.log(output.breakdown.rates); // effective/marginal rates & next-bracket margin
console.log(output.warnings); // structured, locale-free warning codes
```

## Modules

| Module                 | Responsibility                                                                                                    |
| :--------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `evaluate.ts`          | High-level `evaluateIslrSimulation` facade (JSON-friendly in/out for MCP, CLI, TUI, skills)                       |
| `islr.ts`              | Core Tarifa N° 1 engine (`calculateIslr`, `matchTarifa1Bracket`, `evaluateFilingObligation`, `computeTaxRebates`) |
| `deductions.ts`        | Art. 59 housing caps & Art. 59 vs. Art. 60 regime comparison (`compareDeductionRegimes`)                          |
| `breakdown.ts`         | Locale-free 8-step ledger, bracket fill analysis, rate indicators & reconciliation                                |
| `monetary.ts`          | Unified Bs/USD dated & undated currency resolution (numeric & form-draft inputs)                                  |
| `bcv-rates.ts`         | Historical BCV rate series normalization, merging & binary-search date lookup                                     |
| `fiscal-parameters.ts` | Official SENIAT defaults, structural guards & partial override resolution                                         |
| `numeric.ts`           | Deterministic half-away-from-zero rounding, Bs/UT/USD conversions & locale number parsing                         |
