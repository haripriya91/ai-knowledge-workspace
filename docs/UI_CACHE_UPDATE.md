# Response caching

Application response caching reuses completed summaries, flashcards and quizzes without another model-generation call. It is separate from HTTP caching and provider prompt caching.

## Cache identity

The key includes source text, AI action, model and prompt version. Replacing or editing a source invalidates incompatible outputs. Compatible source snapshots can carry completed study outputs into independent private copies; notes and conversations are never copied from another account.

## Generation lifecycle

1. Check account/workspace/source permissions before accessing content or caches.
2. Return a valid completed cache hit immediately.
3. For a new result, count the full prompt and reserve the daily/shared allowance.
4. Stream text or validate structured output.
5. Save only completed valid output, provided the source has not changed.

Chat answers are not response-cached: each new question is a generation. Existing chat messages are loaded from PostgreSQL without generation.

## Concurrency and failure handling

A process-local job map shares simultaneous requests for the same study result in one backend process. Cross-instance budget/concurrency limits use PostgreSQL, but output generation deduplication remains process-local. Cancelled, invalid, empty and truncated outputs do not become completed cached study results. Started usage reservations remain counted because provider processing may already have occurred. Automatic SDK generation retries are disabled.

Metadata distinguishes generated, shared and cached results and includes available final provider token counts. The usage ledger stores reservations separately from response cache fields. Cached responses report no new model usage; this does not erase the cost of the original generation.
