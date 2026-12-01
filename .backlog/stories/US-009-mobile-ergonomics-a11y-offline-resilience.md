---
id: US-009
title: Mobile ergonomics, WCAG AA accessibility, metadata, and offline resilience
epic: Quality & Modern Frontend Experience
status: draft
priority: medium
depends_on: [US-006, US-007, US-008]
created_at: 2026-12-01
updated_at: 2026-12-01
---

# US-009: Mobile ergonomics, WCAG AA accessibility, metadata, and offline resilience

## User Story
As a user operating the calculator from a mobile phone, via keyboard/screen reader, or over an unreliable internet connection, I want an ergonomic, accessible, and resilient experience in all conditions, so that I can complete my ISLR simulation smoothly without friction, accessibility barriers, or interruptions.

## Scope
- **In scope:**
  - **Mobile ergonomics:** Compact sticky/accessible live summary bar on small viewports so the estimated tax remains visible while editing inputs, appropriate numeric virtual keyboards (`inputmode="decimal"` / `"numeric"`), and comfortable touch targets.
  - **Accessibility (WCAG 2.1 AA):** Full keyboard navigation with logical tab order and visible focus indicators, properly associated semantic labels, valid heading/landmark hierarchy, WCAG AA contrast in both light and dark themes, and restrained live-region announcements for validation errors and major state updates.
  - **Metadata & discoverability:** `lang="es-VE"` on the root document, descriptive page title, meta description, Open Graph tags for link previews, and favicon.
  - **Offline resilience & production quality:** Full offline usability once loaded (using manual or cached BCV rates) with a clear indicator when live rate refresh is unavailable, fast static load times, and zero console errors in the GitHub Pages production build.
- **Out of scope:**
  - Publishing native mobile apps to the App Store or Google Play.
  - Push notifications.

## Acceptance Criteria
- [ ] Given a user on a mobile viewport (≤ 640px) scrolling through income and deduction inputs, when they modify any amount, then a compact persistent summary immediately reflects the updated result (tax payable / balance in favor and recommended regime) with quick navigation to the full breakdown.
- [ ] Given a keyboard-only user (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`), when navigating the entire application (inputs, fiscal parameters, comparison, history, and share/export controls), then 100% of features are operable with visible focus and zero focus traps.
- [ ] Given an accessibility audit in both light and dark themes, when contrast, labels, ARIA roles, and landmarks are evaluated, then the app meets WCAG 2.1 Level AA with zero critical or serious violations.
- [ ] Given an offline browser (or blocked external rate requests) after initial page load, when the user enters `Bs` and `USD` values with manual or cached rates, then calculations, comparisons, local history, summary copying, and printing all work without errors or blocking overlays.
- [ ] Given the deployed GitHub Pages build, when inspecting document metadata, then `lang="es-VE"`, title, meta description, favicon, and valid Open Graph tags are present.

## Edge Cases & Constraints
- The mobile sticky summary bar must not obscure bottom action buttons or collide awkwardly with the virtual keyboard when an input is focused.
- `aria-live` announcements must avoid firing on every keystroke while typing numbers (debounce or announce only on meaningful events such as errors, regime changes, or save/copy confirmations).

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
