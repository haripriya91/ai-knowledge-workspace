# Local development setup

Use Node.js matching `.nvmrc`, PostgreSQL and the backend `.env.example`. The default setup requires a private AWS S3 bucket for PDF storage and a Claude API key for new generations. Development health checks can start without S3/Claude credentials, but uploads and new AI responses cannot work until those are configured.

## Authentication configuration

Set `JWT_SECRET` in `backend/ai-backend/.env` to a random value of at least 32 characters:

```bash
openssl rand -hex 32
```

Copy the result into the local environment file. Do not commit the value. The backend deliberately fails startup when the secret is missing or too short. Changing the signing secret invalidates existing sessions; sign in again afterwards.

Set `MAIL_ENABLED=false` for local development. This pauses email registration and recovery. To create a new development account without changing an existing account, run from `backend/ai-backend`:

```bash
read -r -s -p 'New local password (12+ characters): ' local_dev_password
echo
NODE_ENV=development LOCAL_DEV_TOOLS=true LOCAL_DEV_PASSWORD="$local_dev_password" npm run local:user -- local-dev@example.test
unset local_dev_password
```

The command requires a local database host and refuses to overwrite an existing account. Sign in through the normal application login screen.

## Database migrations and tests

For application startup, use `npx prisma migrate deploy`; do not reset an existing database. Migration files and `migration_lock.toml` belong in version control. Back up the existing database before schema changes.

Database-backed tests create and clean up their own fixtures. Configure an isolated test `DATABASE_URL` and an explicit test-only `JWT_SECRET` before running them. The e2e runner loads `.env` for local configuration; exported environment variables take precedence.

```bash
npx prisma generate
npx prisma migrate deploy
npm run test:ci
npm run test:e2e -- --runInBand
npm run build
```

## Containers

`compose.local.yml` runs PostgreSQL, a one-shot migration job, NestJS and the Angular/nginx frontend. It expects an existing named PostgreSQL volume via `POSTGRES_VOLUME`. Inspect the current database container and confirm the volume name before using it. Preserve the existing PostgreSQL version, database name and credentials. Do not reuse a data directory with a different PostgreSQL major version.

Create an untracked `.env.compose` at the repository root with `POSTGRES_VOLUME` set to the inspected volume name. Configure the backend `.env` for the supplied local Compose credentials; this configuration is for local development. The Compose file changes the backend database host to the `postgres` service. Containers do not automatically inherit host AWS profiles; deliberately provide local credentials or configure a profile mount.

```bash
docker compose --env-file .env.compose -f compose.local.yml config --quiet
docker compose --env-file .env.compose -f compose.local.yml up --build -d
docker compose --env-file .env.compose -f compose.local.yml ps
```

Open http://localhost:8080. The migration service should exit successfully. Stop services with `docker compose --env-file .env.compose -f compose.local.yml down`; do not add `-v` when preserving database data.

## Acceptance walkthrough

Use disposable documents and two test accounts:

1. Sign in, create a workspace, rename it and upload a text-based PDF.
2. Generate a summary, reopen it, then reload and request it again. The saved version should be reused while content, prompt version and model are unchanged.
3. Ask a source question and a follow-up. Stop a streamed request and check that another request still works.
4. Generate ten flashcards, reveal answers and move between cards. Complete a quiz and check its score/explanations.
5. At desktop and mobile widths, scroll long messages and verify that the composer stays visible. Open and close the mobile sources panel.
6. With the second account, confirm that direct workspace/source/AI requests to the first account's IDs are denied. Public responses must not include source text, cache fields, user IDs or signed storage links.
7. Verify real S3 upload/download/replacement/deletion and live Claude generation using the intended local credentials. Automated boundary simulations do not establish that those external integrations are configured correctly.
