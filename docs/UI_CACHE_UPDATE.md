# UI, accessibility and versioned cache update

This is an INCREMENTAL update for the local restart patch already applied to your project. Do not apply it to the old GitHub main branch without the earlier patch. No app dependency installation or cloud deployment is added.

Read `AI_Knowledge_Engineering_Review.md` for the explanation of each change, current AI implementation, cache behavior, RAG decision, interview priorities, accessibility and GDPR work. The `previews/` folder contains actual screenshots of the implementation with synthetic demo data. The generated mockups shown in chat are visual concepts, not screenshots.

## What changes now

- Verified session state through /auth/me; no profile based only on token presence. Valid users opening / go to /dashboard. Temporary backend errors remain retryable. A missing/deleted user profile is treated as guest.
- Full-height navigation separator, redesigned Home/Dashboard/Workspace, compact sources, accessible study tabs, native upload/rename dialogs and focused quiz results.
- Distinct loading/error states for Chat, Flashcards and Quiz; no automatic AI calls when changing tabs.
- Reopen a completed summary in page memory; after reload reuse a matching PostgreSQL response cache.
- Version caches by document content, model, action and an explicit prompt version. Share simultaneous requests within one backend process; cancel upstream work after consumers disconnect; reject stale cache writes following file changes.
- Stream result metadata distinguishes generated/shared/cache. Provider token counts are returned for completed fresh generation; cache hits invoke no provider.
- A small HTTP semantics correction: a signed-in nonmember denied a private workspace receives 403 rather than being mistaken for an expired 401 session. This is not a full authorization overhaul.

## Preserve local work and apply

Stop Angular/NestJS before changing files. PostgreSQL may remain running. Preserve/review your current local edits first. The installer will also back up replaced source files and abort if your files differ from the expected prior patch.

Extract this ZIP into a separate directory, e.g. `/tmp/ai-knowledge-ui-cache`. From your project root:

```bash
cd /home/haripriya/projects/ai-knowledge-workspace
python3 /tmp/ai-knowledge-ui-cache/APPLY_LOCAL_PATCH.py --project .
```

This is a dry run. If it reports conflicts, share the filenames and merge deliberately; do not overwrite newer local work. If it passes:

```bash
python3 /tmp/ai-knowledge-ui-cache/APPLY_LOCAL_PATCH.py --project . --apply
```

The installer does not touch .env or your database volume. Its source backups go under `.local-restart-backup/`. It does NOT run migrations itself. `CHANGED_FILES.md` and `manifest.json` list the exact source changes.

## Back up PostgreSQL before the additive migration

From the project root, using the existing running ai_pg container:

```bash
bash scripts/backup-local-postgres.sh ai_pg
```

Copy the backup somewhere outside the repository as well. If the container is stopped, start it through the ORIGINAL database Compose file:

```bash
docker compose -f backend/ai-backend/docker/docker-compose.yml up -d
```

Keep the existing `docker_pgdata` volume. Do not run `down -v`, prune volumes or reset Prisma.

## Generate the client and apply the checked-in migration

Use the Node 22 environment you configured. Dependencies are unchanged; `npm ci` is only needed if they are missing/out of sync.

```bash
cd backend/ai-backend
npx prisma generate
npx prisma migrate status
```

Expected: the existing initial migration is applied and `20261204010000_version_study_cache` is pending. If the status shows drift, failed history or unexpected pending migrations, stop and inspect before continuing.

```bash
npx prisma migrate deploy
npm run build
npm run test:ci
npm run start:dev
```

The migration only adds three nullable key columns to assets; it does not delete old documents, users, workspaces or generated outputs. Legacy outputs have no key and may be regenerated once on first use after upgrading. That fresh request can consume tokens. Later matching requests reuse the versioned output.

Keep the existing .env and `MAIL_ENABLED=false`. Your local Claude/S3 configuration stays yours. No API keys are included in this delivery.

In another terminal:

