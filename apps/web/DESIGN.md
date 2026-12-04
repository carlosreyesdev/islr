# Design System — Modern Fiscal Ledger (_Folio Fiscal Moderno_)

## Visual Direction

An authoritative, calm financial ledger aesthetic tailored to Venezuelan fiscal calculation: mineral-emerald tinted archival surfaces in light mode, deep ink-charcoal in dark mode, high-contrast tabular numerals, and strict visual restraint.

## Typography

- **UI & Headings**: `IBM Plex Sans` (self-hosted variable WOFF2, weights 400–700). Headings use `text-balance`; body copy uses `text-pretty`. Minimum text size is `12px` (`text-xs`).
- **Monetary & Legal Numerals**: `IBM Plex Mono` (self-hosted WOFF2, weights 400–700) with `font-variant-numeric: tabular-nums` and non-breaking spaces (`Bs.\u00A0`, `$\u00A0`, `\u00A0UT`).

## Color Tokens (`apps/web/src/styles/app.css`)

- **Light**: `--surface: #f2f5f4`, `--surface-elevated: #ffffff`, `--surface-muted: #e6ecea`, `--surface-subtle: #f6f9f8`, `--ink: #111b19`, `--ink-muted: #465753`, `--border: #d2dedb`, `--border-strong: #7b908b`, `--accent: #0e4a3b`, `--accent-ink: #f8faf9`, `--payable: #9a3412`, `--credit: #0b5d44`.
- **Dark**: `--surface: #0c1013`, `--surface-elevated: #141a1f`, `--surface-muted: #1c242b`, `--surface-subtle: #171e24`, `--ink: #f3f1eb`, `--ink-muted: #a1a9af`, `--border: #28323b`, `--border-strong: #61707c`, `--accent: #34b38a`, `--accent-ink: #071b14`, `--payable: #fdb47b`, `--credit: #6ee7b7`.

## Layout & Elevation

- **Desktop (`lg:`, `max-w-6xl`)**: Asymmetric 2-column CSS Grid (`1.22fr / 0.95fr`) with input and optimization controls on the left and a sticky live fiscal summary + breakdown on the right.
- **Mobile (`< lg`)**: Single-column progressive flow with single-row header toolbar and sticky bottom live-outcome dock when scrolled past the summary card.
- **Elevation**: Border-first cards (`rounded-2xl`, `16px` radius) with shadows reserved strictly for floating overlays (`Dialog`, `Drawer`, `Popover`, `Toast`). No nested cards, no kickers above headings, no one-sided accent bars.

## Component Primitives (`@ui-sdk/react`)

Every interactive control uses `@ui-sdk/react` primitives (`Button`, `Input`, `NumberInput`, `SegmentedControl`, `Switch`, `Tabs`, `Collapsible`, `Dialog`, `AlertDialog`, `Drawer`, `Popover`, `Meter`, `Toast`, `Toolbar`) with explicit accessible names, state-driven `data-*` styling, smooth `data-starting-style`/`data-ending-style` motion honoring `prefers-reduced-motion`, and automated `createAgent` test coverage.
