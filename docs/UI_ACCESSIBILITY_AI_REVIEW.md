# AI Knowledge Workspace — UI, accessibility and AI engineering review

4 December 2026. Based on the supplied ZIP plus the previously delivered local restart patch. The user's running machine and any later local edits were not directly inspected. The update installer checks for source drift before copying files.

## Why this project is worth keeping

Keep it as a featured project alongside Bonwise. Bonwise demonstrates React/Python and household decision workflows; Knowledge Workspace can demonstrate Angular, Signals/RxJS, NestJS dependency injection, typed HTTP APIs, PostgreSQL/Prisma, Claude's TypeScript SDK and browser streaming. Different technologies are useful evidence of versatility, but they are not the differentiator by themselves. Reliable session restoration, verifiable output reuse, explainable failures, accessible interactions and quality measurements are the stronger engineering story.

It currently provides a working document-learning workflow. It should not be described as a production-ready learning platform, a RAG application or an agent system. Those labels need specific implementation and evidence. This review treats it as a serious application with engineering work still to do, rather than dismissing full-document prompting as inherently basic.

## What the UI update implements

| Area | Before | After and reason |
| --- | --- | --- |
| Session | Any token in localStorage implied login; header menu computed once | Restore through /auth/me; explicit checking/authenticated/guest/unavailable states; stale tokens cleared, temporary service errors retain retry possibility |
| Landing routing | Authenticated users could see landing content | Verified users opening / go to /dashboard; logo and profile navigation agree with session state |
| Profile | Generic User and inactive settings actions | Verified identity only; dashboard/sign-out disclosure; accessible name remains on mobile; Escape restores focus |
| App frame | Sidebar border ended with the link content | Border belongs to the full-height layout column; compact navigation rail |
| Home | Large autoplay slider with broad feature claims | Static responsive editorial hero, illustrative HTML preview, three-step explanation and real public workspace data; no invented workspace metrics |
| Dashboard | Large empty thumbnail areas | Compact cards with title, description, visibility and real asset counts; no nonexistent navigation sections |
| Workspace | Three columns, tools occupying a large right panel | Sources plus a wide study area; summary is a compact chat action; source list can collapse |
| Management | Permanent rename field and prominent deletion button | Native rename dialog; secondary workspace actions; destructive operation remains explicitly confirmed |
| Sources | Basic boxed links | Compact selected rows, PDF indication, complete filenames and secondary open/replace/delete actions |
| Study tabs | Weak selection and conditional appearance | Chat, Flashcards and Quiz always visible; manual keyboard activation; clear visual/semantic selection |
| Flashcards | Ten equally prominent boxes | One readable question/answer card, reveal/hide state and previous/next controls |
| Quiz | Tight fieldsets with weak option state | Comfortable radio rows, answer count, visible selection, hints, explanations and focused result summary |
| Loading | Shared message above the previous screen | Requested panel selected immediately; tool-specific loading and errors; switching tabs alone never invokes generation |
| Mobile | Competing sources/chat/tool sections | Full-width study area, collapsible in-flow sources region and consistent three study tabs |

The generated mockups are visual proposals. Some drawn navigation labels and sample workspace subjects were illustrative. The code only exposes real implemented routes/data. The HTML home illustration does not pretend to be a working document viewer or a generated result from the user's account.

## Current AI implementation, accurately described

1. A text PDF is validated and parsed with PDF.js. Its original bytes are stored in private S3 storage; extracted text and asset metadata are stored in PostgreSQL.
2. The selected asset's text is included in an action-specific prompt. Limits are 5 MB, 100 pages and 120,000 extracted characters. The character cap is a coarse input guard, not an exact tokenizer-based context budget.
3. Claude generates summaries, Q&A/chat, ten flashcards or ten quiz questions. The configured model remains CLAUDE_MODEL, defaulting to claude-haiku-4-5. No provider migration is part of this update.
4. Summaries and chat use authenticated POST/fetch SSE, with explicit meta/chunk/done/error events, connection cancellation and keep-alives.
5. Flashcards and quizzes are runtime-validated for expected item count and shape, including option keys and answer validity. Invalid or truncated results are not saved as successful output.
6. Generated summary/flashcards/quiz responses are stored on the asset for reuse. Chat responses are not response-cached.
7. Chat history exists in Angular page memory. At most twelve recent messages and 24,000 history characters are included; DTOs also constrain individual messages. There is no conversation table, persistent chat history, automatic history summary, agent memory, or active MongoDB conversation integration in the reviewed code. Earlier conversational descriptions of MongoDB should not override this source-code evidence.
8. The chat prompt asks the model to stay within document content and treat embedded instructions as untrusted. Other actions need consistent trust boundaries and evaluation too. Prompt instructions are not proof of resistance to injection, factual accuracy or secure authorization.

