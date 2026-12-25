# Margin — Submission Index

Candidate: John Kwami Lemawu Gomashie
Assessment: Ajaia AI-Native Full Stack Developer

> Candidate: confirm the deployed revision and complete the walkthrough and personal reflection before submitting.

## Deliverables

| Deliverable | Location/status |
|---|---|
| Source code | https://github.com/Retr0-web-sudo/margin |
| Live application | https://margin-delta-topaz.vercel.app |
| Setup and supported types | README.md |
| Architecture note | ARCHITECTURE.md |
| AI-workflow note | AI-WORKFLOW.md (candidate review and reflection required) |
| Submission index | SUBMISSION.md |
| Walkthrough video | VIDEO-URL.txt — replace placeholder with actual 3–5 minute accessible recording |
| Screenshots | screenshots/library.png and screenshots/editor.png |
| Design materials | design-kit/ — separate AI-assisted branding and interface-design workstream |
| Google Drive package | Candidate to confirm exact portal requirements and reviewer access |

## Reviewer quick start

1. Open the live URL. No login or payment is required to access the demo. The default simulated identity is Jordan Dale. Use an existing demo identity or optionally create a fictional demo account; neither is a private authenticated account.
2. Create a new document rather than overwriting the shared sample. Give it a recognizable non-sensitive title.
3. Add formatted text, wait for Saved, reload and confirm persistence.
4. Copy the document URL, open Share and grant Maya Chen editor access.
5. Switch to Maya in the sidebar, find the new document in Shared with me, edit it and wait for Saved. Switch back to Jordan and confirm the changes.
6. Switch to Alex Rivera. The document should be absent; opening the copied URL directly should show access denied.
7. Check import of a small .txt or .md and rejection of an unsupported file extension or oversized file.

All visitors can select the same simulated identities in the shared demonstration database. Do not enter sensitive information.

## Features in refined source

- Document creation, renaming, rich-text editing and persistence.
- Serialized debounced autosave with status and retry; Back waits for pending content. Browser-close flushing is best effort.
- Persistent document-wide font and paper settings; .txt/.md downloads and print/save PDF through the browser.
- .txt/.md imports with explicit supported-types hint and validation.
- Owner grants, role change/revocation, shared-editor read/write, read-only viewer and server-side ACL denial for unshared accounts.
- Document-wide comments, explicit persistent checkpoints, read-only preview and owner restore (saves recovery checkpoint). Polling-based presence indicators show recent activity, not simultaneous text editing.
- Simulated users, account switch and filtered document library.
- Responsive layouts and accessible interface elements, including focus-trapped share dialog and aria-live save status.
- Recorded OpenCode results: typecheck/build successful; six passing access-control integration tests; browser reload and cross-account editing; production API create/read/update, import and authorization checks.

These runs are reported in the OpenCode execution log; do not claim fresh personal verification until performed.

## Remaining scope limitations

- Real production authentication and isolation between real visitors.
- Reliable conflict detection and multi-tab/multiplayer concurrency.
- Additional import formats (.docx/.pdf) and parsing imported Markdown into formatting.
- Pagination and selection-level font changes; dedicated document conversion.
- Simultaneous text coediting, automatic continuous revisions, inline suggestions, document deletion, search and word count.

Refinement verification includes 35 targeted tests, eight real SQL/HTTP integration checks against an ephemeral database and mock browser feature flows; the original six DB tests were run against the baseline, not rerun using production data.

## Next development work

Technical opportunities include secure team/workspace authentication, optimistic version-aware saving, durable recovery, project-linked documents for a future Caedis Team integration, document conversion and pagination. These are potential follow-up features rather than unsupported claims about reviewer demand.

**Candidate review required:** John must set his own realistic priorities for another 2–4 hours, explain why they matter and identify actual scope compromises. Complete this section in his own words.

## Submission checks

- Confirm the production URL opens without a platform login.
- Run final checks and update any changed feature/test statements.
- Record and attach the real walkthrough link; verify reviewer access.
- Confirm Drive package and source visibility match the portal instructions.
- Do not upload raw execution logs, credential files or private database details. Use a separate disposable database for test runs.
