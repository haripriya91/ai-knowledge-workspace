# AI Knowledge Workspace

An Angular and NestJS application that turns documents, pasted text and public articles into summaries, conversational Q&A, flashcards and quizzes. PostgreSQL stores workspaces and reusable study results; private S3 storage holds original documents; Claude generates answers from the selected source.

**TypeScript · Angular 19 · NestJS 11 · PostgreSQL · Prisma · AWS S3 · Anthropic Claude · Docker · GitHub Actions**

![AI Knowledge Workspace landing page](screenshots/landing.webp)

## Features

- **Account registration:** email/password signup with privacy review, password confirmation and immediate account access. Email confirmation is not required; password recovery is being developed.
- **Daily AI limits:** API-supplied daily limits and remaining usage, backed by persistent per-user quotas, a shared generation budget and request throttling. Existing summaries, flashcards and quizzes can be reopened without another generation.
- **Private workspaces:** create, rename and delete workspaces, with grid and list views for organising reading material.
- **Document sources:** upload text-based PDFs, DOCX and UTF-8 TXT files, or paste text; select between documents, open authorised temporary download links, replace files and remove sources.
- **Streaming summaries and chat:** read responses as they arrive, stop generation, and ask follow-up questions about the selected source.
- **Reusable study results:** summaries, flashcards and quizzes are saved in PostgreSQL. Reopening a valid saved result avoids another model-generation call.
- **Flashcards and quizzes:** flip cards to reveal answers; complete a ten-question quiz with hints, explanations and a final score.
- **Public discovery:** browse database-backed public workspaces with category filters, six-item server pagination, original links and attribution. A one-time migration supplies the initial 18 entries. Read-only details show operator-prepared summaries when available; the signed-in dashboard can copy prepared snapshots into private workspaces.
- **Responsive study interface:** collapsible navigation, mobile source switching, an internally scrolling conversation and a composer that stays visible.
- **Private notes:** save, edit, pin and colour source-specific notes in an on-demand drawer.
- **Persistent conversations:** restore chat after refresh, browse earlier source versions, load older messages and delete saved conversations.
- **Access control:** JWT authentication, server-side workspace permissions, read-only public metadata responses and cross-account regression tests.

The current AI workflow supports PDF, DOCX, plain-text and imported public HTTPS article sources. Curated public details show completed operator-prepared summaries when available; prepared snapshots can be copied privately from the dashboard. YouTube transcripts and collections remain upcoming features.

For migration steps and acceptance checks for notes, document inputs and saved chat, see [study features](docs/STUDY_FEATURES.md).

## Product screens

### PDF study workspace

Switch sources, review a saved summary and ask questions from the same workspace.

![Workspace with PDF sources, saved summary and visible chat composer](screenshots/workspace-summary.webp)

| How it works | Public source catalogue |
| --- | --- |
| ![Introduction to source-based chat, flashcards and quizzes](screenshots/how-it-works.webp) | ![Category filters and public source cards with attribution](screenshots/public-catalogue.webp) |

## AI workflow

1. A user uploads a supported document or pastes text to an authorised private workspace.
2. The backend validates the file, extracts readable text and stores uploaded originals in S3. Pasted text is stored in PostgreSQL.
3. An AI request checks workspace permission before reading the source, returning a saved result or contacting Claude.
4. Summary and chat responses stream to the frontend using server-sent events over HTTP. Flashcards and quizzes return validated structured data.
5. Completed study results are stored with a key derived from source text, action, model and prompt version. Replacing the document invalidates its saved results.

Concurrent requests for the same study result share a generation within one backend process. Cancelled, incomplete and invalid structured outputs are not saved as completed results.

Chat history is stored per user, source and source version. Follow-up prompts use a bounded selection of completed turns loaded from PostgreSQL; client-supplied history is not trusted. Notes are not automatically sent to Claude. The implementation sends selected-document text directly to the model; it uses whole-source context rather than a retrieval index.

## Architecture

```mermaid
flowchart TD
  UI["Angular frontend"] -->|"JWT-authenticated HTTP requests"| API["NestJS API"]
  API -->|"Membership, source text and study cache"| DB[("PostgreSQL / Prisma")]
  API -->|"Uploaded originals and temporary download links"| S3["Private AWS S3 storage"]
  API -->|"Authorised document context"| AI["Anthropic Claude"]
  AI -->|"Generated text and structured study sets"| API
  API -->|"Streaming responses and JSON"| UI
```

| Layer | Implementation |
| --- | --- |
| Frontend | Angular standalone components, TypeScript, signals, RxJS, responsive CSS and Markdown rendering |
| API | NestJS modules, DTO validation, Passport/JWT and explicit workspace permission checks |
| Database | PostgreSQL with Prisma schema and checked-in migrations |
| Documents | PDF.js, bounded DOCX/XML extraction, UTF-8 text and private S3 object storage |
| AI | Anthropic TypeScript SDK, action-specific prompts, streaming, structured-output validation and versioned result caching |
| Delivery | Docker Compose configuration and GitHub Actions for builds, tests, migrations and container builds |

## Development setup

Prerequisites: Node.js matching [`.nvmrc`](.nvmrc), npm, PostgreSQL, a private S3 bucket with appropriate AWS credentials, and a Claude API key for new generations.

```bash
git clone https://github.com/haripriya91/ai-knowledge-workspace.git
cd ai-knowledge-workspace
nvm use
cp backend/ai-backend/.env.example backend/ai-backend/.env
```

