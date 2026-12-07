# What changed and why

This delivery combines the earlier local-restart and engineering fixes with the final approved design direction. It is a runnable Angular/NestJS project snapshot, not generated mockup images converted into code. The source remains in the original nested app directories.

## Home: explain the product before presenting its content

The headline is “Think smarter with your own sources.” The supporting sentence explains questions, key ideas and usable knowledge. The centered layout avoids the left-copy/right-image pattern used in your other projects.

A small three-slide gallery combines locally bundled photographs and an existing unDraw illustration. Controls support pause/play, previous/next and explicit selection. Keyboard focus pauses automatic rotation; hover temporarily suspends it; a background tab does not advance it. Reduced-motion preference disables automatic playback. Live announcements are limited to manual slide changes.

The text-led product section explains conversational exploration, summaries and active recall alongside an interactive example flashcard. It is explicitly an example, not a result generated from a user's uploaded document. Category filters use your actual existing categories and API results. There are no fake public workspaces inserted by this patch. Empty categories show a real empty state.

PDFs are supported now. Links and YouTube are labelled as planned. The broader headline makes room for them without pretending their ingestion is implemented.

## Dashboard: compact cards and useful navigation

The saturated banner and decorative handwritten footer are removed. A quieter white/ivory shell uses muted violet for selected controls and primary actions. Compact image cards prefer the existing workspace thumbnail, with two bundled photographs as fallbacks. Grid/List controls now change the actual view. Private filters the user's private workspaces; Public shows public API results.

Main navigation contains Home, Workspaces and a noninteractive Collections/Planned entry. It highlights Workspaces for dashboard and workspace detail routes. The desktop sidebar collapses to icons while keeping accessible link names. Mobile navigation uses a native modal dialog for focus containment and Escape behavior; it closes on navigation.

Note: signed-in Home navigation follows the existing intentional rule that `/` redirects to the dashboard. It does not expose a second authenticated homepage.

## Workspace: more room for studying

Sources and navigation collapse independently. Sources use compact filename rows, a selected-source indicator and existing open/replace/delete actions. Long filenames wrap. The mobile sources view can return to studying after selection.

Chat & summary, Flashcards and Quiz remain INSIDE the workspace. Selected tabs have a tinted background and underline, not color alone. Tab icons and a small progress ring identify active work. Loading and errors belong to the relevant panel; quiz loading does not appear above flashcards. Switching tabs does not itself call Claude.

The earlier interactive flashcard and quiz behavior is preserved: reveal/hide, card navigation, quiz hints, answer selection, scoring and explanations. The composer, result text and source controls retain clear labels and focus styles. Workspace rename and upload use the previous native dialogs.

## Session state: show a profile only for a verified user

An old token string alone does not count as a login. `/auth/me` verifies the user, and shared restoration avoids repeated concurrent checks. Invalid/deleted-user sessions clear the guest state. Temporary server/network failures remain retryable. Signed-in users opening `/` go to the dashboard. A workspace permission denial uses 403 rather than being mistaken for an expired 401 login.

Email registration/reset remain paused. JWT protection and resource checks are not removed. Local account creation remains available through the explicitly enabled development helper.

## AI results: stream once, reuse completed outputs

Claude still receives the extracted text of the selected PDF. Summary and chat use authenticated POST streaming (`/api/ai/stream`). Flashcards and quiz use the structured processing endpoint. The implementation is document-context prompting, not a vector-retrieval RAG pipeline. Chat history stays in the page session; the backend accepts at most the latest twelve messages, with a history-size limit. It does not train a model on uploaded material.

Summary reuse has two levels:

1. Within the page, View summary reveals the already-completed summary without another HTTP generation request.
2. After reload, PostgreSQL can supply a result whose version key matches the document text, action, model and prompt version. A cache hit does not call Claude.

Flashcards and quizzes also use versioned saved outputs. Replacing a source invalidates the old output; changed model/prompt versions can require regeneration. Legacy outputs lacking version keys can generate once on their first request after upgrading. Chat answers are not cached as summaries.

