---
id: US-010
title: End-to-end UX/UI visual polish, information architecture, and form-heavy flow refinement
epic: Quality & Modern Frontend Experience
status: draft
priority: high
depends_on: [US-009]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-010: End-to-end UX/UI visual polish, information architecture, and form-heavy flow refinement

## User Story
As a Venezuelan taxpayer navigating a form-heavy annual ISLR calculator with multiple financial flows (income entries, BCV rates, deductions, rebates, credits, breakdown, history, and export), I want a cohesive, intentional, and low-friction interface that follows both the `frontend-design` design methodology and the `@carlosreyesdev/ui` design system, so that I can complete complex tax simulations with clarity, visual calm, and confidence without feeling overwhelmed by dense forms.

## Scope
- **In scope:**
  - **Mandatory design-skill compliance:**
    - Explicitly follow the **`frontend-design` skill** (`.agents/skills/frontend-design/SKILL.md`): ground visual decisions in Venezuelan personal financial/tax filing, produce a deliberate design plan reviewed against generic/AI-templated defaults before modifying UI, establish clear typographic and structural hierarchy with restraint (one clear visual focal point, removing decorative clutter and repetitive identical card stacks), and perform screenshot-based visual self-critique.
    - Explicitly follow the **`carlosreyesdev-ui` skill** (`.agents/skills/carlosreyesdev-ui/SKILL.md`): use `@carlosreyesdev/ui` `<cr-*>` components and `--cr-*` design tokens exclusively (zero hardcoded color values), consult `node_modules/@carlosreyesdev/ui/custom-elements.json` as the API source of truth, replace any ad-hoc HTML/CSS widgets with canonical `<cr-*>` components where appropriate, and maintain per-component tree-shakeable imports.
  - **Information architecture & progressive disclosure for form-heavy flows:**
    - Review and refine the overall page structure, workspace rhythm, and section grouping so primary tasks (entering income, reviewing deductions/rebates, inspecting the live tax result) take visual precedence while secondary/advanced tasks (fiscal parameters, itemized housing caps, Tarifa N° 1 bracket details, local history, share/print actions) are cleanly structured via progressive disclosure without burying critical feedback.
    - Clarify navigation and scanning order across desktop (two-column workspace with live summary) and mobile/tablet (stacked flow with persistent summary) so users always know where they are in the tax simulation flow.
  - **Form ergonomics, density, and visual hierarchy:**
    - Harmonize spacing, alignment, label/input cadence, button hierarchy (primary vs. secondary vs. destructive actions), and multi-entry list density (income rows, itemized deduction fields, credits) to minimize cognitive load and visual fatigue.
    - Ensure consistent tabular numeric alignment and typographic hierarchy across `Bs`, `USD`, `UT`, and percentage figures across inputs, inline conversions, comparisons, and summary panels.
    - Refine empty states, loading/offline rate indicators, legal-cap notices, and validation feedback so every state gives clear direction without disruptive layout shifts.
  - **Venezuelan Spanish (`es-VE`) UX microcopy audit:**
    - Audit all headings, labels, helper hints, CTAs, confirmation dialogs, toasts, and error messages for active voice, consistent terminology across the entire flow, plain user-facing wording (no system jargon), and concise scannability.
  - **Cross-theme & cross-viewport visual QA:**
    - Visually verify key application states (empty state, lump-sum and itemized income with mixed `Bs`/`USD`, Single vs. Itemized comparison, bracket breakdown, fiscal parameters drawer, history panel, validation/cap errors) in both **dark and light themes** across mobile (`360px`), tablet (`768px`), and desktop (`1280px+`) viewports.
- **Out of scope:**
  - Changing tax calculation formulas, Tarifa N° 1 brackets, BCV conversion rules, or local storage/URL serialization schemas.
  - Adding net-new functional tax modules beyond US-001 through US-009.
  - Introducing external UI component libraries or custom hardcoded color palettes outside `@carlosreyesdev/ui` `--cr-*` tokens.

## Acceptance Criteria
- [ ] Given the refinement and implementation phases of this story, when design decisions are documented and applied, then both the `frontend-design` skill (explicit design plan reviewed against generic defaults + screenshot self-critique) and the `carlosreyesdev-ui` skill (canonical `<cr-*>` components verified against `custom-elements.json`, `--cr-*` tokens only, per-component imports) are explicitly followed and recorded.
- [ ] Given a user progressing through the complete calculator flow (income -> deductions -> rebates & withholdings -> live result, comparison, and breakdown), when viewing desktop (`≥ 1280px`), tablet (`768px`), and mobile (`360px`) viewports, then the information architecture presents a clear primary focal point, progressive disclosure for advanced/secondary panels, consistent visual rhythm, and zero horizontal overflow.
- [ ] Given form-heavy sections (multi-row income entries, itemized deductions with housing caps, rebates/withholdings, and fiscal parameter editing), when users scan, add, edit, or trigger validation errors, then field alignment, action hierarchy, tabular numeric alignment (`Bs`/`USD`/`UT`), and inline feedback are visually consistent with zero unexpected layout shifts or ambiguous CTAs.
- [ ] Given any interactive control, surface, or feedback state across the application, when inspected in both dark and light themes, then all styling derives from `@carlosreyesdev/ui` components and `--cr-*` tokens with balanced visual contrast and no mismatched or ad-hoc styling.
- [ ] Given all user-facing copy in Venezuelan Spanish (`es-VE`), when audited across forms, empty states, notices, dialogs, and errors, then labels and CTAs use consistent active-voice terminology (e.g., matching button labels and confirmation feedback) and errors explain what happened and how to fix it clearly.
- [ ] Given the visual and structural refinements applied in this story, when the full automated verification suite (`typecheck`, `lint`, unit/component tests, production build, E2E tests, and WCAG 2.1 AA accessibility checks from US-009) is executed, then 100% of existing functionality and accessibility guarantees continue to pass with zero regressions.

## Edge Cases & Constraints
- Respect `@carlosreyesdev/ui` visual identity (sharp geometry, `Roboto Mono` / `Roboto` pairing, `--cr-*` tokens) while applying `frontend-design` principles — where the two intersect, `@carlosreyesdev/ui` tokens and component semantics act as the explicit brand brief and must not be broken with ad-hoc overrides.
- Avoid purely decorative motion or generic AI UI tropes (e.g., repetitive card chrome, gratuitous ALL-CAPS eyebrows on every section, staggered entrance animations on every block); keep motion strictly purposeful and respect `prefers-reduced-motion`.
- Dense real-world datasets (e.g., 12+ mixed `Bs`/`USD` monthly income rows, large Bolívares figures in millions/billions, simultaneous housing-cap and custom-parameter notices) must remain clean and legible without text clipping or overlapping controls.
- This story intentionally runs after US-009 so that all functional flows, forms, and accessibility primitives exist before finalizing end-to-end UI structure and visual polish.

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
