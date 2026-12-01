# Product Backlog Board — Venezuela ISLR Calculator

> Tracker: Local Markdown (`.backlog/TRACKER.md`)  
> Last updated: 2026-12-01

## Status Summary

- **draft:** 4
- **refined:** 1
- **in-progress:** 0
- **in-review:** 0
- **done:** 5
- **blocked:** 0

## Story Board

### Draft

| ID | Title | Epic | Priority | Dependencies | File |
| --- | --- | --- | --- | --- | --- |
| US-007 | Local simulation history and browser draft persistence | Productivity, Persistence & Portability | medium | US-005 | `.backlog/stories/US-007-local-simulation-history.md` |
| US-008 | Share simulation via URL, copy summary, and print/export PDF | Productivity, Persistence & Portability | medium | US-006 | `.backlog/stories/US-008-share-copy-and-print-pdf.md` |
| US-009 | Mobile ergonomics, WCAG AA accessibility, metadata, and offline resilience | Quality & Modern Frontend Experience | medium | US-006, US-007, US-008 | `.backlog/stories/US-009-mobile-ergonomics-a11y-offline-resilience.md` |
| US-010 | End-to-end UX/UI visual polish, information architecture, and form-heavy flow refinement | Quality & Modern Frontend Experience | high | US-009 | `.backlog/stories/US-010-ui-ux-polish-information-architecture-form-flows.md` |

### Refined

| ID | Title | Epic | Priority | Dependencies | File |
| --- | --- | --- | --- | --- | --- |
| US-006 | Step-by-step calculation breakdown, Tarifa N° 1 bracket view, and effective tax rate | Reactive Annual Tax Calculation | medium | US-004 | `.backlog/stories/US-006-step-by-step-breakdown-and-brackets.md` |

### In Progress
_None._

### In Review
_None._

### Done

| ID | Title | Epic | Priority | Dependencies | File |
| --- | --- | --- | --- | --- | --- |
| US-001 | Base app shell with `@carlosreyesdev/ui`, light/dark theme, and GitHub Pages deployment | App Foundation & Deployment | high | — | `.backlog/stories/US-001-app-shell-design-system-gh-pages.md` |
| US-002 | Configurable fiscal year parameters | Tax Engine & BCV Conversion | high | US-001 | `.backlog/stories/US-002-configurable-fiscal-parameters.md` |
| US-003 | Income entry in Bs and USD with date-based BCV exchange rate conversion | Tax Engine & BCV Conversion | high | US-002 | `.backlog/stories/US-003-income-entry-bs-usd-bcv-rate.md` |
| US-004 | Reactive ISLR calculation (Tarifa N° 1) with single deduction, rebates, and withholdings | Reactive Annual Tax Calculation | high | US-003 | `.backlog/stories/US-004-reactive-islr-tarifa-1-calculation.md` |
| US-005 | Itemized deductions (Desgravamen Detallado) and automatic Single vs. Itemized comparison | Reactive Annual Tax Calculation | high | US-004 | `.backlog/stories/US-005-itemized-deductions-and-comparison.md` |

### Blocked
_None._