```bash
cd /home/haripriya/projects/ai-knowledge-workspace/frontend/ai-frontend
npm run build
npm start
```

Open http://localhost:4200. Hard refresh once after restarting both applications. Do not run the optional full-stack Docker setup just to apply this UI update.

## Check the changes yourself

1. Sign out. Home should show Sign in and no profile. Reload with an expired/invalid token: the profile must not appear.
2. Sign in, then navigate to /. You should land on /dashboard. Profile actions must take you to workspaces or sign you out.
3. Create or open a workspace. Test keyboard navigation and the full-height sidebar divider.
4. Open Sources on a narrow phone layout, select a document and return to study. Long filenames should wrap.
5. Generate a summary; wait for success. Click View summary again: it should show the same summary without another request.
6. Reload, then click Summarize PDF. In DevTools Network, POST /api/ai/stream should emit meta with `source: "cache"`. The UI shows Saved summary. HTTP `Cache-Control: no-cache` is unrelated to the PostgreSQL response cache.
7. Opening Flashcards/Quiz tabs should only show their view/empty state. Use the explicit Generate button to request output.
8. Generate Quiz while previously viewing Flashcards. Loading must appear inside Quiz; existing cards should not get a quiz loading message on top.
9. Use Left/Right/Home/End to move tab focus; Enter/Space activates. Check focus outlines, dialog Escape behavior, reveal/hide states, radio selection and quiz-result focus.
10. Replace the PDF. Old output and version keys must be invalidated; new results should describe the replacement.
11. Stop a summary mid-generation. Partial text must not become a successful saved summary. Restarting it can invoke Claude again, since incomplete output is intentionally not cached.
12. Check with an actual screen reader and browser text zoom before claiming accessibility conformance.

Summary requests are always POST /api/ai/stream in this update. If your browser still calls /summary-stream or /chat-stream, you are running an old frontend/backend path.

Optional database-only inspection (no extracted document text or result body printed):

```bash
docker exec ai_pg psql -U postgres -d ai_knowledge_workspace \
  -c 'SELECT id, name, "summaryCachedAt", "summaryCacheKey" IS NOT NULL AS versioned_summary FROM assets;'
```

## Verification

- Both production builds passed. Angular initial output is about 485 kB versus about 660 kB in the preceding patch, after removing the active carousel and its styles/imports from the application flow. This is build-size evidence, not a measured Web Vitals result.
- Backend: 35 unit tests passed, including cache reuse, concurrent generation, cancellation, stale writes and JSON-request disconnect handling.
- Frontend: 23 unit tests passed, including concurrent session restoration, invalid/deleted user sessions and network failure behavior.
- A fresh PostgreSQL 16 database accepted both migrations; a database-backed HTTP workflow passed with simulated storage/extraction and a cached summary.
- Browser walkthrough used actual PostgreSQL/PDF extraction, simulated S3/chat, and cached summary/cards/quiz. It checked session redirects/logout, summary reuse, tab keys, loading states, scoring, profile Escape and mobile source selection.
- Automated axe checks of Home, Login, Upload dialog, Workspace Chat, Flashcards, Quiz, Quiz Result, Mobile Chat and Dashboard passed after resolving detected contrast/name issues.
- Reflow checks at 320, 390, 768, 1024 and 1440 CSS pixels found no page-level horizontal overflow on Home, Dashboard and Workspace.

Not verified: real screen-reader spoken output, all WCAG criteria, your live Claude generation/billing, your S3 permissions, your actual old database migration, Docker image builds, GitHub Actions execution, GDPR compliance or AWS deployment. One non-blocking CSS-size warning remains because the workspace component exceeds the 4 kB warning threshold; it stays below the 8 kB error threshold.

No RAG, persistent conversation storage, embedding service, agent loop or public privacy policy was added. Those are reviewed and prioritized in the engineering document. Complete the deferred resource authorization and privacy/security work before exposing this application publicly.
