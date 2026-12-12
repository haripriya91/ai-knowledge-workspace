# Service startup and recovery

AI Knowledge Workspace runs an Angular frontend, NestJS API and PostgreSQL database, with S3 document storage and Claude generation. This guide covers service recovery and development startup. See [environment setup](LOCAL_SETUP.md), [registration and AI allowances](ACCOUNT_REGISTRATION.md), and [acceptance checks](MANUAL_ACCEPTANCE.md).

## Preserve database data

Inspect the existing PostgreSQL container and volume before changing container configuration:

```bash
docker ps -a
docker volume ls
docker inspect ai_pg --format '{{range .Mounts}}{{println .Type .Name .Source .Destination}}{{end}}'
```

The `ai_pg` name is an example; use the actual database container. Back up the database with the supplied helper:

```bash
bash scripts/backup-local-postgres.sh ai_pg
```

The backup script verifies that pg_restore can list the archive. A test restore into a separate database provides a stronger recovery check. Preserve the PostgreSQL major version and existing volume. Database resets and volume deletion are not startup steps.

## Start services

Use the Node version in `.nvmrc`. Set database, JWT, S3 and Claude configuration using the backend `.env.example`; keep secrets out of version control.

```bash
cd backend/ai-backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
npm run start:dev
```

In another terminal, from the repository root:

```bash
cd frontend/ai-frontend
npm ci
npm start
```

The development frontend uses http://localhost:4200 and proxies `/api` to port 3000. `GET /api/health` verifies API startup, independently of Claude and S3. The compiled backend starts with `npm run start:prod` after building.

## Accounts and study workflows

Registration is available through `/auth/signup` when REGISTRATION_ENABLED is true and account capacity remains. The form presents the AI allowance and requires a Privacy Notice acknowledgement before submission. Email confirmation is not required. Password recovery is being developed.

Workspace access is checked on the server. PDF, DOCX, TXT, pasted text and imported public HTTPS articles can supply study context. Chat is persisted per user, source and source version; completed study outputs are reusable through versioned caches.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| npm/npx unavailable | Node installation and `.nvmrc` |
| Prisma types missing | Run prisma generate after dependency/schema changes |
| Migration fails | Database connectivity, migration history and the specific error; preserve existing data |
| JWT startup error | JWT_SECRET must contain at least 32 characters |
| Registration closed | REGISTRATION_ENABLED, capacity and request throttling |
| AI request denied | Source permissions, token limits, daily allowance and shared usage budget |
| S3 failure | Bucket, region, credentials/IAM role and object permissions |
| Browser API failure | Backend health, frontend origin and reverse-proxy configuration |
