# URL sources, public previews and private copies

## Product behaviour

- **Private import:** Add source → Website URL accepts a public HTTPS article. The server extracts readable text, saves a private snapshot and opens a read-only text preview. Summary, chat, notes, flashcards and quiz use the same permission-checked services as document sources.
- **Refresh:** Source actions → Refresh article fetches the original URL again. Identical extracted text preserves the source version and study cache. Changed text increments the version and clears current study results; older chat remains isolated by version and notes retain their version labels. Failed refresh leaves saved content intact.
- **Public details:** `/public-workspaces/:slug` is a separate read-only page. It shows original link, publisher/licence attribution, retrieval time, processing status and an optional completed saved summary. No notes, chat, source raw text, generation buttons or copy button appear there. Guest sign-in returns to Dashboard → Public.
- **Private copy:** Only the signed-in dashboard Public cards offer Copy to my workspaces. Prepared snapshots create a new private workspace/source owned by the requesting account. Other users' notes, chats and memberships are never copied. Changing or deleting a copy cannot change the curated snapshot or another person's copy. Compatible summary caches are reused; incompatible caches regenerate on explicit request.
- Six-item catalogue pagination, categories, existing photos and source links are preserved. Mobile clipping/hero-spacing fixes are included in this batch.

## Setup

Back up the existing database and stop the backend/frontend. Keep PostgreSQL running. Preserve the existing backend `.env` and volumes. After applying the package:

```bash
cd backend/ai-backend
npm ci
npx prisma generate --config=./prisma.config.ts
npx prisma migrate deploy --config=./prisma.config.ts
npm run test:ci
npm run build
npm run start:dev
```

Public catalogue metadata is stored in Workspace with isPublic=true; URL content and processing metadata live in the related Asset records. The database-catalogue correction transfers existing PublicSource data before removing that redundant table. See PUBLIC_DATABASE_CATALOGUE.md before applying this upgrade. It does not reset the database or delete private workspaces. The installer does not execute migrations or modify secrets. Do not use migrate reset/db push or delete volumes.

In another terminal:

```bash
cd frontend/ai-frontend
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
npm start
```

Prompt safety instructions now explicitly treat article text as untrusted data. The prompt cache version changed: pre-update study caches can regenerate once on the next explicit AI request. Their stored data is not deleted by the migration. Newly compatible results are reused as before; no generation happens merely by opening a page.

## Prepare public entries explicitly

The one-time migration seeds the initial 18 public Workspace records and their URL Assets before extraction. Names, categories, links and licences are served from the database, not code. Successfully prepared legacy sources retain their saved text and summaries. Unprepared sources show Not prepared yet and disable copying. A trusted operator prepares curated entries from the backend folder, after migration and build:

```bash
# Extraction only; no Claude call.
npm run public:prepare -- renewable-energy

# Extraction plus saved AI summary; requires CLAUDE_API_KEY and may spend API credits.
npm run public:prepare -- renewable-energy --summary

# After testing one entry, process all currently public database workspaces sequentially if desired.
npm run public:prepare -- all --summary
```

The command exits with failure if any entry fails, records an explicit failure state and does not invent fallback content. Some publishers/large articles may be unavailable from your server. It is not a promise that every URL can be processed. An existing compatible summary is reused on repeat preparation. A failed refresh hides the previous summary and disables copying until preparation succeeds again. A crashed preparation can be retried after its ten-minute processing claim expires.

No HTTP endpoint can prepare a public summary. Anonymous details/list requests never call the extractor or Claude. Do not expose this command as an unauthenticated route. Build before running it: the command executes compiled `dist/tools/prepare-public.js` and also works inside the built backend image.

## What “public and safe” means here

This is a technical fetch policy, not a legal or malware certification:

