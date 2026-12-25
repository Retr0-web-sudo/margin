# Margin — Architecture Note

> Factual technical description of the demo and its refinement.

## System overview

```
React SPA / Tiptap
  | fetch /api/* (demo-user cookie)
  v
Vercel
  |-- Vite static build (dist/)
  |-- api/index.ts -> Express (server/app.ts)
                         |
                         v
                   Neon Postgres
```

The same Express application runs locally through `server/local.ts` and on Vercel through `api/index.ts`. Vite provides the local development proxy and SPA routes.

## Data model

The schema uses three tables:

- **users**: UUID primary key, name, unique email and creation timestamp.
- **documents**: UUID, owner foreign key, title, editor content as JSONB, creation and update timestamps.
- **document_access**: document/user foreign keys, role, grant timestamp and composite primary key.

The owner is implicit in the document's owner_id. Shared access is represented by the access table, allowing an idempotent grant through its composite key. Tiptap content is stored in its native document JSON format to round-trip supported formatting without an intermediate conversion.

## Simulated identity and access control

The application intentionally uses seeded, simulated accounts rather than real login. A cookie named margin_uid carries the selected user ID; it is HttpOnly and SameSite=Lax, but not a signed production session. New visitors default to the first seeded user. The account switcher can select any seeded identity. This demonstrates authorization rules, but is not a security boundary between real users.

Server behavior:

| Route | Owner | Shared editor | Unshared user |
|---|---|---|---|
| GET/PATCH /api/documents/:id | yes | yes | 403 |
| GET /api/documents/:id/people | yes | yes | 403 |
| POST /api/documents/:id/share | yes | 403 | 403 |
| GET /api/documents | owned + granted | owned + granted | excludes ungranted docs |

Every existing-document route checks the caller's resolved identity and relevant owner/grant relationship. Database queries use parameterized SQL. The six integration tests verify the demo permission matrix, idempotent grants and library filters.

## Editing and autosave

Tiptap v2 uses StarterKit, Underline and Placeholder. Toolbar controls reflect the editor's active formatting and available undo/redo operations.

The page schedules a content PATCH after 800 ms of inactivity. A serialized save queue permits only one content request at a time and drains newer pending edits after the current request. Failed content stays dirty with a visible Retry action; an in-app Back navigation waits for the pending save. Browser visibility changes and pagehide attempt best-effort flushing, with a beforeunload warning while unsaved. This is not a guarantee during browser closure or a database concurrency protocol. Two separate editors may still overwrite each other. Title changes are separate immediate PATCH requests, validated to 1–200 characters.

The Tiptap root document stores allowlisted paper, font family and font size attributes alongside editor content, using the same JSONB persistence path. A4, Letter and A5 select the continuous canvas and print size, not automatic pagination.

## Export

Plain text and Markdown serialization run in the browser; the editor's supported structure is converted to appropriate text and Markdown. Print / Save as PDF opens a printable document with the selected paper and font options. The browser's own print dialog produces the PDF; no dedicated PDF conversion service is used.

## Import

The browser reads a selected .txt or .md file as text. The server validates filename extension, text payload and UTF-8 byte size (1 MB), derives a title, creates editor paragraphs from lines and stores a document owned by the selected user. Markdown syntax is preserved as text rather than rendered into formatting. The browser validation provides feedback; server validation enforces the limit independently of it.

## Deployment

Vercel routes /api/* to the serverless Express function and non-API routes to the SPA. The server code uses ESM with explicit .js import extensions to satisfy runtime resolution. OpenCode logs record two deployment failures corrected by the ESM package declaration and explicit extensions, followed by a successful deployment and endpoint verification.

Neon supplies PostgreSQL through a serverless HTTP driver. Migrations and seed are standalone scripts. The production database secret is configured as an environment variable, not a source-code value.

## Limitations and technical follow-up

- Server-side ACLs are a demo under simulated authentication; genuine identity management and tenant isolation are not implemented.
- Realtime collaboration, conflict detection/version history, comments, deletion, and revocation UI are outside scope.
- Markdown import preserves syntax as text; DOCX and PDF import are not supported.
- A single editor serializes saves, but cross-tab version conflicts and durable offline recovery remain unsolved.
- API async rejection handling, malformed cookies, oversize JSON errors and no-store response headers strengthen demo boundaries without changing the database schema.

Possible next steps: authenticated sessions and tenant isolation, optimistic version checks, durable save recovery, access revocation and format conversion.
