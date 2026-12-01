# ADR-003: Static GitHub Pages Deployment and GitHub Packages Registry Auth

- **Date:** 2026-12-01
- **Status:** Accepted
- **Related Stories:** US-001, US-008, US-009

## Context
The application must deploy automatically to GitHub Pages as 100% static assets and work without 404 errors both at root (`/`) and under a repository subpath (`/<repo>/`). Additionally, `@carlosreyesdev/ui` is hosted on GitHub Packages (`https://npm.pkg.github.com`), which requires registry authentication during `pnpm install` both locally and in GitHub Actions.

## Options Considered
1. **Vite relative base (`base: process.env.BASE_PATH ?? './'`) + single-route SPA + GitHub Pages Actions workflow (Selected):**
   - *Pros:* A single static build in `dist/` loads all JS, CSS, self-hosted fonts, and favicons cleanly at `/` and any `/<repo>/` subpath with zero 404s. No client-side path router avoids GitHub Pages 404 fallback hacks; shareable simulation links (US-008) will use URL query or hash parameters (`?s=...` or `#s=...`) which work identically at root and subpaths. GitHub Actions uses official `actions/upload-pages-artifact` + `actions/deploy-pages` and generates a transient `.npmrc` with `GITHUB_TOKEN` (`packages: read`).
   - *Cons:* Absolute root paths (e.g., `/favicon.svg`) must never be hardcoded in HTML/CSS/TS — all static asset references must be relative or imported via Vite.
2. **Hardcoded `base: '/islr/'` in Vite:**
   - *Pros:* Standard Vite recipe for project pages.
   - *Cons:* Breaks if deployed at a custom domain root (`/`) or under a renamed repository without rebuilding with a different env var.

## Decision
- Configure Vite with `base: process.env.BASE_PATH ?? './'` so relative paths work universally across root and `/<repo>/` deployments while still permitting an explicit `BASE_PATH` override if ever needed.
- Keep the app a single-route SPA (no `BrowserRouter` path segments); future URL sharing (US-008) will encode state in URL hash/query parameters.
- Add `.github/workflows/deploy.yml` deploying `dist/` to GitHub Pages on pushes to `main` and `workflow_dispatch`, granting `permissions: { contents: read, packages: read, pages: write, id-token: write }` and writing a transient `.npmrc` for `@carlosreyesdev:registry=https://npm.pkg.github.com` authenticated with `GITHUB_TOKEN`.
- Keep `.npmrc` out of git (add to `.gitignore`) and commit `.npmrc.example` documenting local GitHub Packages authentication (via user-level `~/.npmrc` or `NODE_AUTH_TOKEN`).

## Consequences
- No registry tokens are ever committed to the repository.
- Playwright E2E tests in US-001 can serve the exact same `dist/` output at both `/` and `/islr/` to verify zero 404s automatically.
- All icons/favicons/assets must use relative URLs (`./favicon.svg`) or Vite ES imports.
