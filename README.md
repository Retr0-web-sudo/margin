# Margin

A lightweight, Google Docs-inspired collaborative document editor: create, rename, rich-text edit, autosave, import files, and share with seeded teammates - all backed by real persistence and server-side access control.

**Live URL:** https://margin-delta-topaz.vercel.app
**Source:** https://github.com/Retr0-web-sudo/margin

## What works

- Create a document, rename it inline (library kebab menu or editor header), edit content in the browser
- Rich text: bold, italic, underline, H1/H2 headings, bulleted and numbered lists, undo/redo
- Debounced autosave (800 ms) with visible status: Saving... / Saved / Not saved - Retry; edits are flushed on page unload
- Save survives full page reload and account switches (verified end to end in a browser and against the live API)
- File import: .txt and .md become new editable documents, with clear errors for unsupported types and oversized files
- Sharing: owner grants a seeded user editor access from the Share dialog; shared editors can edit but cannot re-share
- Owned vs Shared badges plus All / Owned by me / Shared with me filters
- Server-side access control on every document route: a user who was not shared with gets 403 on read, edit, and people-list, even with a direct URL
- Seeded demo accounts with a one-click switcher, clearly labeled "Demo account" / "Simulated demo accounts"
- Empty states, load-error screens (403/404), toasts, focus-trapped dialog, keyboard-visible focus rings

## Supported file types

Stated in the UI (sidebar, under "Import file") and here:

- **.txt** - imported as plain paragraphs
- **.md** - imported as plain text paragraphs (Markdown syntax characters are kept as text; heading/bold parsing is not applied)
- **Maximum size: 1 MB**
- Any other extension or oversize file is rejected with an explicit error message (e.g. "Only .txt and .md files are supported.", "File is too large. The limit is 1 MB.")

## Seeded demo accounts (simulated)

There is no real authentication. The server assigns an `margin_uid` httpOnly cookie; the sidebar switcher moves between three seeded users so reviewers can prove the sharing flows:

| Name | Email | Role in the demo |
|---|---|---|
| Jordan Dale | jordan@example.test | Default owner; owns "Project brief" |
| Maya Chen | maya@example.test | Share target: grant her access, then switch to her |
| Alex Rivera | alex@example.test | Never shared: direct URL/API access must be denied |

## Stack

- **Frontend:** Vite, React 18, TypeScript, Tiptap v2 editor, hand-written CSS from the provided design kit
- **Backend:** Express (TypeScript), deployed as a single Vercel serverless function
- **Database:** Neon Postgres (serverless HTTP driver), free tier
- **Tests:** Vitest + Supertest against the real database
- **Deployment:** Vercel (frontend + API) - no paid dependencies anywhere

## Local setup

Prerequisites: Node.js 20+ and a Postgres database (Neon free tier recommended).

```bash
npm install
cp .env.example .env        # then paste your DATABASE_URL
npm run db:migrate          # create tables
npm run db:seed             # 3 demo users + sample document
npm run dev                 # API on :3001, web on :5173 (proxied)
```

Open http://localhost:5173. Individual processes: `npm run dev:api`, `npm run dev:web`.

`.env.example` documents the only required variable:

```
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API + web together (concurrently) |
| `npm run dev:api` | Express API on port 3001 |
| `npm run dev:web` | Vite dev server on 5173, proxies /api to 3001 |
| `npm run build` | Production build to `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest suite |
| `npm run db:migrate` | Apply schema |
| `npm run db:seed` | Seed demo users and sample document |

## Automated test

`npm test` runs `tests/access.test.ts` (6 tests) against the real database, covering the core proof the assignment asks for:

1. Owner creates a document
2. A third user who was not shared with is denied (GET, PATCH, and people-list all return 403)
3. After the owner shares, the collaborator can read and write rich-text content, and the owner sees it
4. Re-sharing the same user is idempotent (no duplicate rows)
5. A non-owner cannot grant access
6. Library filters show the document only under the right accounts

## Deployment notes

- `vercel.json` rewrites `/api/*` to the Express function and falls back to `index.html` for SPA routes
- The server runs as ESM (`"type": "module"`); relative imports use explicit `.js` extensions so Vercel's Node runtime can resolve them
- `DATABASE_URL` is set as a Vercel environment variable (production); it is never committed
- Migration/seed run locally against the same Neon database the live site uses

## Repository layout

```
api/index.ts        Vercel function entry -> Express app
server/             Express app, routes, access control, db, migrate, seed
src/                React app: Library, EditorPage, Editor (Tiptap), ShareDialog, Sidebar
src/styles.css      Design system built on design-kit/tokens.css
tests/              Vitest + Supertest access-control suite
design-kit/         Provided design references (DESIGN.md, tokens, screens)
screenshots/        Library and editor screenshots
```

## Limitations

Real-time collaboration, version history, comments, document deletion, export, and paper-size/font controls are intentionally out of scope for the timebox. See `SUBMISSION.md` for the full working / incomplete / next breakdown, `ARCHITECTURE.md` for design decisions, and `AI-WORKFLOW.md` for how AI was used.