## Summary caching: what was already there

The restart patch already contained:

```ts
if (dto.action === 'summary' && asset.summaryCache) {
  onChunk(asset.summaryCache);
  return;
}
```

This check occurred before constructing the Claude stream. On a hit, the app still used the streaming HTTP endpoint, but there was no provider invocation. Seeing another HTTP request, a loading message or an SSE response is not evidence that Claude was billed again.

The original pre-restart SSE implementation extracted the PDF and called Claude on every streaming request. A running old backend or old /summary-stream client would still have that behavior. Other reasons for repeated generation include a cancelled/failed/truncated response, a failed database write, a replaced asset, a different asset ID or simultaneous cache misses.

The precise cause on the user's machine remains unverified. Inspect the running endpoint and the new meta events rather than assuming every animation is a model call. The correct updated endpoint is POST /api/ai/stream. Restart both applications after applying the update.

`Cache-Control: no-cache, no-transform` on the SSE response controls HTTP intermediaries. It does not disable PostgreSQL response caching.

## How the new cache works

The additive migration adds summaryCacheKey, flashcardCacheKey and quizCacheKey. Existing documents, users, workspaces and output fields are retained.

A SHA-256 key covers action + extracted document content + configured model + PROMPT_VERSION. Asset ID namespaces generation jobs. A content hash is a fingerprint, not encryption. PROMPT_VERSION must be bumped deliberately when output semantics/prompts change.

| Request situation | Behavior |
| --- | --- |
| Matching valid saved output | Return PostgreSQL result; no Claude invocation; metadata source=cache with request token counts zero |
| Completed summary reopened on the same page | Show the already loaded summary without another HTTP request |
| No valid versioned output | Generate, validate completion and save, then return metadata source=generated |
| Simultaneous identical generation in this backend process | Join one in-flight job; replay accumulated text and subsequent chunks; metadata source=shared |
| One streaming subscriber disconnects | Remove that subscriber; continue only while other subscribers remain |
| Every subscriber disconnects | Abort upstream generation; incomplete output is not saved |
| PDF replaced/deleted during generation | Conditional update refuses to save against the old file/content |
| File content or configured model changes | Key mismatch causes a new generation |
| Prompt changes | Developer bumps PROMPT_VERSION; new key causes regeneration |
| Provider returns partial/invalid output | Return a recoverable error; do not poison the cache |

The first use after this upgrade may generate once even if an old output field exists: legacy outputs have no provenance key. They are retained but are not silently treated as compatible with the new cache. Subsequent matching requests reuse the newly versioned output. The interface shows Saved summary on a database hit and View summary when a completed summary is already on the page.

Per-result metadata exposes source/model/time and provider-reported input/output counts for that generation. It is not a historical billing ledger and is not currently persisted as a complete telemetry record. Cached request counts of zero refer to not invoking the provider for that hit, not a claim about all past account charges. SDK retries and failed/interrupted generations can still consume resources.

Single-flight is process-local. Multiple Node instances need a distributed lock or durable job store before claiming cross-instance deduplication. No Redis dependency was added just to solve a single-process demo problem. Do not global-cache arbitrary chat by question text; context and access scope matter.

### Response cache versus provider prompt cache

The implemented feature is application response caching: reuse the final answer and skip the provider call. Anthropic prompt caching reuses input prefixes within provider calls; those remain model calls with their own usage/pricing. It can help repeated full-document chat later, but it does not replace saved summaries. No Anthropic cache_control feature is claimed as implemented here.

Reference: https://platform.claude.com/docs/en/build-with-claude/prompt-caching