1. HTTPS only on port 443, no username/password and no IP literals/local hostnames.
2. All resolved addresses must be public unicast. IPv4/IPv6 loopback, private, link-local, metadata, multicast, reserved and mapped/transition addresses are rejected.
3. The actual HTTPS lookup is pinned to the validated address and family. Certificate validation/TLS hostname checking remain enabled. The request uses no connection pool, browser cookies, user authorization headers or ambient proxy agent.
4. Every redirect is validated again, with at most three redirects and a 15-second network deadline. Curated entries additionally reject a final publisher hostname different from the listed publisher.
5. HTML/text responses only; 2 MB response maximum, UTF-8 only, identity transfer encoding, bounded markup and 600,000 extracted URL characters. New URL generation requests (including prompts and chat history) are preflight-counted against a conservative 100,000-input-token application budget. Compatible cached outputs bypass the provider call. Documents/pasted text retain the 120,000-character limit. Unsupported compression/encoding, HTTP errors, known login/challenge/paywall indicators, tiny/no article text and overly large pages fail explicitly.
6. JSDOM/Readability run without scripts or subresource loading. Imported content is stored as plain text; publisher HTML is not rendered. This MVP does not run a browser, bypass paywalls or log into third-party sites. Detection cannot prove that every possible login or paywall page has been recognised—review the extracted preview.
7. Source instructions are treated as untrusted data in prompts. No source grants extra permissions or tools. This reduces exposure; it does not guarantee that an LLM is immune to misleading source content.

Private imports/refreshes allow one in-flight request per account, ten attempts/hour/account, and four concurrent imports per backend process. Failed attempts count too. These are in-process MVP limits: use shared limits and outbound network controls before scaling to multiple instances. Public copying caps newly owned workspaces at 30/day/account. These controls do not replace overall AI spending limits needed before unrestricted public registration.

Fetching without browser credentials and receiving readable content does not establish a right to republish it. Use authorised material. Curated previews retain the publisher, original URL and licence; summaries are labelled as AI-generated adaptations. Arbitrary private imports are not automatically published. Private URLs containing access tokens should not be submitted. No automatic universal licence/safety/privacy claim is made.

RAG is not needed for this bounded single-article flow. Large or multi-source retrieval, passage citations, YouTube and collections remain separate future work.

## Manual acceptance

1. Existing PDF/DOCX/TXT/paste/notes/saved-chat/expansion flows still work. Check both reported mobile screens at 393px and 320px widths.
2. Import a short public article. Preview readable text, verify URL badge/original link/publisher/time, and use summary, follow-up chat, flashcards and quiz. Refresh the browser, reselect the source if needed and verify chat restores.
3. Try a local IP URL, HTTP URL, unsupported binary URL and a login/blocked page. A usable error appears, no invented summary/source is created, and an existing source remains intact after failed refresh.
4. Prepare one curated entry without --summary: read-only details show processed status but no completed summary; a dashboard copy can still be studied privately.
5. Prepare the entry with --summary: public details show the completed saved summary and attribution. Reload it while logged out: no extra provider request should occur.
6. Guest landing/details show no copy action or study controls. Sign in from details: return to Dashboard → Public. Copy appears only there and is disabled for unprepared/failed entries.
7. Copy the same entry in two accounts. Each gets a different private source/workspace. Verify no pre-existing notes/chat, no cross-account API access, and independent deletion/replacement/notes/history.
8. Reopening a compatible copied summary reuses its saved result. No summary generation is triggered by copying itself.
9. Refresh an unchanged private URL: version/cache stay. A genuinely changed article starts another version; old chat remains read-only. Source refresh does not itself call Claude.
10. Run tests/builds and latest CI before committing. Do not use your working database for automated HTTP tests; they need an isolated disposable database.

## Automated verification for this batch

- Backend unit tests include unsafe URL/address rejection, DNS pinning, redirect checks/limits, transport limits, non-executing article extraction, restricted/invalid content and rate-limit accounting.
- Real-PostgreSQL HTTP tests cover permission-before-fetch, private preview/AI/history access, cache reuse, source refresh/versioning, public field allowlists, operator preparation, failure states and independent private copies.
- Browser walkthrough uses real PostgreSQL/JWT/article parsing with simulated publisher responses, S3 and Claude boundaries. Live publisher availability and your real provider configuration must be checked locally.
- Production entrypoint/migrations and frontend/backend builds are verified. No Git operations or live paid API calls are performed by the installer.

## Maintainer references

- https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- https://github.com/mozilla/readability
- https://nodejs.org/docs/latest-v24.x/api/https.html

For adding/editing public entries through Studio, API routes, and the migration from the earlier table, see [database catalogue management](PUBLIC_DATABASE_CATALOGUE.md).

Retry only failed public workspaces with `npm run public:prepare -- failed --summary`. See [long URL handling](LONG_URL_HANDLING.md) for limits and error codes.
