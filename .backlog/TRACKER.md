# Issue Tracker Configuration

> Standing rule for `backlog`, `refine`, `implement`, and `verify` skills in this project.

- **Tracker:** Local Markdown (`.backlog/`)
- **Target:** `.backlog/stories/` and `.backlog/BOARD.md` in the repository root
- **Access Method:** Local Markdown files managed via repository read/write tools
- **Status Mapping:**
  - `draft` -> `draft` (frontmatter `status: draft`)
  - `refined` -> `refined` (frontmatter `status: refined`)
  - `in-progress` -> `in-progress` (frontmatter `status: in-progress`)
  - `in-review` -> `in-review` (frontmatter `status: in-review`)
  - `done` -> `done` (frontmatter `status: done`)
  - `blocked` -> `blocked` (frontmatter `status: blocked`)
- **Notes / Conventions:**
  - Sequential story numbering: `US-XXX` (`US-001`, `US-002`, ...).
  - Backlog artifacts, technical documentation, source code, and commits are written in English; the end-user UI copy targets Venezuelan Spanish (`es-VE`).
  - Keep `.backlog/BOARD.md` synchronized whenever any story status changes.