Concurrent matching requests share generation within ONE backend process. Request disconnect/cancellation stops upstream work when there are no remaining consumers. Partial stopped results are not saved as completed results. Conditional writes prevent an old request from persisting output against a changed document. Multi-process coordination and distributed caching are future work.

These are application response caches, distinct from Anthropic prompt caching or HTTP `Cache-Control`. No claim of zero hallucinations or guaranteed answer correctness is made.

## Startup, files and delivery

The earlier environment-loading and production-entrypoint fixes remain included, along with PDF validation/extraction, source replacement/deletion, ownership-aware workspace actions, local database backup tooling, optional Docker Compose and CI configuration. These configuration files are delivered as source; this turn does not deploy to AWS, execute GitHub Actions or build Docker images.

The installer checks hashes against known source snapshots and aborts on unknown local edits. It does not install dependencies, migrate the database, reset Prisma, change .env, delete Docker volumes, touch Git branches or push commits. The complete revised source is under project/; apply its selected differences with APPLY_LOCAL_PATCH.py.

## Collections: existing name, unfinished behavior

Prisma defines `Collection`, mapped to `collections`. The controller/service are empty and the current relation places each collection inside one workspace. Grouping several workspaces into a collection is your intended future behavior; that needs a schema/API design before implementation. This update only reserves its navigation position and labels it Planned.

## Typography, imagery and accessibility

Body typography uses the existing readable system sans stack. The short homepage accent uses local Georgia italic as a deliberate fallback; no unverified portfolio font or third-party font request is added. Dense text, controls and answers never use handwriting.

The two real stock photographs are bundled locally, with source/photographer/license details in `frontend/ai-frontend/src/assets/photos/ATTRIBUTION.md`. Existing SVG illustrations and branding are reused. The mockups' broader photo selection and sample workspace titles are illustrative, not production data.

The UI includes visible focus, semantic headings/buttons, labelled fields, keyboard tab controls, selected states beyond color, native modal dialogs and reduced-motion behavior. These are concrete accessibility improvements, not a WCAG certification. A screen-reader walkthrough, complete contrast audit, browser zoom/reflow checks and a current automated accessibility scan remain necessary before making a conformance claim. No fresh axe report from the earlier design is presented as proof of this redesign.

## Verification for this delivery

- Angular production build: passed; initial JS/CSS output approximately 493 kB. Homepage is lazy loaded. Two component stylesheet warning thresholds are exceeded, but error budgets pass; budgets were not increased.
- NestJS production build: passed.
- Backend: 35 tests in 13 suites passed, including versioned-cache reuse, concurrent generation, cancellation and stale writes.
- Frontend: 29 tests passed, including session restoration/error behavior and gallery pause/manual/reduced-motion behavior.
- A fresh isolated PostgreSQL 16 database accepted the checked-in migrations. Real PDF extraction passed.
- A database-backed HTTP test passed: login, workspace create/rename, PDF upload/select, cached summary streaming and workspace deletion, using simulated storage/extraction. Production `dist/main.js` and `/api/health` also started successfully with mail disabled.
- Browser preview: real public workspaces loaded from the isolated database. Home, example copy, public workspace detail, active study tabs and independent source/navigation collapse were checked. No live Claude or S3 credentials were used.
- The authenticated end-to-end UI, live Claude token usage, real S3 permissions, complete mobile/reflow and screen-reader testing, your existing database and cloud deployment are not newly verified by this turn. Use the checklist in START_HERE.md on your machine.

The earlier engineering review is included as background, but its screenshots and verification results describe the prior UI version. This document and START_HERE.md take precedence for the current package.

## Next after local verification

Finish the local workflow checklist with your account and a real PDF. Resolve actual backend/storage errors as they appear. Before public deployment, finish resource authorization review, rate limits, privacy/data deletion/retention decisions and provider configuration. AWS deployment and GDPR work remain separate steps, not implied by this UI update.
