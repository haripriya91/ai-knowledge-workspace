# Development environment

The application supports a development server workflow and container-based operation. Development addresses describe the environment, not a restriction on application use.

## Configuration

Use the Node version in `.nvmrc`, PostgreSQL, a private S3 bucket and a Claude API key for new responses. Health checks and account registration do not require a live Claude key. Uploaded files require configured storage.

Create `backend/ai-backend/.env` from `.env.example` if it does not exist. Preserve existing configuration. Set DATABASE_URL, JWT_SECRET, AWS_REGION, AWS_S3_BUCKET and CLAUDE_API_KEY. Generate a signing secret with:

```bash
openssl rand -hex 32
```

Changing JWT_SECRET invalidates existing tokens. Keep secrets out of source control. MAIL_ENABLED can remain false: signup does not require email delivery. See [registration and AI allowances](ACCOUNT_REGISTRATION.md) for all limits.

## Start the API and frontend

```bash
cd backend/ai-backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

From the repository root in another terminal:

```bash
cd frontend/ai-frontend
npm ci
npm start
```

Open http://localhost:4200. Register through the application or sign in with an existing active account. The frontend proxies `/api` to NestJS. The restricted `local:user` administrator script remains available for development fixtures; it requires a local database host and cannot overwrite existing users.

## Containers

`compose.local.yml` runs PostgreSQL, migrations, NestJS and the Angular/nginx frontend. Set POSTGRES_VOLUME in an untracked `.env.compose` file to the actual existing volume. Configure the backend environment for the selected database and storage credentials. Containers do not automatically inherit host AWS profiles.

```bash
docker compose --env-file .env.compose -f compose.local.yml config --quiet
docker compose --env-file .env.compose -f compose.local.yml up --build -d
docker compose --env-file .env.compose -f compose.local.yml ps
```

The frontend is available on http://localhost:8080. The migration service should exit successfully. Preserve database volumes when stopping services.

## Verification

Use a separate test database for database-backed tests. Export its DATABASE_URL before applying migrations or running HTTP tests. Test-only secrets must differ from production credentials.

```bash
npx prisma generate
npx prisma migrate deploy
npm run test:ci
npm run test:e2e -- --runInBand
npm run build
```

Run the frontend tests and build from frontend/ai-frontend. [Manual acceptance](MANUAL_ACCEPTANCE.md) covers user-facing flows. Cloud environments require HTTPS, correct frontend origin, restricted database/storage access, trusted proxy configuration, runtime secrets, backups and a provider-side spending limit.
