# Notes, document inputs and saved chat

## Database update

This feature batch adds `assets.contentVersion` and the `notes`, `conversations` and `chat_messages` tables. Existing assets start at version 1. The migration does not remove existing users, workspaces, document text or study caches.

Stop the backend before applying the source update. Back up the current database, install the updated backend dependencies, generate Prisma Client and apply the checked-in migration before restarting:

```bash
# From the repository root; replace ai_pg if your container has a different name
bash scripts/backup-local-postgres.sh ai_pg

cd backend/ai-backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run test:ci
npm run build
npm run start:dev
```

Keep the current `.env`, database and Docker volume. No reset or `db push` command is required. Do not copy the example environment file over a configured `.env`.

In another terminal, run frontend checks from `frontend/ai-frontend`:

```bash
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
npm start
```

The database-backed HTTP test suite also needs an isolated PostgreSQL test database with all checked-in migrations and the configured test JWT secret. Use `npm run test:e2e -- --runInBand` against that test database.

## Document inputs

Use **Add source** to upload PDF, DOCX or UTF-8 TXT files, or choose **Paste text**. Newly added sources are selected automatically.

- Files: up to 5 MB. Extracted/pasted content: up to 120,000 characters. PDFs additionally support up to 100 pages and require readable text.
- DOCX: extracts body paragraphs and tables. Archive expansion is bounded to 32 MB, individual extracted XML parts to 2 MB, and archives to 1,000 entries. Encrypted archives, macros, embedded binary objects, custom XML entities and deeply nested document structures are rejected. Relationships and external resources are not fetched. Headers, footers, images and OCR are not included.
- TXT: UTF-8 only; invalid encoding, binary controls and empty text are rejected. Pasted text is stored in PostgreSQL without an S3 upload. A text-only workspace can therefore be used without configuring file storage.
- Uploaded originals use private S3 storage with a server-selected content type. PDF links open inline; DOCX/TXT originals are downloadable.
- **View source text** shows the extracted text. The uploader can edit text sources there. PDF and DOCX text previews are read-only; replace their file to change content.
- Replacement/editing increments the source version and invalidates saved study results. Existing PDF functionality uses the same pipeline.

URL and legacy binary DOC ingestion remain outside this batch.

## Notes

The **Notes (count)** button is beside the study tabs in private workspaces. The drawer is closed initially. Saving notes does not call Claude.

Each note belongs to its author and source. Another member of the same workspace cannot read or modify it. Current source access is still required. Notes have an optional title, body, one of five colours, pin state and timestamps. Bodies support up to 20,000 characters. The list loads 50 notes per page, with pinned/recent notes first.

Close the drawer without losing the current in-page draft; source switching retains drafts in memory for that page session. Save before leaving the workspace. Drafts are not persisted to local storage or sent to AI. A browser reload can discard an unsaved draft after a warning.

Concurrent edits use a revision check. If another tab changes a note, the stale save is rejected and the draft is retained. Reload notes, review the latest saved text, then explicitly use the latest saved revision before saving the retained draft.

Replacing source content preserves saved notes and labels those created for an earlier source version. Deleting a source/workspace deletes its associated notes.

## Saved chat

Chat messages are stored per user, source and source version. Reloading or switching back restores saved messages without calling Claude. Older messages load in pages of 25 turns. The version selector allows viewing earlier source conversations; earlier versions are read-only.

Follow-up prompts use up to six completed turns, bounded to 24,000 history characters, loaded by the backend. Client-provided history is ignored. Cancelled, failed and pending replies are not included in subsequent prompt context. Notes are not automatically included.

One pending turn is allowed per personal source-version conversation. Request IDs protect against duplicate generation submissions. Clear chat deletes the selected version's conversation messages and changes its generation marker; a late response cannot recreate cleared history. Clearing one version does not delete other versions, notes or study caches.

Stopped responses retain received partial text with an incomplete status. A request interrupted by a server crash can appear pending for up to two minutes before being treated as failed. Refresh/retry or clear the conversation if recovery is needed. Changing source content starts a new conversation context; earlier chats stay separate.

## Local acceptance checks

1. Run existing PDF upload, summary, chat, flashcard and quiz checks.
2. Add a DOCX containing paragraphs and a table. View extracted text and request a summary.
3. Add a multilingual UTF-8 TXT file and a pasted-text source. Verify selection, text preview and study generation.
4. Open Notes, save a pinned coloured note, close and reload. Edit and delete it; confirm the count changes. Switch sources and verify notes remain separate.
5. Send two chat turns, reload and verify history returns. Ask a follow-up that relies on the earlier turn.
6. Stop a streamed answer. After restoration, it should be labelled incomplete. A subsequent answer must still work.
7. Clear saved chat and reload. Messages must stay deleted while notes and study results remain.
8. Edit a text source or replace a file. New chat starts empty; the version selector can show earlier read-only messages. Existing notes show their earlier-version label.
9. Use another account/profile to try the source's note/chat endpoints. A non-member must be denied. A workspace member must see only their own notes/history. Stale note revisions must receive 409.
10. Check long chat, Notes open/closed and mobile source switching at 1366x600, 780x437, 390x740 and 390x437. The composer must stay visible and the page must not overflow horizontally.

Use a real small disposable document to confirm actual S3 access and live Claude generation; automated storage/provider simulations do not verify credentials or model answer quality.
