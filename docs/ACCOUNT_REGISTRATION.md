# Registration and AI allowances

Registration supports email/password registration without email verification, Google sign-in or an email provider. Existing users/workspaces remain in place. Legacy inactive accounts stay inactive and require an operator decision; inactive accounts are not automatically activated. A fresh registration creates an active account with `emailVerified=false`. An active account does not prove email ownership. Never automatically merge a future social-login identity with an existing unverified account based only on its email.

## User experience

Register with an optional name, email and a unique password/passphrase of at least 12 characters. The account-information icon supports hover, keyboard focus and touch. The daily limit is loaded from the API and shown in the heading tooltip during signup, with no separate registration banner. A Privacy Notice review dialog requires acknowledgement before submission; the API validates the acknowledgement and notice version. The user record stores its time and version, without treating this acknowledgement as marketing consent. Passwords are limited to 72 UTF-8 bytes because bcrypt truncates longer inputs. Confirm the password in the interface, then sign in. Email addresses are trimmed and lowercased on the server. Passwords use bcrypt cost 12. Existing hashes continue to work.

Activation, forgot-password and reset-password endpoints intentionally return unavailable. No activation or recovery messages are sent, including when MAIL_ENABLED is true. Password recovery is being developed; recovery codes are not currently provided.

New JWTs expire after one hour. Previously issued JWTs keep their existing expiry. Tokens remain in browser local storage. Sign-out clears local state, not an already copied token. Secure cookie sessions, refresh rotation, server-side session revocation and self-service account export/deletion are planned authentication enhancements.

## Account policy API

| Route | Access | Purpose |
| --- | --- | --- |
| GET /api/auth/registration-info | Public | Current daily allowance, reset time, input limit, registration switch and notice version |
| GET /api/ai/usage | Signed-in account | Current account's remaining daily allowance; no other user identifier is accepted |
| POST /api/auth/signup | Public, throttled | Requires privacyAcknowledged=true and the current privacyNoticeVersion in addition to account details |

Successful registration stores privacyNoticeVersion and privacyAcknowledgedAt on the user record. Existing accounts keep these fields empty until a separate acknowledgement flow exists; the migration does not fabricate historical acceptance.

## Configuration

The backend reads these settings from its environment. Safe defaults apply if they are omitted. Configuration keys are documented in `.env.example`; runtime credentials belong in environment-specific secret storage.

| Setting | Default | Meaning |
| --- | --- | --- |
| REGISTRATION_ENABLED | true | Set false to close new registration |
| DEMO_MAX_USERS | 50 | Total existing user rows plus new registrations, not 50 extra slots |
| AI_GENERATION_ENABLED | true | Set false to disable new private and operator CLI generation |
| AI_USER_DAILY_LIMIT | 3 | New generation attempts per user per UTC calendar day |
| AI_OPERATOR_DAILY_LIMIT | 30 | Operator public-summary attempts per UTC day |
| AI_MONTHLY_BUDGET_MICRO_USD | 1000000 | $1 in reserved estimated costs per UTC calendar month |
| AI_MAX_INPUT_TOKENS | 8000 | Full-prompt input limit for every source type; configurable up to 100000 |
| AI_MAX_OUTPUT_TOKENS | 4000 | Can lower output: quiz is capped at 4000, other actions at 2000 |
| CLAUDE_MODEL | claude-haiku-4-5 | Only this Haiku 4.5 alias or claude-haiku-4-5-20251001 is permitted |
| TRUST_PROXY | unset | Explicit trusted proxy IPs/CIDRs or Express names; do not use unrestricted trust |

Restart the backend after changing environment settings. Budget/quota value 0 denies new requests of that kind. Invalid numeric settings and misspelled boolean switches fail the request closed. Changing a limit does not reset stored counters. Increasing the monthly budget permits more attempts immediately.

### Important change for long documents and URLs

Extraction limits are unchanged: complete URL text can still be stored up to 600000 characters; file/text limits stay as before. However, **new AI processing now has an 8000-input-token default budget**, including prompts and chat history. Long sources may import successfully and then be rejected for new generation. No text is silently truncated. Existing compatible saved summaries/study sets remain usable without token counting or generation.

If you deliberately want to prepare a long public article, increase AI_MAX_INPUT_TOKENS (maximum 100000), confirm your monthly and provider budgets, restart/rebuild as appropriate, and run public:prepare. Raising that input setting also increases the conservative reservation for each generation; this is intentional. Return to the smaller application setting for public deployment.

## Spending and concurrency design

