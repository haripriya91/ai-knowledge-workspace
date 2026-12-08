# AI Knowledge Workspace — local restart

This patch is based on the ZIP you uploaded, not a fresh checkout of GitHub. It repairs local startup and the PDF study workflow. It does not complete the deferred authorization review, email registration, RAG, DOCX/URL ingestion or AWS deployment. Do not expose this version publicly yet.

## 1. Inspect your computer first

Run in your existing project's root folder:

```bash
pwd
node --version
docker --version
docker compose version
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
docker volume ls
```

These commands do not change your application or database. If Docker is missing, permission is denied, or you cannot identify the old database, share the output before attempting the database steps. Do not paste .env contents or API keys.

Expected original container: `ai_pg`, image `postgres:16-alpine`. The database is NOT inside the project ZIP. It normally lives in a Docker volume.

If `ai_pg` exists, inspect its database mount:

```bash
docker inspect ai_pg --format '{{range .Mounts}}{{println .Type .Name .Source .Destination}}{{end}}'
```

Record the volume mounted at `/var/lib/postgresql/data`. If it is a bind mount, or the container uses another PostgreSQL major version, stop before using the optional full-stack Compose setup. Do not assume a similarly named empty volume contains your data.

## 2. Apply the patch without overwriting newer files

Extract this ZIP into a separate directory, for example `/tmp/ai-knowledge-restart`. It contains `changes/`, a manifest and `APPLY_LOCAL_PATCH.py`. Do not extract it over your repository.

If using Git, first inspect `git status --short` and preserve any current work. Then create a branch:

```bash
git switch -c fix/local-restart
```

While still in your project root, run the preflight (replace the script path with its actual extracted location):

```bash
python3 /tmp/ai-knowledge-restart/APPLY_LOCAL_PATCH.py --project .
```

It checks every changed file against the uploaded snapshot. A conflict stops the entire operation; do not force-copy over it. If preflight succeeds:

```bash
python3 /tmp/ai-knowledge-restart/APPLY_LOCAL_PATCH.py --project . --apply
```

The script backs up replaced source files under `.local-restart-backup/` and never replaces your `.env`, migrations or original database Compose file. It is safe to rerun: already updated files are skipped. Inspect `git diff --stat` afterward. New files are visible in `git status --short`.

## 3. Back up the old PostgreSQL database

If `ai_pg` exists but is stopped, start that existing container:

```bash
docker start ai_pg
```

Then from your project root:

```bash
bash scripts/backup-local-postgres.sh ai_pg
```

This creates a custom-format pg_dump under `backups/` and verifies that pg_restore can list the archive. Keep a second copy outside the repository. Listing verification is useful, but a full test restore is the stronger backup check.

Do not run `docker compose down -v`, `docker volume prune`, or `prisma migrate reset`.

If there is genuinely no old database to recover, explicitly choose a new local database before running the ORIGINAL setup:

```bash
docker compose -f backend/ai-backend/docker/docker-compose.yml up -d
```

The original file has not been changed. Running it from a different checkout/location may select another volume. Existing database recovery takes priority over creating a fresh database.

## 4. Configure and run NestJS

Use Node 22 consistently. If you already use nvm, run `nvm install` and `nvm use` from the project root. The patch adds `.nvmrc`. Do not install an unrelated global Nest CLI.

```bash
cd backend/ai-backend
```

If `.env` already exists, preserve it and fill missing variables manually. If it does not exist:

```bash
cp .env.example .env
```

Set these locally:

- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ai_knowledge_workspace?schema=public` for the original default database. Preserve your actual credentials if different.
- `JWT_SECRET`: a long random value. Changing it invalidates old login tokens, so sign in again.
- `MAIL_ENABLED=false`: Resend is optional at startup; registration/reset remain paused.
- `CLAUDE_API_KEY`: your Anthropic API key, needed for uncached AI generation only.
- `AWS_REGION` and `AWS_S3_BUCKET`: your existing private document bucket.
- Configure local AWS credentials with your existing profile or local-only environment variables. S3 remains a live dependency for uploading/listing stored PDFs; this patch does not add a local storage service.

Then:

```bash
npm ci
npx prisma generate
npx prisma migrate status
```

If migration status reports unexpected history/schema problems, stop and share the error. Do not reset the database. After confirming the backup and the migration state:

```bash
npx prisma migrate deploy
npm run build
npm run start:dev
```

The API binds to `127.0.0.1:3000` by default. In another terminal:

```bash
curl http://127.0.0.1:3000/api/health
```

Expected: `{"status":"ok"}`. This confirms application startup; it does not test S3 or Claude.

`npm run start:prod` now uses a build that emits `dist/main.js`. Stop the watch server first if testing production startup on the same port.

## 5. Run Angular

In another terminal, from project root:

```bash
cd frontend/ai-frontend
npm ci
npm start
```

Open http://localhost:4200/auth/login. Angular proxies relative `/api` requests to NestJS, so there is no need to change localhost strings across services.

Keep both terminals running. Database first, NestJS second, Angular third.

## 6. Log in without completing Resend

Try your old active account first. Registration and password-reset UI explicitly show that those flows are paused.

If you have no working login, create a NEW local development account from `backend/ai-backend`. This does not reset or activate an existing account, and there is no HTTP auth bypass:

```bash
read -r -s -p 'New local password (12+ characters): ' local_dev_password
printf '\n'
NODE_ENV=development LOCAL_DEV_TOOLS=true LOCAL_DEV_PASSWORD="$local_dev_password" npm run local:user -- local-dev@example.test
unset local_dev_password
```

Use a new email if that account already exists. The script refuses to alter existing users and requires a local database host. Log in with that email/password through the normal application login screen.

## 7. Check the real workflow, in order

1. Log in and create a private workspace.
2. Rename it; reload and check the new name persists.
3. Add a small text-based PDF (under 5 MB / 100 pages / 120,000 extracted characters). Scans without text get a clear error; OCR is not implemented.
4. Check the source is selected and Open PDF works. Signed download URLs expire after five minutes; reload the page to refresh them.
5. Generate Summary; verify completion releases the loading state.
6. Ask a question and a follow-up. Streaming now includes bounded page-session history. Clear chat if it exceeds the allowed history size.
7. Generate Flashcards and reveal/hide answers.
8. Generate Quiz, select all ten answers, check score/explanations, then retry it.
9. Replace the PDF and confirm the extracted text and generated results refresh. Replacing a file clears caches.
10. Switch workspace and confirm old document/chat state is gone. Log out and back in.
11. Test a failed upload/request: an error should appear and controls should become usable again.
12. Delete the source, then the test workspace. These are destructive actions; use disposable test data.

Chat is not persisted across navigation/reload. Summaries, flashcards and quizzes are cached in PostgreSQL. Cached results from the old version can still be displayed; replacing the PDF invalidates them. This is selected-document context, not multi-source RAG.

## 8. Optional full-stack Docker, after manual startup works

Keep manual startup as the first check. The new `compose.local.yml` is only for local use and the original default database credentials/major version. It does not deploy anything to AWS.

1. Confirm backup and the exact existing named volume from step 1.
2. Copy `.env.compose.example` to `.env.compose`; set `POSTGRES_VOLUME` to that exact volume name. Do not use the example placeholder.
3. Stop Angular and NestJS watch servers. Stop/remove the original database container using its original Compose project, WITHOUT `-v`:

```bash
docker compose -f backend/ai-backend/docker/docker-compose.yml down
```

If that command does not belong to the existing container's Compose project, stop and inspect before proceeding. Never run two PostgreSQL servers against the same data volume.

4. Ensure backend `.env` exists. Containers need local credentials available inside the container; a host AWS profile is not automatically mounted. Use local-only `.env` credentials or deliberately configure a read-only profile mount.
5. Validate and start:

```bash
docker compose --env-file .env.compose -f compose.local.yml config --quiet
docker compose --env-file .env.compose -f compose.local.yml up --build -d
docker compose --env-file .env.compose -f compose.local.yml ps
docker compose --env-file .env.compose -f compose.local.yml logs --tail=80 backend frontend migrate
```

Open http://localhost:8080. The stack runs PostgreSQL, a one-shot checked-in migration job, NestJS and Angular through nginx. HTTP ports bind only to loopback. `migrate` exiting successfully is expected. The database volume is external and must already exist.

Stop without deleting data:

```bash
docker compose --env-file .env.compose -f compose.local.yml down
```

The Dockerfiles keep build tools in the backend image for the local migration job. They are a starting point for local reproducibility, not a completed production hardening exercise.

## Verification and remaining checks

Performed in the review environment:

- Both production builds passed. Angular still has pre-existing bundle-budget and Swiper/CSS selector warnings.
- 26 backend unit tests passed.
- 19 frontend tests passed in headless Chromium.
- Checked-in migration applied successfully to a fresh, isolated PostgreSQL 16 database; original user data was not used.
- A database-backed HTTP test passed: login → create/rename → upload → list → cached summary stream → delete. Storage/extraction were simulated in that integration test.
- The actual production entrypoint started with PostgreSQL and mail disabled, without S3/Claude keys; health endpoint passed.
- Real PDF.js extraction passed against a generated text PDF.
- Browser walkthrough passed for login/create/rename/upload, summary, chat, flashcards, quiz score, mobile sources and deletion. It used real PostgreSQL and PDF extraction, simulated S3/chat, and cached summary/cards/quiz.

Not verified here: Docker image builds/Compose execution (Docker unavailable), GitHub Actions execution, your old database recovery, your S3 permissions/bucket, live Claude output, Resend, deferred authorization, AWS deployment. CI includes database migration, tests, builds and image-build steps; it still needs its first actual GitHub run.

Storage and PostgreSQL operations cannot be one distributed transaction. Workspace/source deletion removes S3 objects before database records; a partial deletion can require retry, and concurrent upload/delete still needs a broader consistency review. Use local disposable data while validating.

## Portfolio

You can list the project with a repository link before deployment. State **“Local MVP in progress — source code available”** until you have completed your own acceptance checks. A short local demo can show the working workflow. Do not claim deployed status, production-ready authorization, RAG or persistent chat memory.

Suggested description after local validation: “Angular and NestJS document study workspace with PostgreSQL, private S3 storage and Claude integration for PDF summaries, conversational Q&A, flashcards and quizzes.”
