---
id: US-008
title: Share simulation via URL, copy summary, and print/export PDF
epic: Productivity, Persistence & Portability
status: draft
priority: medium
depends_on: [US-006]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-008: Share simulation via URL, copy summary, and print/export PDF

## User Story
As a taxpayer who needs to review my tax calculation with an accountant or keep a personal record, I want to share my simulation via a URL, copy a formatted summary to the clipboard, and print or save the report as a PDF, so that I can easily communicate and archive my ISLR results.

## Scope
- **In scope:**
  - **Shareable URL:** Generate and copy a shareable link encoding the complete simulation state (compatible with GitHub Pages subpaths). Opening a shared link hydrates the calculator cleanly without overwriting the recipient's saved history, and lets them optionally save it locally.
  - **Copy summary:** One-click copy of a clean, readable structured summary (fiscal year, UT value, income in `Bs`/`USD`/`UT`, selected deduction regime, rebates, withholdings, effective rate, and final balance) with accessible confirmation feedback.
  - **Print / Save as PDF:** Print action and dedicated print styling (`@media print`) producing a clean, high-contrast report that hides interactive navigation/controls and includes the generation date, applied fiscal parameters, full step-by-step breakdown, and reference disclaimer.
- **Out of scope:**
  - Server-side email or messaging delivery.
  - Generating official SENIAT tax return forms (Forma DPN-R-25) with legal filing validity.

## Acceptance Criteria
- [ ] Given a complete simulation (including `Bs`/`USD` entries, rates, deductions, rebates, withholdings, and custom fiscal parameters), when the user generates a shareable link and opens it in a fresh browser tab/session, then the calculator reconstructs the exact same state and final tax result.
- [ ] Given a shared URL with malformed, truncated, or incompatible parameters, when opened, then the app does not crash, displays a clear notice, and falls back safely to a clean state or existing draft.
- [ ] Given the "Copy summary" action, when activated, then the formatted summary is copied to the clipboard and accessible confirmation feedback is shown.
- [ ] Given the "Print / Save PDF" action, when the browser print preview opens, then interactive chrome and unneeded controls are hidden, amounts and step-by-step breakdown render cleanly without awkward page-break splits, and fiscal parameters plus the legal disclaimer are included.
- [ ] Given a simulation with many entries that could exceed safe browser URL length limits, when generating a shareable link, then the payload is compactly encoded or the user is clearly warned if it exceeds supported length.

## Edge Cases & Constraints
- If `navigator.clipboard` is unavailable or denied by browser permissions, provide a fallback mechanism allowing manual copy of the link or summary text.
- When viewing a simulation opened from a shared URL, display a clear banner indicating it is a shared simulation so the user does not confuse it with their own prior draft (with an option to return to their draft or keep/save the shared one).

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