All provider generation paths, including JSON study tools, streaming summary/chat and operator public-summary preparation, use the same persistent PostgreSQL budget service. Token-count requests run first; generation fails closed if counting fails or the full prompt exceeds the configured limit. No SDK automatic generation retries are enabled.

Under a PostgreSQL transaction-scoped advisory lock, the backend checks monthly reserved costs, daily attempts and active generation slots, then inserts a reservation. The lock prevents concurrent backend instances from overspending the configured reservation budget. Account-cap checks use a separate transaction-scoped lock. The database also enforces case-insensitive normalised email uniqueness.

A reservation uses the full configured input window plus 1024 input tokens of safety margin and the action's maximum output, at Haiku 4.5 standard rates ($1/million input; $5/million output). For default 8000 input and 2000 output, this reserves $0.019024. Quiz reserves $0.029024. Reservations are deliberately not refunded, including cancellation, invalid output, provider failure and process interruption: a failed request may already be billable. Available final token usage is recorded separately. Limits are conservative allowances, not a billing report or a guarantee about provider pricing.

One active generation per user and three globally are permitted. Requests have a 90-second generation abort timer. Unfinished reservations older than three minutes stop holding concurrency slots, but their cost/daily count remains charged. Cached and process-shared results do not create an extra generation reservation. Request throttling still applies to cached endpoints.

The month/day boundaries are UTC. Monthly allowance renews automatically each calendar month; it is not a lifetime cap. Operator CLI calls share the deployment-wide monthly budget. Calls made outside this backend or under another database are not accounted for. Do not delete the usage ledger to free quota.

### Provider safety net — manual account setting

Set a separate Anthropic Console spending limit for the API workspace used by this application before public deployment. Provider account limits are configured independently of application settings. Use a dedicated API key/workspace where available. Check auto-reload/billing settings and current pricing. Keep the provider limit within your own budget: application estimates can differ from provider billing, and other apps may share your account.

References:
- https://platform.claude.com/docs/en/manage-claude/workspaces
- https://platform.claude.com/docs/en/about-claude/pricing

## HTTP throttling and deployment

@nestjs/throttler applies default 120 requests/minute per IP and route; signup 3/hour, login 10/minute, recovery endpoints 3/hour, AI routes 12/minute. The package's default throttle store is process-local: it resets on restart and is not shared across instances. Persistent account/spending/quota/concurrency checks are separate and do survive restarts. Add shared throttle storage or edge limits before scaling replicas; IP rate limiting alone is not reliable identity or bot prevention.

Behind a reverse proxy, configure TRUST_PROXY with the actual proxy networks and restrict direct backend ingress. Incorrect trust may group visitors into one IP or let clients spoof forwarded headers. Do not blindly copy a hop count for a different hosting topology.

HTTPS, production secrets, correct FRONTEND_URL/CORS, a private database and S3 bucket, backups and cost monitoring are still deployment tasks. Cloud resources are managed separately from application configuration. Account creation is open to unverified addresses, so multiple-account abuse remains possible; the global budget and account cap bound the application exposure. Storage/upload abuse needs its own deployment limits.

The Privacy Notice explains unverified accounts, acknowledgement records, password recovery, usage accounting and browser session storage. Operational documentation should identify actual hosting/provider location and retention settings.

## Tests

Backend unit and database HTTP tests cover registration, normalisation, password hashing/limits, account-cap races, duplicate races, real throttling, quota and monthly-budget races, concurrency, failed attempt accounting, JSON/SSE denials, operator-path denial and cache reuse when generation is disabled. Existing cross-account source/note/chat permission checks remain included. External AI/storage boundaries are simulated in automated checks.

Manual acceptance:
1. Register a fresh account with mail disabled. Sign in, refresh, sign out and verify private routes require login.
2. Repeat registration with the same email in different case; it must not create another account. Test short and multibyte-overlong passwords.
3. Create a workspace and small pasted-text source. Generate a summary, refresh and reuse it. Check the usage ledger in Prisma Studio; reuse must not add another row.
4. Exercise chat/flashcards/quiz until the configured allowance is exhausted. Check the friendly message, then confirm saved outputs remain readable.
5. Set AI_MONTHLY_BUDGET_MICRO_USD=0 and restart. New JSON and SSE generation must be blocked; saved results still load. Restore the setting afterwards.
6. Set REGISTRATION_ENABLED=false and restart; new signup is blocked while existing users still sign in. Restore afterwards.
7. Check the form and privacy page on mobile. Check two-account permissions again before deployment.
8. Confirm the Anthropic Console spending limit and deployment proxy configuration yourself.

Use a small source for live-provider testing. New generation calls may incur Claude API charges; automated tests do not need a real Claude key.
