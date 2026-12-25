# MARGIN — Product & UI handoff
**Make room for good work.**  
Working prototype name, not a registered or clearance-checked brand. A focused shared-document workspace for Ajaia's engineering assessment. Design by AI at John's direction; engineering and verification decisions remain John's. No fictitious implementation claims.

## 01 · Intent
One workspace, no marketing interstitial. A quiet editorial interface that puts thinking on the page, makes collaboration legible, and keeps the infrastructure visible without making it distracting. The reviewer should reach the editor within one click and prove sharing in under 40 seconds. Design should support the full working slice before polish.

**Principles**: content first; one primary action per view; accessible controls; clear ownership; transparent persistence; no false realtime indicators. Motion follows action, not decoration. Use 120–180ms ease-out transitions on popovers, no elaborate entrance sequence; respect reduced motion.

## 02 · Identity & tokens
- Symbol: a pair of offset brackets enclosing a small page / line, implying room in the margins. Use `margin-mark.svg` at 24–32px, no effects.
- Wordmark: `Margin` set 20px, weight 650, tracking −.04em. Avoid shouting with all-caps. Brand subline optional in library empty state only.
- Typeface: Inter or system `ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif`. Editor content: Georgia/Charter serif, 16–17px/1.65; heading 1 at 34px/1.18, H2 25px/1.3, heading 3 20px; optional sans if typography control already exists. Do not download paid fonts.
- Color tokens (use `tokens.css`): shell #F6F7F9, surface #FFFFFF, paper #FFFFFF, ink #172335, secondary #536276, borders #DCE2E8, faint #EEF2F6, accent #304C9F, accent hover #263E83, selected #E8EDFA, success #25684B, error #A42A36. Use real text labels for states, never color alone.
- 4/8px spacing grid; sidebar 244px desktop; main content 24–32px padding; header height 64px; toolbar height 48px; controls at least 36px, touch targets 44px; panel corners 10px; controls 7px; hairline borders, restrained 0 4px 24px shadow only on popovers/paper. Focus ring 2px accent with 2px offset.
- Icons: coherent line icon set e.g. existing Lucide; stroke 1.75px. All icon-only controls have accessible names and tooltips. No gratuitous gradients, neon, glassmorphism, fabricated online states, hero gradients, or banners.

## 03 · Screens & routes
Names are illustrative; adapt paths to existing app. Keep implementation small and don't replace a working architecture just to match this document.

### A / Library — `/documents`
Left compact rail: mark + Margin, a prominent **+ New document** button, then `All documents`, `Owned by me`, `Shared with me` with clear selected state. An `Import file` secondary button. Bottom account switcher shows name + email, labelled 'Demo account' / 'Switch demo account'. Clearly note demo users are simulated if applicable.

Right: page title `Documents`, brief subheading 'Your workspace, all in one place.' top right small search only if trivial and actually implemented; otherwise omit. Tabbed or sidebar filtering, not both. Use a list table with `Name`, `Owner`, `Last edited`, small row action (rename if allowed); selected row carries active tint, hover background. Each row icon and title, optional `Owned` / `Shared` badge. Empty copy: `Nothing here yet` / `Create a document or import a text file to get started.` CTA New document; Shared empty: `Documents shared with you will appear here.`

### B / Editor — `/documents/:id`
App header: back arrow + `Documents` breadcrumb, inline editable title (`Untitled document`), owner/shared badge when useful; saving state with check icon and actual dynamic label `Saving…` / `Saved` / `Not saved — Retry`; Share button and active avatar. Header title can edit by click or pencil, Enter saves, Esc cancels, blank names validate. Keep full title visible via accessible truncation/tooltip.
Next row toolbar on white: Undo/Redo optional only if wired, style dropdown `Normal text / Heading 1 / Heading 2`, Bold, Italic, Underline, Bullet list, Numbered list. Group with dividers, active buttons accented; B/I/U should use aria-pressed and reflect selection. Keyboard shortcuts work, nothing is a decorative dead control. If using Tiptap or another rich editor, persist its native JSON or sanitised HTML, never extract plain text as primary content. Keep a real editable region; placeholder `Start writing…`. Centered page width 760px, min-height 620px, inner padding 56px desktop, 20px narrow; editor workspace #F3F5F7, white paper subtle border/shadow. No ruler, pagination controls, fake collaborative cursors, comments, or status claims that aren't implemented. Document content is the star.
Under editor body/surface bottom: optional `Words: 0` ONLY if derived from actual document and simple. No unimplemented export button. On mobile rail becomes back/nav controls; toolbar wraps or horizontally scrolls (visible scroll affordance), editor stays usable, share dialog fits screen. Avoid fixed widths that clip inputs.

