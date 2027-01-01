# Margin

A lightweight, Google Docs-inspired shared-document editor for creating, renaming, formatting, importing and sharing, discussing and checkpointing documents with seeded demo teammates. Documents persist in Postgres, with server-side authorization between simulated accounts.

- Live product: https://margin-delta-topaz.vercel.app
- Source: https://github.com/Retr0-web-sudo/margin

> Assessment demo. All simulated accounts are shared; use non-sensitive test content.

## Features

- Create and rename documents from the library or editor.
- Rich-text editing with bold, italic, underline, headings, lists and undo/redo.
- Debounced autosave (800 ms) with visible Saving, Saved and Not saved / Retry states. Saves are serialized within one editor, failed edits remain dirty, and leaving via Back waits for the queued save. Browser-close flushing remains best effort.
- Document-wide font family and size, continuous A4/Letter/A5 canvas, plain-text and Markdown downloads, and browser Print / Save as PDF.
- Persistent document content, with owner and shared-editor access enforced by the server.
- Import .txt and .md files with clear validation errors.
- Owner-only grants, role changes and revocation; shared editors can read/edit/comment/checkpoint, viewers can read only. Owner-only restoration of saved versions.
- Presence indicators poll every 15 seconds and show recent activity within 45 seconds, not simultaneous text editing.
- Document-wide discussion and explicit saved version checkpoints with read-only preview. Restore saves a recovery checkpoint before replacing current content.
- Owned, All and Shared with me library filters; simulated account switching and optional demo-account creation using a fictional display name, with synthetic email and a bounded 50-new-account limit. No real authentication.
- Empty/error states, keyboard-visible focus and a focus-trapped share dialog.
- Post-assessment engineering: content-version checks reject conflicting autosaves rather than silently replacing shared text. Recover a conflicting rich-text draft into a new owned copy, with its layout intact and without inheriting access grants. Search and sort authorized library documents; see live word and character counts.

## Supported file types

- **.txt**: plain text imported into paragraphs.
- **.md**: Markdown source imported as literal text; formatting syntax is not parsed into rich text.
- **Maximum size: 1 MB.** Other extensions, oversized files and malformed requests are rejected.

The supported types and limit are shown under the Import file control in the interface.

## Demo accounts

There is no production authentication. The server resolves the selected simulated user from an HttpOnly cookie, and the sidebar switches between three seeded accounts. All visitors can select the same accounts and use the same demo database; do not enter private data. Reviewers can either use the three seeded demo identities or choose **Create demo account** to create a fictional identity. This is not registration for a private account.

| Account | Email | Purpose |
|---|---|---|
| Jordan Dale | jordan@example.test | Default owner |
| Maya Chen | maya@example.test | Example collaborator |
| Alex Rivera | alex@example.test | Example unshared user |

Create a fresh document for each demonstration, rather than changing the shared sample.

## Stack

- Vite, React 18, TypeScript, Tiptap v2 and custom CSS.
- Express, deployed as a Vercel function.
- Neon Postgres, via its serverless HTTP driver.
- Vitest and Supertest access-control tests.
- Free-tier deployment; reviewers do not need paid software or setup to open the live app.

The design kit was created in a separate AI-assisted naming, branding and UI-design workstream. OpenCode implemented the application from that design guidance.

## Local setup

Prerequisites: Node.js 20+ and a Postgres database. A Neon development database can be used.

```bash
npm install
cp .env.example .env
# Set DATABASE_URL in .env to your own development database
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:5173. The web development server proxies API requests to port 3001. Never commit credentials or use the production database for local experiments.

## Scripts

| Command | Purpose |
|---|---|
| npm run dev | Run both web and API servers |
| npm run dev:web | Vite on port 5173 |
| npm run dev:api | Express on port 3001 |
| npm run build | Production frontend build in dist/ |
| npm run typecheck | TypeScript typecheck |
| npm test | Vitest integration suite |
| npm run db:migrate | Create database schema |
| npm run db:seed | Seed demo accounts and sample |

## Automated verification

`tests/access.test.ts` re-exercises the six original database integration workflows:

1. Owner creates a document.
2. An unshared user is denied read, edit and people-list access (403).
3. Owner shares with an editor; the editor reads and updates content, which the owner can reopen.
4. Re-sharing is idempotent.
5. Non-owners cannot grant access.
6. Account-specific library filters correctly include or exclude documents.

The baseline OpenCode run reported six passing database integration tests. The refinement adds four autosave queue tests, five file serialization tests, three API error-boundary tests, six presence/history tests and seventeen collaboration route/migration tests (35 earlier targeted database-free tests). An isolated ephemeral PostgreSQL-compatible test engine also exercised eight actual SQL/HTTP workflows, including upgrade from the original schema, migration repeat safety, viewer permissions, comment/checkpoint and restore behavior. The optional demo-account route adds three database-free tests and one actual isolated SQL/HTTP integration check. The original six database tests were recorded against the baseline, not rerun using production data.

The post-assessment suite now runs all tests locally with no external database credentials. `tests/access.test.ts` uses isolated in-memory PostgreSQL (PGlite) and the application's actual migrations, seed and HTTP routes. It re-exercises the six original access tests and verifies atomic competing writes, recovery copies, idempotent retries, restore version handoff, and malformed document rejection. It does not contact production or require a Neon subscription. `npm test`, `npm run typecheck`, and `npm run build` are the regression checks before a release. The December 25 submission history is unchanged.

## Deployment

Vercel serves the Vite build and rewrites API requests to `api/index.ts`. The Express function uses ESM with explicit .js import extensions for Vercel compatibility. Set DATABASE_URL in deployment environment settings; never store it in Git. Initialize schema and seed before serving a fresh instance. Production-only Vercel builds run the additive collaboration migration after building the frontend, using the existing database setting. Local and preview builds do not run it automatically; use `npm run db:migrate:collaboration` on an authorized development database. Failed migrations fail the production build. Do not roll back to the legacy editor-only server after viewer grants exist: the older server treats every shared account as an editor.

## Repository

```
api/index.ts        Vercel entry
server/             API, access control, database, seed and migrations
src/                React interface and editor
src/styles.css      Application styling
tests/              Integration tests
design-kit/         AI-assisted brand and interface references
screenshots/        Library and editor samples
```

## Additional features beyond the assignment’s stretch list

- Document-wide A4, Letter and A5 layouts, font families and text size persisted with content.
- Serialized autosave, visible progress, failed-save recovery, safe in-app Back navigation and best-effort browser shutdown handling.
- Plain text export alongside Markdown and browser print-to-PDF, responsive editorial design, keyboard focus and clear validation/error states.
- Revocable access and role changes, automatic recovery checkpoint before owner restore, explicit view-only mode.
- Optional fictional demo-account creation alongside ready-to-use seeded identities. Empty Shared with me state returns to All documents rather than suggesting creation of an owned document.

## Limitations

Production authentication, simultaneous coediting, automatic text merging, durable offline recovery, document deletion, inline suggestions, automatic revision history, full-text search, rich Markdown import, and .docx/.pdf import remain outside scope. The library search covers authorized document titles and owners; conflict recovery preserves two versions as separate documents rather than automatically merging text. Old clients must reload before submitting content after the protocol upgrade. Browser termination remains best-effort; copy or export an unsaved draft before closing. Presence is polling-based; history consists of explicit checkpoints, not continuous revision tracking. Paper selection controls the continuous writing canvas and print paper size, not pagination. Font controls are document-wide. PDF is produced by the browser print dialog, not a standalone converter. See ARCHITECTURE.md, AI-WORKFLOW.md and the historical SUBMISSION.md.
