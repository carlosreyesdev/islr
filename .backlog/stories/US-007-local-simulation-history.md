---
id: US-007
title: Local simulation history and browser draft persistence
epic: Productivity, Persistence & Portability
status: draft
priority: medium
depends_on: [US-005]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-007: Local simulation history and browser draft persistence

## User Story
As a taxpayer or accountant comparing multiple tax scenarios, I want my active work to auto-save in the browser and be able to save, name, reload, duplicate, and delete simulations in a local history, so that I never lose progress on page refresh and can easily compare scenarios without creating an account.

## Scope
- **In scope:**
  - Automatic local persistence of the active working draft in `localStorage` so reloading or reopening the tab restores the user's state.
  - "New simulation / Clear" action (with confirmation when data exists) to reset the active draft cleanly.
  - Save current simulation to local history with a custom name (or sensible default including fiscal year and timestamp), capturing full state: income entries, itemized deductions, rebates, withholdings, selected regime, BCV rates used, and fiscal parameters.
  - History panel/list displaying each saved simulation's name, save date, fiscal year, total income, and final result (tax payable or balance in favor).
  - Per-item actions: load into calculator, rename, duplicate, and delete (with confirmation or undo).
- **Out of scope:**
  - Cloud sync or user accounts.
  - Bulk JSON/CSV file import/export (candidate for future iterations).

## Acceptance Criteria
- [ ] Given a user who entered data into the calculator, when they reload the page or reopen the tab in the same browser, then their full working draft is restored accurately.
- [ ] Given an active simulation, when the user triggers "Save simulation" with a custom name (or accepts the default), then the simulation appears in the local history with its summary and timestamp.
- [ ] Given a saved simulation in history, when the user loads it, then all calculator inputs, entries, exchange rates, and fiscal parameters are restored to that snapshot and produce the exact same calculation result.
- [ ] Given a saved simulation, when the user duplicates, renames, or deletes it, then the change updates the UI immediately and persists across page reloads.
- [ ] Given a user triggering "New simulation / Clear", when they confirm, then the active draft resets to a clean state without deleting saved simulations from history.

## Edge Cases & Constraints
- Persisted payloads must include a `schemaVersion` field to safely handle future schema migrations without crashing on older stored snapshots.
- If `localStorage` is disabled, full (`QuotaExceededError`), or contains corrupted JSON, the app must recover gracefully with a clear notice instead of failing to boot.
- Include a brief privacy note in the history panel clarifying that all data is stored locally in the user's browser and never sent to a custom backend.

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
