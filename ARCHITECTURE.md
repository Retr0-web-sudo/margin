# Margin - Architecture Note

## What I prioritized, and why

The assignment rewards a coherent product slice over breadth. My priority order:

1. **The editing loop must be trustworthy.** Create -> edit -> autosave -> reopen is the product. Everything else is secondary, so it got the deepest verification (browser end-to-end plus live API checks).
2. **Access control must be real, not cosmetic.** Sharing is only impressive if denial is enforced on the server. Every document route re-checks ownership/access; the test suite proves the 403s.
3. **Deployment must be reviewable with zero setup.** Reviewers click a URL, no install, no payment: Vercel + Neon free tiers only.
4. **Honest scope cuts.** Real-time collaboration, version history, comments, and export were cut deliberately (see below) rather than half-built.

## System overview

```
Browser (React SPA, Tiptap editor)
   |  fetch /api/*  (margin_uid httpOnly cookie)
Vercel
   |- static: dist/ (Vite build, SPA fallback in vercel.json)
   `- function: api/index.ts -> Express app (server/app.ts)
          |
     Neon Postgres (HTTP driver, no connection pool to manage)
```

One repo, one Express app: it runs locally (`server/local.ts`, port 3001) and on Vercel (`api/index.ts`) with zero code differences.

## Data model

Three tables (created by `server/migrate.ts`, idempotent):

- **users** - `id uuid pk, name, email unique`. Seeded with three demo users.
- **documents** - `id uuid pk, owner_id fk -> users, title text, content jsonb, created_at, updated_at`.
  `content` stores the Tiptap document JSON, so formatting round-trips exactly (bold/underline/headings survive save/reopen). Default content is an empty doc.
- **document_access** - `document_id fk, user_id fk, role text, granted_at, pk(document_id, user_id)`.
  Only *shared* grants live here; the owner is implicit via `documents.owner_id`. The composite key makes re-sharing naturally idempotent (upsert).

Why Postgres jsonb for content: the editor's native format is JSON; storing it directly avoids a lossy serialization layer, and jsonb keeps the door open for server-side queries later.

## Session model (simulated auth)

The assignment explicitly allows seeded/mocked auth. Design:

- `margin_uid` httpOnly, SameSite=Lax cookie holds a user id. No password, no token signing - documented as simulated everywhere it appears in the UI.
- `GET /api/auth/me` auto-defaults to the first seeded user so the app works on first visit.
- `POST /api/auth/switch` swaps the cookie; the sidebar switcher calls it. This is what makes the sharing demo (switch to Maya, see shared doc; switch to Alex, see nothing) possible in one browser.
- `requireUser` middleware guards every document route.

## Access control rules

Enforced in `server/app.ts` on every request, never trusted to the client:

| Route | Owner | Shared editor | Stranger |
|---|---|---|---|
| GET/PATCH `/api/documents/:id` | yes | yes | 403 |
| GET `.../people` | yes | 403 | 403 |
| POST `.../share` | yes | 403 | 403 |
| Library list | own + shared | own + shared | excludes others' docs |

`tests/access.test.ts` walks this matrix against the real database.

## Autosave design

- Debounce 800 ms after the last keystroke, then PATCH `{content}`.
- A monotonically increasing edit counter guards against stale responses: an in-flight save that returns after newer edits never downgrades the status to "Saved".
- Status is `aria-live` announced: Saving... / Saved / Not saved - Retry (retry re-sends the last payload).
- `navigator.sendBeacon`-style flush on unmount (`keepalive: true`) so navigating away mid-debounce does not lose text.
- Title renames are separate, immediate PATCHes with their own inline validation (empty/too-long titles rejected client- and server-side).

## Editor

Tiptap v2 (pinned; v3 would have forced a Tailwind-based component kit that conflicts with the design kit's custom CSS). StarterKit + Underline + Placeholder. Toolbar controls reflect live editor state (`aria-pressed`, disabled undo/redo) via a `useEditorState`-style subscription.

## Import pipeline

Client reads the file (immediate UX), server validates authoritatively:

1. Client checks extension + size before uploading, shows a toast on rejection.
2. `POST /api/import` re-validates: allowlist `.txt/.md`, `Buffer.byteLength <= 1 MB`, then splits lines into paragraphs and inserts a document owned by the caller.
3. Title derives from the filename.

Double validation is deliberate: the client check is UX, the server check is the guarantee (a direct API call cannot bypass it - proven in live testing).

## Deployment decisions

- **Vercel rewrites** (`vercel.json`): `/api/*` -> the Express function; everything else -> `index.html` for client routing.
- **ESM on Vercel:** the function is plain ESM (`"type": "module"`), so every relative server import carries an explicit `.js` extension. Without this, Vercel's runtime fails with `ERR_MODULE_NOT_FOUND`; without `type: module`, with `SyntaxError: Cannot use import statement outside a module`. Both were hit and fixed during deployment (see AI-WORKFLOW.md).
- **Neon over HTTP** (`@neondatabase/serverless`): no pooling config, works from both local tsx and serverless functions, free tier.
- Migrations are a plain idempotent SQL script (no ORM) - right-sized for three tables.

## Deliberate scope cuts

- **Real-time collaboration** (websocket sync, presence): highest complexity, explicitly cut. The account switcher demonstrates shared state instead.
- **Version history / comments / export**: cut as assignment stretch, not core.
- **Document deletion, search, word count**: cut; the kebab menu ships rename only.
- **Markdown parsing on import**: .md files import as literal text (documented in README) rather than a best-effort parser that could mangle content.

## What I would change with more time

1. Export (md/pdf) and font/paper controls - the most-requested next feature.
2. Proper auth (passwords or OAuth) replacing the simulated switcher.
3. Optimistic concurrency (version column) so two tabs cannot silently overwrite each other.
