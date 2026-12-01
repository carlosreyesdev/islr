---
id: US-005
title: Itemized deductions (Desgravamen Detallado) and automatic Single vs. Itemized comparison
epic: Reactive Annual Tax Calculation
status: draft
priority: high
depends_on: [US-004]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-005: Itemized deductions (Desgravamen Detallado) and automatic Single vs. Itemized comparison

## User Story
As an individual taxpayer with deductible annual expenses (education, healthcare, insurance, housing), I want to enter my itemized deductions and automatically see a comparison against the single deduction, so that I can instantly identify which regime minimizes my tax and how much I save.

## Scope
- **In scope:**
  - Itemized deduction (Desgravamen Detallado, Art. 59 Venezuelan ISLR Law) inputs enterable in `Bs` or `USD` (reusing date-based configurable BCV conversion):
    - Education in Venezuela (taxpayer and dependents under 25) — uncapped.
    - Hospitalization, surgery, and maternity insurance premiums (HCM) — uncapped.
    - Medical, dental, and hospitalization services (unreimbursed) — uncapped.
    - Primary residence housing (mutually exclusive choice):
      - Mortgage interest for primary residence acquisition (subject to configurable UT cap, 1,000 UT default), **or**
      - Primary residence rent (subject to configurable UT cap, 800 UT default).
  - Automatic enforcement of legal housing caps with clear inline feedback whenever entered expenses exceed the deductible cap (showing entered vs. allowed amount).
  - Reactive side-by-side comparison (or stacked cards on mobile) of **Single Deduction (Desgravamen Único)** vs. **Itemized Deduction (Desgravamen Detallado)** displaying total deduction (`UT` and `Bs`), taxable enrichment, fiscal year tax, and final balance for both.
  - Automatic highlighting of the optimal option and estimated tax savings in `Bs`, `USD`, and `UT`.
  - Regime selector allowing the user to pick "Automatic (Best option)", "Single Deduction", or "Itemized Deduction" to drive the main summary and exports.
- **Out of scope:**
  - Receipt scanning or storing uploaded invoice files.
  - Validation of provider tax IDs (RIF) for schools, clinics, or insurers.

## Acceptance Criteria
- [ ] Given a user entering primary residence housing deductions, when they select "Mortgage interest", then they cannot simultaneously claim "Primary residence rent" (and vice versa), making the legal mutual exclusion explicit.
- [ ] Given mortgage interest equivalent to `1,300 UT` (with a `1,000 UT` cap), when itemized deductions are computed, then only `1,000 UT` is applied and the UI clearly notifies the user that the `1,000 UT` legal cap was applied.
- [ ] Given primary residence rent equivalent to `950 UT` (with an `800 UT` cap), when itemized deductions are computed, then only `800 UT` is applied and the UI clearly displays the cap notice.
- [ ] Given recorded income and deductible expenses, when total itemized deductions exceed the single deduction (774 UT default), then the comparison highlights "Itemized Deduction" as recommended and displays exact tax savings in `Bs`, `USD`, and `UT`; when itemized is less than or equal to single, then it recommends "Single Deduction" (or indicates a tie when resulting tax is identical).
- [ ] Given the regime selector, when the user switches between "Automatic", "Single Deduction", and "Itemized Deduction", then the primary result and breakdown immediately update to reflect the active regime.

## Edge Cases & Constraints
- When income is low enough that both regimes yield `0 Bs` of tax, the comparison must show `0` savings without misleading recommendations.
- Display a brief reminder that itemized deductions require retaining supporting fiscal invoices/receipts, whereas the single deduction requires no supporting documentation.
- All `USD` expense entries must respect the same configurable BCV exchange rate handling as income entries.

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
