# AI Workflow Note

## Which AI tools I used

- **OpenCode** (an AI coding agent harness) was the primary tool: a single agent session that read the assignment and design kit, wrote essentially all code, ran commands, and drove a real browser. I (John) directed priorities and made the calls listed under "what I changed or rejected."
- **Playwright browser automation** (via the agent's MCP tools) for end-to-end verification in a real browser.
- **Vercel CLI and Neon** for deployment and database operations, invoked by the agent under my direction.
- No parallel subagents, no other AI services. The model behind OpenCode: MiMo-V2.6-Flash.

## Where AI materially sped up the work

- **Full-stack scaffold in one pass:** Express API (11 routes, access control, migrations, seed), React app (library, editor, share dialog), test suite, and Vite/Vercel config were written as a coherent whole in minutes rather than hours.
- **Deployment debugging:** when the live API crashed, the agent pulled Vercel function logs and pinpointed the exact causes (`type: module` missing, then ESM's requirement for explicit `.js` import extensions) instead of me guessing.
- **Browser E2E verification:** the agent drove the actual UI - typed into the editor, watched autosave flip Saving -> Saved, reloaded to prove persistence, granted share access, switched demo accounts, and confirmed cross-account visibility - producing evidence, not claims.
- **Test authoring:** the 6-test access matrix (owner / shared editor / stranger, idempotent re-share, non-owner share denial, per-account filters) was generated complete and passing against the real database.

## What AI produced that I changed or rejected

1. **Rejected a component library:** the agent suggested `@tiptap-ui-components`. I rejected it because it targets Tiptap v3 + Tailwind, while this project uses Tiptap v2 + the design kit's custom CSS; a hand-built ~6-control toolbar was the faster, cleaner fit.
2. **Sequencing was my call, not the agent's:** under time pressure I directed it to stop polishing visuals - write the CSS, immediately run typecheck/build/tests, treat the three-user owner/share/denied test as the most important proof, and get a working deployed build before starting docs or the walkthrough.
3. **Deployment assumptions were wrong twice and fixed:** the agent's first server layout assumed a CommonJS-compatible function, then extensionless imports; both failed only in production. Fixed with `"type": "module"` and explicit `.js` extensions on all server imports, verified by redeploying.
4. **The agent introduced real bugs that it then found and fixed:** a shell transport corrupted non-ASCII characters (curly quotes, ellipses) into replacement characters across 6 files - caught by a full-project encoding audit script; and a relative-time formatter showed "Just now" for everything dated today - caught by visual inspection during browser testing.
5. **A broken seed guard:** an ESM rewrite of the seed script's entry check had a double-escaped regex that would have silently skipped seeding; caught by re-running `npm run db:seed` and reading its output before trusting it.
6. **Tech-stack choices I accepted:** Tiptap v2 pinned + React 18 for known-good API compatibility, Neon serverless HTTP driver to avoid pool management, and simulated seeded auth (explicitly permitted by the assignment).

## How I verified correctness, UX quality, and reliability

Every claim below is backed by command output or browser/API evidence from this session:

- **Type safety:** `npm run typecheck` (tsc --noEmit) clean after every change batch.
- **Automated tests:** `npm test` - 6/6 pass against the real Neon database, covering the owner/share/denied matrix including403s on read, edit, and people-list for strangers.
- **Production build:** `npm run build` succeeds (Vite, ~500 kB JS / ~19 kB CSS).
- **Browser end-to-end (local):** create document, type, autosave status transitions, full reload persists content, toolbar state (heading/B/I/U) reflects selection, share dialog grants Maya access with success status, account switch to Maya shows the shared doc, her edit is visible when switching back to Jordan.
- **Live API end-to-end (production URL):** health, session, list, create, read, patch, content round-trip through Neon, stranger gets 403, share then Maya reads with role=editor, import validation (valid .md -> 201; .pdf -> 400 with message; 1.5 MB -> 400 with 1 MB message; malformed -> 400).
- **Database hygiene:** SQL audits after tests and manual runs confirmed no stray rows; test documents were deleted.
- **Encoding audit:** scripted scan of every source file for replacement characters after discovering transport corruption.
- **Visual review:** screenshots of library and editor compared against the design kit's reference screens (see `screenshots/`).

## Honest limits of this workflow

- The agent wrote most lines of code; my judgment went into scope cuts, the rejected component library, sequencing under the timebox, and deciding what evidence was sufficient to call a flow "done."
- Real-time collaboration and export were cut rather than AI-attempted halfway - the assignment rewards deliberate scope decisions over partial breadth.
