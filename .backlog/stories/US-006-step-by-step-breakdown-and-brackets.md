---
id: US-006
title: Step-by-step calculation breakdown, Tarifa N° 1 bracket view, and effective tax rate
epic: Reactive Annual Tax Calculation
status: draft
priority: medium
depends_on: [US-004]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-006: Step-by-step calculation breakdown, Tarifa N° 1 bracket view, and effective tax rate

## User Story
As a taxpayer who wants to understand how my final ISLR figure was derived, I want to inspect a transparent step-by-step breakdown, see which Tarifa N° 1 bracket I fall into, and compare my effective tax rate against my marginal rate, so that I can verify the calculation with confidence and understand the real tax impact on my income.

## Scope
- **In scope:**
  - Structured step-by-step breakdown (in `Bs`, `UT`, and reference `USD`) following the annual definitive return flow:
    1. Total Income / Annual Net Enrichment
    2. Less: Applied Deduction (Single or Itemized)
    3. Equals: Taxable Net Enrichment
    4. Tarifa N° 1 calculation (applied bracket rate and UT subtrahend) -> Tax per Tariff
    5. Less: Personal rebate and family dependent rebates
    6. Equals: Tax for the Fiscal Year
    7. Less: Withholdings, advances, and prior credits
    8. Equals: Final Tax Payable or Balance in Favor
  - Visual/tabular display of all 8 Tarifa N° 1 brackets highlighting the user's active bracket and showing how many `UT` remain before reaching the next bracket (when applicable).
  - Key indicators: **Marginal tax rate** (active bracket %) and **Effective tax rate** (`Fiscal Year Tax / Annual Net Enrichment × 100`).
  - Concise contextual help explanations in plain Spanish for Venezuelan tax terms (UT, Sustraendo, Desgravamen Único/Detallado, Carga Familiar, Tasa Efectiva).
- **Out of scope:**
  - Multi-year projections or inflation simulators.
  - Generating official SENIAT XML import files.

## Acceptance Criteria
- [ ] Given a simulation with positive income, when the user views the step-by-step breakdown, then each row displays its logical relationship and exact `Bs` and `UT` amounts that reconcile arithmetically from top to bottom with the main result.
- [ ] Given a positive taxable net enrichment, when the Tarifa N° 1 table/visual is displayed, then the matching bracket is highlighted, the marginal rate is shown, and if below the top bracket (> 6,000 UT), the remaining `UT` margin to the next bracket is displayed.
- [ ] Given an annual net enrichment of `0`, when the effective tax rate is computed, then it displays `0,00%` without producing `NaN` or division-by-zero errors.
- [ ] Given contextual help triggers, when activated via mouse, touch, or keyboard, then a concise explanation of the tax term is displayed without obstructing critical form fields.
- [ ] Given switching between Single and Itemized deductions (once US-005 is implemented), when the active regime changes, then the breakdown, active bracket highlight, and effective tax rate update reactively.

## Edge Cases & Constraints
- On mobile viewports, the Tarifa N° 1 bracket table must remain readable without breaking horizontal layout (responsive layout or accessible horizontal scroll container).
- When taxable net enrichment is `0 UT`, no taxable bracket should be falsely highlighted as taxed; display a clear "Exempt / No taxable income" state instead.

---
<!-- Populated by the `refine` skill -->
## Technical Design
_Pending refinement._

## Implementation Subtasks
_Pending refinement._

## Verification Plan
_Pending refinement._

---
<!-- Populated by the `implement` and `verify` skills -->
## Implementation Notes
_Not started._

## Verification Log
_Not verified._
