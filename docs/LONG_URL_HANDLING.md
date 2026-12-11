# Long URL articles and retrying failed preparation

The earlier 120,000-character limit was an application extraction safeguard, not Claude Haiku 4.5's context-window size. URL article extraction now keeps up to 600,000 characters in full. Document uploads and pasted text retain their 120,000-character limit. The 2 MB network response cap, timeout, DNS/IP/redirect safeguards and inactive HTML parser remain intact.

Before every uncached URL AI generation, including public preparation and private summary/chat/flashcard/quiz requests, the backend sends the full prompt to the configured Claude model's token-counting API. It allows up to an estimated 100,000 input tokens, leaving ample headroom under the default Haiku 4.5 200K context window for the output and token-count estimation differences. Chat uses the same server-selected conversation context for counting and generation. This is a conservative application policy, not a claim that every configured model has an identical context window. Keep the configured model compatible with this budget.

No article is truncated, replaced with a generated digest, or split into artificial partial sources. The full accepted text is saved in Asset.extractedText and remains available through source preview. Compatible completed caches are reused without a new token-counting/generation call. Prompt semantics/cache version are unchanged, so previously successful summaries do not need regenerating because of this patch.

Token counting itself does not generate a summary; Anthropic documents it as free but rate-limited. Its input still includes the source content and goes to Anthropic. Actual summary/chat/study generation consumes API credits, and longer articles consume more input tokens. A token count is an estimate, so the application reserves substantial context headroom.

If counting is unavailable or invalid, generation does not start. If the estimated input exceeds 100,000 tokens, the source is marked context_too_large. A page beyond 600,000 extracted characters still fails too_large. Publisher/network restrictions and the remaining HTML/response limits can still reject articles. This patch cannot guarantee that every article fits, and it has not verified the three live publishers using the user's credentials.

## Apply

Apply after the database-backed public-workspace correction. No new dependencies, database migration or Prisma generation are required. Stop backend/frontend, apply the source patch, then test/build/restart as described in APPLY_AND_TEST.md.

From backend/ai-backend, after building, retry only failed public workspaces:

```bash
npm run public:prepare -- failed --summary
```

This queries currently failed public Workspace/Asset records from PostgreSQL, including failures other than too_large. It does not refetch all successful workspaces. Within a failed workspace, compatible completed source summaries are still reused. If there are no failed public workspaces, it says so and exits without generation.

You can also retry a single saved workspace ID or slug as before. all still processes every public workspace; failed is the appropriate choice for retrying the unsuccessful entries from the last batch. No hard-coded list of three names is added.

On success, Asset.processingStatus becomes ready, extractedText retains the full article and summaryCache stores the completed summary. Existing private copies remain independent. Failed sources remain link-only and do not receive invented summaries.

The public preparation claim now expires after ten minutes to allow time for token estimation and generation. A completing task checks that it still owns its claim before saving. Stop old processes before applying so two versions do not prepare simultaneously.

## Verify locally

1. Run failed --summary. Successful previous entries should not be processed again by this retry mode.
2. In Studio, inspect each retried public Asset's processingStatus, processingError, extractedText and summaryCache.
3. For an accepted article longer than 120,000 characters, verify that the source preview includes the ending and that summary/chat/flashcards/quiz operate on its private copy.
4. Check cached summary reuse; no repeated generation merely by opening details or a compatible saved result.
5. If any entry remains failed, share its new error code/message. context_too_large, too_large, publisher failures and provider quota errors need different handling. Do not remove the remaining safety checks or silently truncate the source.

## References checked

- https://platform.claude.com/docs/en/models/haiku-4-5/overview — Haiku 4.5 context window.
- https://platform.claude.com/docs/en/build-with-claude/token-counting — estimating requests before generation, estimation differences, pricing/rate limits.
