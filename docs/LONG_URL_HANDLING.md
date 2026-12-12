# Long article handling

URL extraction stores complete readable text up to 600000 characters. Document and pasted-text extraction retain a 120000-character limit. Response-size, timeout, DNS/IP/redirect and inactive-parser protections remain in force.

New AI requests count the complete prompt through the provider token-counting API. AI_MAX_INPUT_TOKENS defaults to 8000 and can be configured up to 100000. This limit includes instructions and selected conversation history, not just source text. Accepted articles are not silently truncated. A long source can import successfully but require a higher configured allowance for new AI processing. Compatible completed summaries remain readable without another generation.

Token counting does not generate an answer, but it sends the counted source/context to the provider. Generation may consume API credits. Application reservations are conservative usage allowances, not a provider billing report.

## Retry preparation

From backend/ai-backend after building:

```bash
npm run public:prepare -- failed --summary
```

This selects currently failed public workspaces from PostgreSQL, not a hard-coded list. Compatible completed summaries are reused. A workspace ID or slug targets one entry; `all` selects all public entries. Omitting `--summary` performs extraction only.

Successful preparation stores full article text, attribution, retrieval time and the completed summary. Failed entries remain link-only. Existing private copies are independent. Processing claims expire after ten minutes so interrupted preparation can be retried.

## Verification

Check processingStatus, processingError, extractedText and summaryCache in Prisma Studio. Confirm that accepted full-text previews include the article ending, saved summaries are reused, and over-limit AI requests receive a clear error without invented fallback content. Daily and shared AI allowances apply to operator preparation too.