Configure the backend environment:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Random signing secret of at least 32 characters; generate with `openssl rand -hex 32` |
| `CLAUDE_API_KEY` | Anthropic API key for generating new study results |
| `CLAUDE_MODEL` | Model identifier; defaults to `claude-haiku-4-5` |
| `AWS_REGION`, `AWS_S3_BUCKET` | Private document bucket configuration |
| AWS profile or local AWS credentials | Access to the configured document bucket |
| `MAIL_ENABLED` | Optional email delivery; registration works with `false` |
| `AI_USER_DAILY_LIMIT` | New AI responses per account/day; defaults to 3 |
| `AI_MONTHLY_BUDGET_MICRO_USD` | Shared monthly reserved-cost allowance; defaults to 1000000 ($1) |
| `AI_MAX_INPUT_TOKENS` | Full-prompt input allowance; defaults to 8000 |

Start PostgreSQL using your local setup. Preserve an existing database and its volume; do not reset it as part of application startup.

```bash
cd backend/ai-backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run start:dev
```

From the repository root in a second terminal:

```bash
cd frontend/ai-frontend
npm ci
npm start
```

Open **http://localhost:4200**. The Angular development server proxies `/api` requests to NestJS on port 3000.

Create an account at `/auth/signup`, review the privacy notice and allowance, then sign in. Email confirmation is not required. Password recovery is being developed. See [environment setup](docs/LOCAL_SETUP.md) for containers and [account policy](docs/ACCOUNT_REGISTRATION.md) for configuration.

## Tests and verification

```bash
# Backend unit tests and build
cd backend/ai-backend
npm run test:ci
npm run build

# Database-backed HTTP tests: use an isolated test database
npm run test:e2e -- --runInBand

# Frontend tests and production build
cd ../../frontend/ai-frontend
npm test -- --watch=false --browsers=ChromeHeadless
npm run build
```

HTTP regression tests exercise real PostgreSQL, JWT login, workspace ownership, source permissions and public field allowlists. They cover cached-result access as well as generation requests, and verify that denied requests do not reach storage or the AI provider. External storage and provider boundaries are simulated in automated tests.

Frontend tests cover authentication state, catalogue filtering/pagination, study interactions and viewport behaviour. CI also applies migrations to a fresh PostgreSQL service before running database-backed checks.

For the end-to-end checklist, see [manual acceptance checks](docs/MANUAL_ACCEPTANCE.md).

## Scope and next steps

Files are limited to 5 MB and document/pasted-text sources to 120,000 extracted characters; PDFs additionally support up to 100 pages. DOCX extraction covers body paragraphs and tables, with bounded archive expansion. TXT files must use UTF-8. Legacy DOC, macros and OCR are not supported. Scanned documents without readable text need OCR, which is not currently included. AI answers can be incorrect and should be checked against the source.

Next increments:

- Source citations and answer-quality evaluation.
- Multi-source study and retrieval for larger documents.
- Collections and YouTube transcripts.
- Password recovery, verified email and enhanced session management.

Environment-specific hosting is configured independently of the application. The repository includes container definitions and CI checks; public URLs and runtime settings are supplied by the deployment environment.

## Privacy and asset attribution

The application includes privacy and credits pages. Third-party photo and font attribution is recorded in [`THIRD_PARTY_ASSETS.json`](frontend/ai-frontend/src/assets/THIRD_PARTY_ASSETS.json), [photo attribution](frontend/ai-frontend/src/assets/photos/ATTRIBUTION.md) and the bundled font licence. The landing artwork and study illustrations are AI-generated; product screenshots show the running interface.

Uploaded documents, notes, conversations and AI processing may contain personal or copyrighted information. Use material you are authorised to process. Public source listings link to the original publishers and preserve their attribution; they do not imply that arbitrary web content can be republished.

## Author

**Haripriya Pushpamangalam Kesavan** — Full-Stack Developer, Applied AI · Munich, Germany

[GitHub](https://github.com/haripriya91) · [LinkedIn](https://linkedin.com/in/haripriya-pk) · [Project board](https://github.com/users/haripriya91/projects/2)

> Application code is currently unlicensed. Third-party assets retain their respective licences.

## URL sources and public previews

Import a public HTTPS article through **Add source → Website URL** and review the extracted text. Login/paywall/JavaScript-only or oversized pages can be unavailable; the application does not invent fallback summaries. Imported snapshots reuse private study tools and versioned caches. Refreshing changed content starts a new source version.

Public details are read-only and never generate AI on page load. After backing up the database, applying migrations and building the backend, an operator prepares a curated entry with `npm run public:prepare -- renewable-energy --summary`. This fetches the source and may spend Claude API credits; omit `--summary` for extraction only. Use a workspace ID or slug to prepare one saved workspace, or `all` to process all currently public database workspaces sequentially. Failed sources remain link-only. Copying is offered only from the signed-in dashboard’s Public tab.

URL articles support up to 600,000 extracted characters. New AI requests count the complete prompt against AI_MAX_INPUT_TOKENS (8000 by default, configurable up to 100000); over-limit content is rejected without truncation. Daily and shared allowances apply to new generation, including public preparation. Use `npm run public:prepare -- failed --summary` to retry only failed public workspaces.

See [URL/public setup and acceptance](docs/URL_PUBLIC_FEATURES.md) for limits, tests and deployment considerations.

Public entries use the existing `Workspace.isPublic` and `Asset.isPublic` flags. Names, URLs, categories, attribution and saved study results are read from PostgreSQL; there is no runtime hard-coded catalogue or separate public-source table. [Database catalogue management](docs/PUBLIC_DATABASE_CATALOGUE.md) explains the initial seed, data-preserving upgrade and Prisma Studio workflow.
