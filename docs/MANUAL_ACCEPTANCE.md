# Manual acceptance checks

For the document-input, notes and persistent-chat workflows and required migration, also follow [study features](STUDY_FEATURES.md).

Run these checks locally before committing. Use disposable documents and dedicated test workspaces. Do not share API keys, JWTs, passwords or original private documents in logs or screenshots.

## Start with the updated code

1. Apply the guarded update and review its changed-file list. It does not modify `.env`, reset the database or run Git commands.
2. In `backend/ai-backend/.env`, keep the current database, S3 and Claude configuration. Confirm `JWT_SECRET` contains a random value of at least 32 characters. Generate a new value with `openssl rand -hex 32` if needed. Changing it invalidates existing sessions; sign in again.
3. Run backend unit tests and build, then start the backend. In another terminal run frontend tests/build, then start the frontend.

```bash
# From backend/ai-backend
npm run test:ci
npm run build
npm run start:dev
```

```bash
# From frontend/ai-frontend
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
npm start
```

The backend should start with the configured secret. Missing/short secrets now produce an explicit startup error instead of using a built-in fallback. Existing CSS warning budgets may produce warnings; a failed test or build is a blocker.

## Account A: working study flow

Use the normal browser window for account A. Open DevTools Network and filter requests to `/api` when checking reuse.

| Check | Action | Expected |
| --- | --- | --- |
| Login | Sign in with an active account; refresh the dashboard. | Profile and private workspace list remain available. No login loop. |
| Workspace management | Create a disposable workspace and rename it. | New name appears in the heading and list. |
| Upload | Upload a small text-based PDF with recognisable content. | Source appears and can be selected. Its name is retained; no storage or extraction error. |
| Real storage access | Use Open PDF from the source menu. | The intended PDF opens through a temporary S3 link. |
| Summary generation | Click Summarize PDF and compare the result with the document. | Text streams, then completes and becomes available to reuse. |
| Page-session reuse | Click View summary again. | Existing summary opens without a second generation request. |
| Database reuse | Refresh, select the same PDF and request its summary again. | Saved summary is returned. The stream metadata reports `source: cache`; no new Claude generation is needed. |
| Chat | Ask a question supported by the PDF, then a follow-up. | Both answers use the selected source. Check correctness against its text. |
| Unknown answer | Ask about a fact absent from the source. | The response should acknowledge the missing information. Record any unsupported answer for a later grounding evaluation. |
| Cancellation | Start a longer answer, click Stop, then ask another question. | Generation stops and the composer becomes usable again. |
| Flashcards | Generate a set, flip a card, move forward/back. | Ten cards; front/back state works without growing the card into a second answer panel. |
| Quiz | Generate a quiz, use a hint, choose answers and submit. | Ten questions, score and explanations. Correct/incorrect feedback agrees with the selected answers. |
| Source switching | Upload/select a second PDF. | Summary/chat/card/quiz state resets to that source rather than displaying the first source's results. |
| Replacement | Replace a disposable PDF with different content. | Old results disappear; subsequent generation uses replacement text. |
| Removal | Remove a disposable source and then its test workspace. | Lists update and removed records are no longer accessible. |

A successful simulated test does not establish that the real S3 bucket or Claude key works. Upload, Open PDF and a new generation above explicitly check those dependencies.

## Viewport checks

Use DevTools device emulation at 1366x600, 780x437, 390x740 and 390x437. Also inspect a narrow 320x740 view.

- Create a long conversation. Messages scroll inside the study panel; the composer remains visible. The page should not develop a horizontal scrollbar.
- Tabs stay readable; the tab row can scroll horizontally if required.
- At mobile widths, open Sources, select a PDF and return to the study view.
- At short heights, the compact heading intentionally omits breadcrumbs to preserve study space.
- Check the sidebar and source controls, not only the empty workspace.

## Account B: isolation

Use an incognito window or a different browser profile for account B. An ordinary second tab shares account A's local storage and is not an independent session. Use an existing second account or create one with the development command in [local setup](LOCAL_SETUP.md).

While signed in as A, copy only the disposable workspace ID from its URL and source ID from the `/api/assets/{workspaceId}` response. Then sign in as B in the separate profile.

1. Paste A's workspace URL into B's browser. The application must deny access; it must not show source text or study results.
2. In B's DevTools Console, use the helper below to check the API directly. Browser routes alone are not a security test. Replace the two ID placeholders with the disposable IDs from A.

```javascript
const accountAWorkspace = 'REPLACE_WITH_A_WORKSPACE_ID';
const accountASource = 'REPLACE_WITH_A_SOURCE_ID';
async function checkApi(path, method = 'GET', body) {
  const response = await fetch('/api' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + localStorage.getItem('access_token'),
      'Content-Type': 'application/json'
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  console.log(method, path, response.status, response.headers.get('content-type'), await response.json());
}
await checkApi('/workspaces/' + accountAWorkspace);
await checkApi('/assets/' + accountAWorkspace);
await checkApi('/ai/process', 'POST', {
  action: 'summary', workspaceId: accountAWorkspace, assetId: accountASource
});
await checkApi('/ai/stream', 'POST', {
  action: 'summary', workspaceId: accountAWorkspace, assetId: accountASource
});
await checkApi('/workspaces/' + accountAWorkspace + '/join', 'POST');
await checkApi('/workspaces/publicWorkspaces', 'POST', { name: 'Unapproved public workspace' });
```

All requests above must return **403** for B. AI streaming must return a JSON denial, without opening an SSE stream. No private text or saved answer should appear. The summary test must remain denied even when A has already cached that summary.

Automated HTTP tests additionally verify upload, replacement and deletion denials, viewer restrictions, stale public flags, public-workspace write restrictions, forged body identities and invalid/deactivated JWT sessions.

## Public responses and catalogue

- Signed out, check the homepage, How it works, public category filters, pagination, original links, privacy page and credits.
- The 18 catalogue listings are currently frontend data linking to original sources. This update does not import their text or create database-backed public summaries.
- `GET /api/workspaces/publicWorkspaces` may therefore return an empty array in a local database without curated public rows. That is expected.
- If public database rows exist, their listing/details/source responses must not contain `extractedText`, cache keys/results, `userId`, workspace membership, `filePath` or `fileUrl`.
- `GET /api/assets/publicAssets/{accountAWorkspace}` for a private workspace should return `[]`, never its source data.
- Public creation and join-by-ID are intentionally unavailable. A signed-in caller receives 403; unauthenticated calls to these protected mutations receive 401.

## Result

Record pass/fail for the study flow, real S3/Claude integrations, cross-account isolation and viewport checks. Check that the README screenshots render on a local Markdown preview and describe current features accurately. Stop on any failure and keep the affected workspace/source IDs for debugging, without sharing credentials.

Only after these checks should the change be committed. No commit, push or merge is part of this manual test procedure.

For URL imports, public read-only previews and independent private copies, follow [URL/public acceptance](URL_PUBLIC_FEATURES.md).
