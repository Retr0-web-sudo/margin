# Margin

A lightweight, Google Docs-inspired shared-document editor for creating, renaming, formatting, importing and sharing documents with seeded demo teammates. Documents persist in Postgres, with server-side authorization between simulated accounts.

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
- Owner-only sharing with seeded demo teammates; shared editors can read and edit, but cannot grant access.
- Owned, All and Shared with me library filters; simulated account switching.
- Empty/error states, keyboard-visible focus and a focus-trapped share dialog.

## Supported file types

- **.txt**: plain text imported into paragraphs.
- **.md**: Markdown source imported as literal text; formatting syntax is not parsed into rich text.
- **Maximum size: 1 MB.** Other extensions, oversized files and malformed requests are rejected.

The supported types and limit are shown under the Import file control in the interface.

## Demo accounts

There is no production authentication. The server resolves the selected simulated user from an HttpOnly cookie, and the sidebar switches between three seeded accounts. All visitors can select the same accounts and use the same demo database; do not enter private data.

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

`tests/access.test.ts` contains six integration tests against the configured database:

1. Owner creates a document.
2. An unshared user is denied read, edit and people-list access (403).
3. Owner shares with an editor; the editor reads and updates content, which the owner can reopen.
4. Re-sharing is idempotent.
5. Non-owners cannot grant access.
6. Account-specific library filters correctly include or exclude documents.

The baseline OpenCode run reported six passing database integration tests. The refinement adds three autosave queue tests, five file serialization tests, and three API error-boundary tests, which require no database. Run the six database tests with a separate development database; they create and clean up test data.

## Deployment

Vercel serves the Vite build and rewrites API requests to `api/index.ts`. The Express function uses ESM with explicit .js import extensions for Vercel compatibility. Set DATABASE_URL in deployment environment settings; never store it in Git. The database schema and seeded data must be initialized before the service is usable.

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

## Limitations

Production authentication, real-time collaboration, cross-tab conflict resolution, deletion, comments, version history, search, word count, rich Markdown import, and .docx/.pdf import are outside scope. Paper selection controls the continuous writing canvas and print paper size, not pagination. Font controls are document-wide. PDF is produced by the browser print dialog, not a standalone converter. See ARCHITECTURE.md, AI-WORKFLOW.md and SUBMISSION.md.
