# SUBMISSION.md - Margin

Candidate: John Kwami Lemawu Gomashie (gomashieprince222@gmail.com)
Assignment: Ajaia LLC - AI-Native Full Stack Developer

## What is included in this folder

| Deliverable | Location |
|---|---|
| Source code | This repository (also: https://github.com/Retr0-web-sudo/margin) |
| README with setup/run instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI-WORKFLOW.md` |
| This submission index | `SUBMISSION.md` |
| Live product URL | https://margin-delta-topaz.vercel.app |
| Walkthrough video URL | `VIDEO-URL.txt` (link inside) |
| Screenshots | `screenshots/library.png`, `screenshots/editor.png` |
| Design references provided with the brief | `design-kit/` |

## Reviewer quick start

1. Open https://margin-delta-topaz.vercel.app - no install, no payment, no setup.
2. You land as **Jordan Dale** (demo account, labeled in the sidebar).
3. Open "Project brief", type something, watch Saving -> Saved, reload: it persisted.
4. Click **Share**, pick **Maya Chen**, Grant access, Done.
5. Sidebar -> switch demo account -> **Maya Chen** -> "Shared with me" -> open the doc -> edit it.
6. Switch to **Alex Rivera** -> the document is absent from every filter; pasting its URL directly shows an access-denied screen.
7. **Import file** (sidebar): try a .txt/.md (works), a .pdf (clear rejection), or a file over 1 MB (clear rejection).

Test accounts (simulated, seeded): jordan@example.test / maya@example.test / alex@example.test - no passwords.

## What is working (verified)

- Create, inline rename, rich-text edit (bold, italic, underline, H1/H2, lists, undo/redo) with live toolbar state
- Debounced autosave with Saving/Saved/error-retry status, unload flush, stale-save guard; survives reload and account switches
- Persistence in Neon Postgres; formatting stored as editor JSON and restored exactly
- Import of .txt/.md with server-enforced allowlist and 1 MB limit; explicit errors for unsupported/oversize/malformed requests
- Sharing: owner-only grant, shared editor can read+edit, cannot re-share; Owned/Shared badges and filters
- Server-side access control: strangers get 403 on read, edit, and people-list (direct URL too)
- Seeded-account switcher clearly labeled as simulated
- Automated test: 6/6 passing (`npm test`), covering the owner/share/denied matrix
- Clean typecheck (`npm run typecheck`) and production build (`npm run build`)
- Live deployment verified end to end: auth, CRUD, content round-trip, 403 denial, share->editor read, all four import validation cases
- Responsive layout at 1440 and 390 widths; empty states, error screens, focus-trapped dialog, aria-live status

## What is incomplete (deliberate cuts)

- **Export** (md/pdf/docx/txt) and **import of .docx/.pdf** - not started; .txt/.md import only
- **Paper sizes and font family/size controls** - not started (default paper and serif document font only)
- **Real-time collaboration** - cut (single-writer model; cross-account persistence demonstrated instead)
- **Version history, comments, document deletion, search, word count** - cut
- **Markdown parsing on import** - .md imports as literal text, syntax characters preserved but not converted to formatting
- **Real authentication** - simulated seeded accounts, as permitted by the assignment

## What I would build next with another 2-4 hours

1. **Export + import conversions** (highest reviewer demand): .md/.txt export from the document JSON, .docx via the `docx` package, .pdf via jsPDF; .docx import via mammoth - all client-side, zero new services.
2. **Paper size selector** (A4/Letter/A5) driving both the on-screen sheet width and PDF page format; **font family and size controls** via a Tiptap text-style mark.
3. **Optimistic concurrency**: version column on documents so two tabs cannot silently overwrite each other.
4. **Markdown-aware import** (headings, bold, lists) with a small deterministic parser.
5. **Delete document** (owner-only) with a confirm step.

## Known issues / notes for reviewers

- The Vercel project's preview deployments may require Vercel authentication (account default); the **production URL above is public**.
- `npm test` and `npm run db:*` target the same Neon database the live site uses; tests clean up their own rows.
- The `screenshots/` folder was captured during live browser verification of this build.