### C / Share — open dialog, no extra route
User action Share opens modal with title `Share “Project brief”`, hint `Grant access to someone in this workspace.` Input accessible select/combobox for available seeded user(s), role fixed `Editor` (if simple model gives edit), primary `Grant access`. Existing people list: owner row `Owner`, granted user `Editor`; show email and avatar initials. Only document owner can grant access (enforce on server). Shared editors can edit and read, but no grant unless implemented. If no available user, disable button and explain. Repeated grant idempotent, no duplicate rows. After success: `Access granted to Maya Chen.`; no email sent claim. Revoke is OPTIONAL; do not show unless implemented. No public link toggle. Backdrop dismiss/Esc, focus trap and return to Share trigger. `Done` closes modal.

### D / Import — native picker or modal
`Import document` action opens file input with explicit `Text (.txt) or Markdown (.md), up to 1 MB`. Candidate may support either or both, but tell UI truth. Accept only supported extension; server validates size, extension and text decoding; safely import text; do not execute arbitrary HTML or external assets. For Markdown, parse with known safe library if already available, else import as readable plain text and state that formatting is not converted. Create a new document named filename without extension, owner current user, preserve line breaks; navigate editor on success. Bad input: useful inline error with reason and retry. Cancel returns unchanged. No unsupported .docx promises.

## 04 · Reviewer flows (reference flow diagram in board)
1. **Create**: library → New document → editor `Untitled document` → rename → rich text formatting → save status settles → back to library → reopen after refresh with title/structure intact.
2. **Share**: John (seeded owner) chooses Share → grant Maya access → visible access list → switch demo account → Shared with me → open same doc → make edit → refresh → switch back and see edit. Unshared third user or separate unshared doc must be denied even by direct URL. No actual notification implied. Keep user names fictional / seeded rather than personal accounts.
3. **Import**: library → Import file → choose valid .txt/.md → editor named after file → edit → reopen. Test unsupported type and oversize, keep old draft safe.
4. **Failure**: if persistence fails, show `Not saved — Retry`, don't falsely show Saved or discard unsaved text. Handle loading, missing/deleted document, forbidden access, no shared docs, invalid title; clear status and accessible toast.

## 05 · Interaction contract (minimal, not prescribed stack)
- Data model: `users`, `documents` (id, owner_id, title, content as editor JSON, updated_at), `document_access` (document_id, user_id, role; unique pair). User/session context set server-side; seeded account switching may simulate identity, label demo caveat. Server authorizes all reads/edits/sharing. Do not rely on client filter only.
- Autosave: debounce e.g. 600–1000ms, status transitions from dirty to saving to saved only on successful persistence; prevent stale responses from overwriting newer edits; flush before route change if practical or warn on dirty draft. On request failure keep editor content and offer retry. Use no real customer data in review environment.
- Visual responsiveness: keyboard operation, visible focus, selected formatting state, aria-live polite for save status, actionable errors. Press Tab through toolbar/modal and make Esc close. Aim AA contrast with defined colors, verify in browser rather than claim conformance. Test 1440 and 390 viewport if time.
- Persistence: use actual durable backend. A deployment relying on writable SQLite/file store in an ephemeral serverless filesystem is not durable. Existing user-approved hosted DB or a persistent process/volume may be more appropriate; John chooses. Keep reviewer access credentials seeded; do not expose secrets.
- Meaningful automated test: create doc as owner, grant another user, switch to target and read/edit rich content, reject unauthorized third user (or demonstrate one access control test and additional manual checks). At least one real test required. Do not claim tests pass until run.

## 06 · Prioritization & acceptance
**P0**: all assignment core features functional. Real persistence & access check, recognizable consistent UI, text format controls, upload/import, seeded account sharing, meaningful test, live verified deployment.  
**P1**: responsive layout, accessibility/focus and keyboard, empty/loading/error states, concise README and architecture/AI notes.  
**P2 only after end-to-end test**: search, word count, revocation, document versioning, realtime, further polish. Avoid adding stretch features while a core feature is broken.

**Live demo checklist**: fresh browser → seed login/switch → create → edit all required formats → rename → reload → import valid file → test invalid file → share → target access → direct unshared access denied → persistence after reload → inspect mobile. Verify actual public deployment and video permissions. The UI reference is not a working implementation. Don't mistake this design kit for application source code.

## 07 · OpenCode handoff
Read this file, the attached visual reference SVG/PNG and CSS tokens. Keep existing implementation choices as long as the functional contract works. First get core working with the real backend; implement visuals without over-architecting. Match the visual rhythm, font hierarchy, spacing and color roles, not pixel-for-pixel details. Avoid new features that jeopardize the timebox. Use one component library or native controls. Provide actual test results, clarify limitations, record what AI suggested vs. what John accepted/changed/rejected. John should decide stack and scope, review generated code and perform final UX/deployment checks. Do not fabricate an AI-workflow note or tests, record what actually happened. Candidate records the walkthrough himself and owns submission.
