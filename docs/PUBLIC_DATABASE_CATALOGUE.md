# Database-backed public workspaces

## Structure

The existing Workspace and Asset tables are the source of truth for both private and public workspaces.

| Record | Fields |
| --- | --- |
| Workspace | isPublic, name, description, category, thumbnail, optional unique slug, publicOrder |
| Asset | workspaceId, isPublic, type=url, name, url, sourceTitle, sourceAuthor, sourcePublisher, sourceLicense, sourceLicenseUrl, finalUrl, extractedText, fetchedAt, processingStatus, processingError, processingAt, processedUrl, contentHash, contentVersion and existing study caches |

Private workspaces remain isPublic=false and membership-protected. Public listing/details require Workspace.isPublic=true; displayed sources also require Asset.isPublic=true. A hidden asset inside a public workspace is never returned or copied. This URL catalogue currently prepares/copies published URL assets. Public workspaces without published URL assets remain visible but cannot be copied/prepared until those sources are supplied.

The earlier PublicSource table was redundant. Migration 20261209230000_public_workspaces_in_db inserts the initial 18 workspace/source records, transfers previously prepared text/summaries/status/retrieval timestamps into their related Assets, and then removes public_sources inside the same transaction. Unknown legacy snapshot slugs are transferred too. Existing matching public URL workspaces are reused where possible. Private workspaces, copies, notes and chats are preserved.

The initial 18 entries occur only as one-time migration seed data. No frontend or backend runtime imports a topic/category array. Future listing edits and additions use the database; no source-code edit/redeployment is needed for metadata changes. Old frontend/backend catalogue data files are deleted by the installer.

## Upgrade

Apply this correction after the preceding URL/Public update. Back up PostgreSQL and stop both servers. Keep your existing .env and database volume. Apply the source patch, then from backend/ai-backend:

```bash
npx prisma generate --config=./prisma.config.ts
npx prisma migrate deploy --config=./prisma.config.ts
npm run test:ci
npm run build
npm run start:dev
```

No new dependencies are added by this correction. Do not run migrate reset, db push or remove volumes. Do not edit/delete old migration files or manually drop public_sources. Stop if migration fails; its transfer/drop is transactional. The migration itself does not fetch URLs or call Claude.

Frontend, in a second terminal:

```bash
cd frontend/ai-frontend
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
npm start
```

## View/manage entries in Studio

From the backend folder, with PostgreSQL running:

```bash
npx prisma studio --config=./prisma.config.ts
```

Open http://localhost:5555 and select Workspace, filtering isPublic=true. All 18 initial records exist before extraction, along with any additional public records. Their related Assets hold URL attribution, processing data, text and summaryCache. An extraction-derived title or retrieval time remains empty until a real successful fetch; no dates/text are invented.

To add a new public entry:

1. Create a Workspace with name and isPublic=true. Optionally add description/category/thumbnail. slug is an optional unique identifier such as javascript-closures. publicOrder controls sorting; initial entries use 0–17, newly created records default to 1000 and sort later. Workspace IDs also work in URLs/commands when no slug exists.
2. Add a related Asset with workspaceId set to that workspace, name, type=url, a public HTTPS url and isPublic=true. Leave userId empty for an operator-managed public source. Add the actual publisher and applicable licence/attribution. Do not claim a licence you have not checked.
3. Leave processingStatus=unprocessed and extracted fields/caches empty. You can add multiple published URL sources to the same workspace. All must be ready for copying.
4. Save the records. Reload the catalogue or select the new category: the API now returns this workspace. The source remains link-only until prepared.
5. Run preparation using its saved workspace ID or slug:

```bash
npm run public:prepare -- <workspace-id-or-slug>
npm run public:prepare -- <workspace-id-or-slug> --summary
```

The first command extracts only; the second may spend Claude API credits to generate a missing compatible summary. Existing compatible summaries are reused. The command now loads URLs and metadata from Workspace/Asset records. It no longer creates public entries from a code list.

```bash
npm run public:prepare -- all --summary
```

This queries all current public database workspaces, including newly added ones. It is not limited to 18. It processes their published URL sources sequentially, records failures without inventing summaries, and continues through the remaining workspaces. A workspace without a published URL source reports an actionable error.

Editing a name, description, category, thumbnail or licence is reflected by the next API request. Editing a prepared URL hides the old summary and disables copying until the new URL is prepared: processedUrl records which original URL the snapshot belongs to. To unpublish, set Workspace.isPublic=false; to hide one source, set Asset.isPublic=false. Existing private copies remain independent.

## API

- GET /api/workspaces/public/catalogue?page=1&category=All — database items, total, page, fixed pageSize=6 and categories derived from public records.
- GET /api/workspaces/public/details/:idOrSlug — read-only workspace details, public URL source metadata/status and completed saved summaries.
- GET /api/workspaces/public/credits — attribution for public URL assets, also database-backed.
- POST /api/workspaces/public/:idOrSlug/copy — authenticated independent private copy, with no notes/chats/memberships copied.

Legacy /api/public-catalogue paths remain aliases for compatibility, but use the same database service. The former status-array list response is now a paginated object, so backend/frontend should be updated together. Existing private workspace detail routes/permissions remain intact. There is still no public HTTP endpoint for triggering paid public preparation.

## Acceptance

- Studio shows all initial public Workspace/Asset records before preparation.
- Existing prepared summaries, retrieval dates and extracted text survive migration; PublicSource no longer appears after client generation/migration.
- Add a new workspace/category directly in Studio: it appears in the API and frontend without changing code. Rename it and reload; the displayed name changes.
- Six-item pages have no duplicate entries; category filtering/counts come from the API. Backend outage shows an error/retry state and no static fallback list.
- Guest details remain read-only. Copy is offered only from signed-in Dashboard → Public. Copies are private and independent across accounts.
- Private workspaces and hidden assets do not appear in list/details/credits/copies.
- Change a prepared source URL: its old summary is hidden until preparation succeeds again.
- Public preparation still obeys the safe URL policy in URL_PUBLIC_FEATURES.md. Registration remains unchanged.

For failed entries, `npm run public:prepare -- failed --summary` retries only currently failed public workspaces. Long-article extraction and provider token checks are described in [long URL handling](LONG_URL_HANDLING.md).
