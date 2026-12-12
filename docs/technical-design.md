# Technical design

AI Knowledge Workspace organises documents, pasted text and public articles into private study workspaces. Angular 19 and NestJS 11 use TypeScript across the interface and API.

## Components

| Layer | Responsibility |
| --- | --- |
| Angular | Authentication UI, workspace/source state, streaming, notes and study interactions |
| NestJS Auth | Password login, account policy, privacy acknowledgement and JWT validation |
| Workspace/access services | Membership and source permission checks |
| Asset and URL services | Bounded extraction, source snapshots, attribution and storage lifecycle |
| AI services | Action prompts, token counting, generation, structured validation and response caching |
| Study-data services | Private notes and source-version conversations |
| PostgreSQL/Prisma | Accounts, workspace memberships, sources, notes, messages, study caches and usage records |
| AWS S3 | Private uploaded originals and short-lived authorised download links |
| Anthropic Claude | Requested summaries, Q&A, flashcards and quizzes |

## Generation and persistence

Permissions are checked before source/cache access. Compatible completed results are reused. New generation counts the full prompt and atomically reserves allowance before the provider call. Source changes create new versions, isolate conversation context and invalidate incompatible caches. The current context strategy is whole-source prompting; retrieval and verified page citations are planned.

## Account and usage policy

Registration presents API-supplied allowances and requires acknowledgement of the current Privacy Notice version. Passwords are hashed; email ownership remains unverified. New tokens expire after one hour. Daily user allowances, a shared monthly reservation budget and generation concurrency are enforced in PostgreSQL. HTTP throttling is separate and currently process-local.

## Delivery

The repository includes Docker build definitions, Compose configuration, checked-in migrations and GitHub Actions for builds and unit/database HTTP tests. Environment-specific runtime settings configure the public frontend origin, secrets, database, storage and provider access. See the [README](../README.md) for setup and [acceptance checks](MANUAL_ACCEPTANCE.md) for release verification.