## RAG: do we have it, and do we need it?

No. Current document Q&A sends the selected PDF's complete extracted text. There are no chunks, retrieval index, query-time search, top-k selection, reranking or page-verified citations.

Full-document context is a valid design for a bounded, modest-size PDF. Retrieval is not automatically more accurate; it can omit relevant sections. Whole-document summarization should also not blindly summarize only the top-k chunks for a question.

A measured retrieval path is worth adding next for this project's educational purpose and for larger/multiple documents. Keep routing deterministic:

| Task | Recommended context strategy |
| --- | --- |
| Short-document summary | Whole document, bounded and cached |
| Long-document summary | Section/chunk summaries followed by a synthesis, with coverage checks |
| Specific document question | Retrieve relevant passages with page/source metadata |
| Question across workspace documents | Membership-filtered retrieval across selected accessible sources |
| Flashcards/quiz covering the document | Deliberate section coverage, not only nearest query matches |

First preserve page numbers during extraction and store page/chunk records. Establish a lexical PostgreSQL search baseline before deciding whether embeddings improve the evaluation set. If adding vector search, PostgreSQL/pgvector is a possible way to keep the datastore count low; it needs a compatible deployment and a chosen embedding provider. The current Claude SDK integration does not itself constitute an embedding/retrieval pipeline.

Answers should return source IDs/page references, and application code must verify those references exist in the allowed retrieved set. A citation proves where a passage came from, not automatically that the conclusion is correct. Add explicit not-found responses and tests for contradictory/missing evidence.

Do not add an agent loop just to describe the project as agentic. A deterministic retrieval/generation pipeline is easier to evaluate for this product. A bounded search_sources tool can be a later learning exercise if a real interaction requires tool selection.

## Interview-focused priorities from earlier role discussions

These mappings use previously reviewed roles, not a claim that those vacancies are still open or a full audit of every job previously discussed.

| Priority | Improvement | Evidence it gives | Earlier role relevance |
| --- | --- | --- | --- |
| Now | Verified session state, typed request/state handling, accessible responsive UI | Angular/RxJS debugging, API contracts, state transitions and user trust | OneTutor TypeScript/NestJS; EPG TypeScript/Angular; full-stack roles |
| Now | Versioned response reuse, cancellation and concurrency tests | Async TypeScript, promises, event streams, failure recovery and backend resource reasoning | NestJS/API ownership and applied-AI engineering |
| Next 1 | Page citations plus a modest retrieval baseline | Grounding, retrieval tradeoffs, source verification and document-learning UX | OneTutor document-grounded learning; Bain context-heavy AI questions |
| Next 2 | Small evaluation set with regression gates | Answerability, citation correctness, extraction robustness and measured changes | Bain evaluation questions; dependable AI application delivery |
| Next 3 | Persist conversations in PostgreSQL with explicit retention/deletion | Data modelling, scoped memory, context budgets and privacy choices | Full-stack/data-modelling and AI context management |
| Later | Request telemetry: request IDs, model/prompt version, latency, usage, cache source; redact content | Debugging regressions and cost/latency decisions with evidence | Applied-AI operational ownership |
| Later | AWS deployment from a pinned container, CI and a migration/rollback procedure | Real cloud delivery experience rather than a list of AWS services | Cloud/full-stack role discussions |

Bain's earlier questions emphasized end-to-end AI delivery, trustworthy frontend behavior, evaluation, contextual/RAG systems and memory/failure handling. OneTutor's earlier discussion emphasized TypeScript/NestJS or React, APIs/data modelling, document learning and tests/reviews. EPG's discussion favored TypeScript/Angular/Node/REST and stronger integration evidence. Attempto's printing/UI role supports demonstrating polished interfaces and backend integration, but does not justify adding unrelated printing features.

Suggested evaluation set: 20–30 small, legally usable document/question cases, including answer present, not present, conflicting passages, long filename, scanned/empty PDF, malformed quiz output, adversarial embedded instructions and a few multilingual examples. Keep a test/train-style separation for prompt tuning; label what is synthetic. Measure answer correctness against reference evidence, valid citations, refusal on missing evidence, coverage for study sets, time to first token, total latency and provider usage. No accuracy percentage is asserted before measurements exist.

