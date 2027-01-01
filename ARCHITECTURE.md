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

The core schema uses three tables:

- **users**: UUID primary key, name, unique email and creation timestamp.
- **documents**: UUID, owner foreign key, title, editor content as JSONB, creation and update timestamps.
- **document_access**: document/user foreign keys, role, grant timestamp and composite primary key.

The owner is implicit in the document's owner_id. Shared access is represented by the access table, allowing an idempotent grant through its composite key. Tiptap content is stored in its native document JSON format to round-trip supported formatting without an intermediate conversion. The additive collaboration upgrade adds document_presence (last_seen_at), document_comments (author/body/created_at), and document_versions (immutable checkpoint title/content/editor/created_at). All are document-scoped and reference existing users and documents.

## Simulated identity and access control

The application intentionally uses seeded, simulated accounts rather than real login. A cookie named margin_uid carries the selected user ID; it is HttpOnly and SameSite=Lax, but not a signed production session. New visitors default to the first seeded user. The account switcher can select demo identities. Optional account creation accepts a fictional display name, generates an example.test email, inserts the synthetic user under an atomic cap, and selects its identity via the same demo cookie. No password or real email is accepted; this is not production authentication. This demonstrates authorization rules, but is not a security boundary between real users.

Server behavior:

| Route/action | Owner | Editor | Viewer | Unshared |
|---|---|---|---|---|
| Read document, people, comments, checkpoints | Yes | Yes | Yes | 403 |
| Edit content/title | Yes | Yes | 403 | 403 |
| Post comment, save checkpoint | Yes | Yes | 403 | 403 |
| Presence read/heartbeat | Yes | Yes | Yes | 403 |
| Grant/change/revoke access | Yes | 403 | 403 | 403 |
| Restore a checkpoint | Yes | 403 | 403 | 403 |
| Document library | Owned/granted | Owned/granted | Owned/granted | Ungranted excluded |

Every existing-document route checks the caller's resolved identity and relevant owner/grant relationship. Database queries use parameterized SQL. The original six integration tests covered owner/editor/outsider rules, idempotent grants and library filters. The new regression tests extend this matrix to viewers, role mutation/revocation and collaboration routes.

## Editing and autosave

Tiptap v2 uses StarterKit, Underline and Placeholder. Toolbar controls reflect the editor's active formatting and available undo/redo operations.

The page schedules a content PATCH after 800 ms of inactivity. A serialized save queue permits only one content request at a time and drains newer pending edits after the current request. Failed content stays dirty with a visible Retry action; an in-app Back navigation waits for the pending save. Browser visibility changes and pagehide attempt best-effort flushing, with a beforeunload warning while unsaved. After the assessment, the server returns a fingerprint of the persisted JSONB content and requires it on each content PATCH. The SQL UPDATE atomically compares the expected fingerprint with the stored content and rechecks permissions. A same-content replay is safe after a lost response; a distinct stale snapshot receives HTTP 409, stays dirty, and can be recovered as a new owned document without modifying the original. Missing content tokens receive HTTP 428. No new database column or migration is required. This is optimistic conflict detection, not simultaneous coediting or automatic merging. The fingerprint is not an authentication credential. Title changes are separate immediate PATCH requests, validated to 1–200 characters; they do not advance the content version. Title edits alone remain last-write-wins.

The Tiptap root document stores allowlisted paper, font family and font size attributes alongside editor content, using the same JSONB persistence path. A4, Letter and A5 select the continuous canvas and print size, not automatic pagination.

## Export

Plain text and Markdown serialization run in the browser; the editor's supported structure is converted to appropriate text and Markdown. Print / Save as PDF opens a printable document with the selected paper and font options. The browser's own print dialog produces the PDF; no dedicated PDF conversion service is used.

## Collaboration enhancements

Presence uses a 15-second heartbeat while visible and a 45-second expiry window; the server checks current access. It does not provide CRDTs, simultaneous text updates, or cursor synchronization. Comments are document-wide, plain text (1–2000 characters); no anchored selections or suggestion mode. Owners and editors create explicit checkpoints from the server's persisted document; the UI flushes current edits first. Owner restore runs atomically, locking the row, recording the previous state as a recovery checkpoint, then replacing title/content and returning the restored content fingerprint. The viewer role is enforced in the client and server. Revocation and role downgrades are server checked; edit SQL includes permission conditions. Stale content after a distinct restore is rejected by the same optimistic version protocol. The owner can explicitly restore a prior version, with the recovery checkpoint as safeguard.

## Import

The browser reads a selected .txt or .md file as text. The server validates filename extension, text payload and UTF-8 byte size (1 MB), derives a title, creates editor paragraphs from lines and stores a document owned by the selected user. Markdown syntax is preserved as text rather than rendered into formatting. The browser validation provides feedback; server validation enforces the limit independently of it.

## Deployment

Vercel routes /api/* to the serverless Express function and non-API routes to the SPA. The server code uses ESM with explicit .js import extensions to satisfy runtime resolution. OpenCode logs record two deployment failures corrected by the ESM package declaration and explicit extensions, followed by a successful deployment and endpoint verification.

Neon supplies PostgreSQL through a serverless HTTP driver. Migrations and seed are standalone scripts. The production database secret is configured as an environment variable, not a source-code value. The collaboration migration is additive and transactional with an advisory lock; production Vercel builds execute it after the frontend build, and abort if it fails. The old editor-only server must not be restored after viewer access has been granted, because it did not differentiate viewer and editor.

## Limitations and technical follow-up

- Server-side ACLs are a demo under simulated authentication; genuine identity management and tenant isolation are not implemented.
- Simultaneous coediting, automatic conflict merging, continuous automatic revisions, inline suggestions, and document deletion are outside scope. Explicit checkpoints, document-wide comments and conflict detection/recovery copies are implemented.
- Markdown import preserves syntax as text; DOCX and PDF import are not supported.
- A single editor serializes saves. A content-version mismatch between tabs or collaborators preserves the dirty draft until a separate copy is saved; browser termination remains best-effort and durable offline recovery is not implemented.
- API async rejection handling, malformed cookies, oversize JSON errors and no-store response headers strengthen demo boundaries without changing the database schema.

Possible next steps: authenticated team/workspace identities and tenant isolation, optimistic version checks, durable save recovery, document-to-project links (Caedis Team concept), and format conversion.
