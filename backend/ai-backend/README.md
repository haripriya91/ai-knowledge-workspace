# Knowledge Workspace API

NestJS/TypeScript services for account registration, JWT authentication, workspace permissions, document/article ingestion, private notes, persistent conversations and Claude study tools. Prisma/PostgreSQL stores application records and usage reservations; private S3 stores uploaded originals.

## Commands

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
npm run build
npm run start:prod
npm run test:ci
```

Run database HTTP tests with `npm run test:e2e -- --runInBand` against an isolated test database. Environment configuration is documented in `.env.example`. The health route is `/api/health`; API routes use the `/api` prefix.

See the [project README](../../README.md), [account policy](../../docs/ACCOUNT_REGISTRATION.md), [source handling](../../docs/STUDY_FEATURES.md) and [technical design](../../docs/technical-design.md).