## Accessibility implementation and what to learn

Target: WCAG 2.2 AA. This update is not a conformance certificate.

| Concern | Implementation/check | Interview explanation |
| --- | --- | --- |
| Text contrast | Dark body/subtle text; tested actual foreground/background pairs | Faint secondary text can fail even when primary headings pass |
| Keyboard | Native buttons/links; manual tab activation with Left/Right/Home/End and Enter/Space | Arrow focus and activation are different; opening a view must not trigger a paid request |
| Names and states | Explicit mobile account label, aria-selected tabs, labelled radio groups, expanded reveal/hint states | Visual labels disappearing at breakpoints must not remove accessible names |
| Focus | Visible focus; native upload/rename dialogs; Escape/profile return; focus quiz result on submit | A keyboard user must know where they are after state changes |
| Loading/errors | Tool-specific status and live-region announcements; no per-token announcements | Announce meaningful state without overwhelming a screen reader |
| Responsive | Reflow checks at 320/390/768/1024/1440 CSS pixels | A narrow layout must preserve actions and reading order |
| Motion | Removed the autoplay landing slider; respects reduced-motion preference | Motion should not be required to discover content |
| Touch | Main actions have comfortable 44px-height targets | Small icon actions need usable targets and appropriate spacing |

WCAG text contrast thresholds are 4.5:1 for normal text and 3:1 for large text. AA minimum pointer target size is 24×24 CSS pixels subject to exceptions; 44px is our design target, not a claim that WCAG AA mandates 44px everywhere. Reflow is assessed at 320 CSS pixels for ordinary vertical content.

Automated axe checks and keyboard walkthroughs are evidence, not proof of all WCAG criteria. Before a public accessibility claim, manually verify text zoom, forced-colors/high-contrast mode, NVDA or another real screen reader, modal focus behavior, errors and actual user content. Screen-reader spoken output was not tested in this environment.

References:
- https://www.w3.org/TR/WCAG22/
- https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
- https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html

## GDPR review, before public deployment

Accessibility and GDPR are separate responsibilities. A privacy page alone does not establish compliance. The review should cover purposes/lawful basis, a clear notice, minimisation and retention, user rights/deletion, processors/contracts, security and any international transfers. These relate to GDPR Articles 5–6, 12–22, 28, 32 and Chapter V.

| Actual data boundary | Questions to resolve |
| --- | --- |
| Browser → NestJS | Identity, upload metadata and questions; authentication and request/log minimisation |
| NestJS → S3 | Original files, private access, region, signed links, retention and deletion |
| NestJS → PostgreSQL | Extracted text, generated caches and identity; access controls, retention and backups |
| NestJS → Claude | Document text/history; processor terms, retention, transfer safeguards and actual configuration |

The update explains upload/AI processing in context and uses system fonts without adding analytics. It does not implement full account export/erasure, backup expiry or prove provider residency. Existing deferred backend authorization gaps remain a pre-deployment blocker. Use a public privacy notice only after those facts and the operator/contact details are verified.

Reference: https://eur-lex.europa.eu/eli/reg/2016/679

## AWS direction

Do not deploy as part of this UI patch. First verify local behavior, resource authorization, privacy boundaries and the actual services/configuration. Then containerize reproducibly, use runtime IAM roles, private storage/database networking, HTTPS, logs, health checks and a documented migration/rollback strategy. The previous optional Compose setup remains local-only. A later ECS/RDS/CloudFront architecture is a delivery decision, not an AI-depth feature.

## Honest interview narrative

“I built a document-learning workspace with Angular and NestJS, using Claude through its TypeScript SDK. I separated UI session state from token presence, added accessible study interactions, and made completed study outputs reusable through a versioned PostgreSQL response cache. I tested concurrent requests, cancellation and stale writes. The current Q&A uses selected-document context; my next step is page-grounded retrieval with an evaluation set, rather than claiming RAG before measuring it.”

Use the first-person wording only after reviewing, running and understanding the changes. Be prepared to explain one cache-hit test, one failure-path test, how abort signals work, the limitations of a process-local job map, and why a network error differs from an invalid session. AI-assisted implementation is fine; ownership means you can trace and debug those paths yourself.
