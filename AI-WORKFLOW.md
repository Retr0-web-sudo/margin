# Margin — AI Workflow Evidence

> This note distinguishes the candidate’s stated working method from the AI tools’ observable contributions. Review before submitting.

## Tool use and division of work

John split the project into two AI-assisted workstreams: Dot/ChatGPT for naming, branding, visual direction, interface flows and the design kit, and OpenCode for engineering. OpenCode used MiMo-V2.6-Flash and its coding, shell and browser tools. It generated essentially all implementation code, ran commands, drove browser checks and performed deployment/debugging. Playwright/browser automation, Vercel CLI and Neon were used by the agent for verification and deployment.

The design kit was produced during the Dot-assisted workstream; it was not supplied by the assessment brief.

## Recorded candidate decisions and directions

The supplied exchange records the following choices explicitly:

- John requested the division of branding/interface-design work from engineering.
- John selected the recommended Vite/React/TypeScript, Express, Tiptap and Neon stack, Vercel hosting and local project location.
- He proposed the Tiptap UI-components repository for consideration.
- He requested a GitHub repository and explicitly directed that it be public.
- He forwarded Dot's advice to prioritize the functional core, access-control test and deployed build. The source of that recommendation was Dot; the execution was OpenCode's.

John described his wider working method explicitly: he uses AI as a sounding board before implementation, challenging the premise, refining the approach and tightening the scope before committing to a build. He then delegates execution by strengths and monitors work through logs, checkpoints, tests and deployed results. In Margin, the separation of the branding/UI workstream from OpenCode’s engineering is a concrete instance of that method.

This echoes his other projects: Sage's context and orchestration design, Quarry's emphasis on working under hardware constraints, and Caedis's modular product organization. They illustrate a preference for systems that serve a purpose under constraints rather than adding features merely for appearance. These connections are grounded in his stated project direction and work history, not claims about independent authorship of particular Margin code.

## Product rationale: connection to Caedis Team

During final review, John explicitly identified Caedis Team as the product context he wants to use in his defense. Margin is a standalone proof of the kind of document editor that could later sit alongside project tasks, team members, shared knowledge and AI-assisted work in Caedis Team. A document such as a brief or meeting note should be associated with its project and available only to authorized workspace members. That intended use makes dependable persistence, explicit ownership and access checks more important than adding real-time editing under the assessment's time constraints.

For a future integration, real identities, team/workspace-scoped permissions, optimistic revision checks, version history, and linking documents to project context would come first. This is a proposed product direction, not an existing Caedis integration, real authentication system, or implemented document collaboration service.

## OpenCode implementation and engineering decisions

OpenCode generated the application scaffold, Express API, database schema and seed, frontend routes, Tiptap editor, autosave, sharing interface, tests and deployment configuration.

When reviewing the Tiptap component-library proposal, OpenCode recommended not incorporating the optional v3/Tailwind UI kit into the already v2/custom-CSS implementation. This is a recorded agent recommendation, not established as an independently originated candidate decision.

OpenCode diagnosed and fixed deployment failures related to package-level ESM configuration and explicit relative .js import extensions. It also recorded a source-text encoding problem caused by command transport, performed an encoding audit and fixed it, and checked that the seed script executed under ESM. The user-facing supported-file-types hint was added and checked in the final baseline deployment.

## Recorded verification

The OpenCode transcript reports:

- Successful TypeScript typecheck, Vite build, and six Vitest/Supertest integration tests.
- Local browser create/edit, autosave state change, reload persistence, sharing, demo-account switching and cross-account edits.
- Production endpoint checks for health, session, create/read/update, Postgres content round-trip, denial for an unshared user, and access for the editor after an owner grant.
- Import checks for supported Markdown, unsupported extension, oversize and malformed requests.
- Source encoding scan, seed verification and database cleanup of generated test documents.
- A visible supported-types hint and screenshots of the deployed interface.

The code, test source and public deployment link are independently inspectable in the public repository. These are reports of agent-run verification, not personal candidate reruns. No document deletion route existed in the baseline.

## Refinement and verification

After the deployed baseline, Dot reviewed the repo and coordinated separate engineering, UX and documentation workstreams. The resulting changes serialize content autosave, retain dirty edits on failure, improve keyboard/mobile navigation, add document-wide paper/font controls and text/Markdown/print exports, and harden API error boundaries. Local mock-browser checks demonstrated reload persistence of layout settings, real text/Markdown downloads, the print preview, keyboard/focus behavior and 390px responsiveness. These are agent-run checks using mock fixtures, not production database tests.

The refinement’s targeted tests cover serialized saves and failed-save recovery, file serialization, and API error boundaries; typecheck and build are also checked. The original six database-backed test results apply to the deployed baseline, not a new database test run.

## Timeboxed enhancements and review

After verifying the core and export, John directed a second, 30-minute stretch pass for the remaining optional features and asked for a more distinctive UI. The engineering/UI work was split again: additive database/API work, comments and role controls, presence and checkpoint UI, and integration/visual refinement. The implementation deliberately uses recent-activity indicators rather than claiming real-time text collaboration, document-level comments rather than suggestion/selection support, and explicit checkpoints rather than automatic continuous history. A role upgrade supports viewer/editor grants, changes and revocation.

The second refinement passed a TypeScript build, 35 targeted tests (including the new ACL and collaboration regressions), eight actual SQL integration checks in an ephemeral PostgreSQL-compatible database, and local mocked browser checks for comments, role controls, checkpoints, restore and viewer restrictions. No production database was used for automated test fixtures. The stretch release was also verified on the actual production URL. The candidate then requested optional demo-account creation and identified a misleading New document action in the empty Shared with me view. This refinement keeps quick-start seed accounts, adds fictional demo identities, and changes the empty-state action to return to All documents. It does not introduce insecure claims of real authentication.

## Candidate-owned reflection

Before submission, John should review this note, add what he personally inspected or repeated, and describe the useful and less useful assistance and his own next priorities. He should not claim to have independently originated agent recommendations or rerun tests he did not personally run.

## Scope limitations

No real authentication, simultaneous coediting, cross-editor conflict detection, durable offline recovery, continuous automatic revision history, inline comments/suggestions, document deletion, search, word count, or DOCX/PDF import. Explicit checkpoints and document-wide comments are implemented. PDF export is through browser print; Markdown input remains literal. Layout controls are document-wide and do not provide page-break editing.
