# Interface, AI architecture and accessibility

## State and access

Angular Signals represent workspace/source selection and study state; RxJS handles HTTP flows and lifecycle cancellation. A stored token alone does not establish a signed-in profile: session restoration calls `/auth/me`. The NestJS API checks current user state and workspace permissions independently of the frontend.

## Source-grounded generation

The backend sends selected-source text with action-specific prompts. Follow-up chat uses a bounded selection of completed database turns scoped to the current user, source and source version. Notes are not automatically included. Structured flashcards and quizzes are validated before saving. Versioned response caches avoid repeated generation.

The current architecture uses whole-source context. Retrieval indices, reranking and page-verified citations are future extensions. Larger-source support should be driven by answer/evidence evaluation rather than an agent loop added without a task need.

## Evaluation plan

Maintain representative cases for answer present, missing evidence, contradictions, multilingual material, malformed extraction, long filenames, invalid generated JSON and embedded instructions. Measure evidence support, study coverage, structured-output validity, latency, time to first token, usage and cache reuse. Keep prompt-tuning examples separate from regression evaluation. No answer-quality percentage is asserted without measurement.

## Accessible interactions

| Concern | Implementation |
| --- | --- |
| Navigation | Named links/buttons, visible focus, collapsible source/navigation areas |
| Study tabs | Labelled panels and selected state; changing tabs does not start generation |
| Registration | Labelled fields, confirmation, inline validation, privacy review before submission |
| Help information | Hover, keyboard focus and touch activation; Escape/outside dismissal |
| Dialogs | Native modal focus containment; Back/Escape preserve input |
| Status | Meaningful loading/completion/error announcements rather than every streamed token |
| Mobile | Narrow-screen reflow and a visible chat composer |
| Motion | Reduced-motion preferences and no required animation |

Automated accessibility checks and keyboard walkthroughs supplement manual zoom, contrast, screen-reader and touch checks. They do not establish complete WCAG conformance.

## Data handling

Account data, extracted content, notes, conversations and study outputs live in PostgreSQL. Uploaded originals use private S3 storage. Requested AI processing sends source text and relevant question/history to Anthropic. URL import contacts the original publisher without forwarding browser cookies. Permission checks, input bounds, quotas and usage accounting protect these boundaries.

The Privacy Notice describes actual processing and user contact routes. Hosting region, retention, processor arrangements, exports/deletion and international transfers depend on operational configuration; a notice alone does not establish legal compliance.

## Operational design

Use HTTPS, runtime secrets/IAM roles, private storage/database networking, backups and monitored spending limits. HTTP throttling currently uses process memory; account caps and AI usage reservations are database-backed. Shared throttle storage or edge limits are needed for consistent multi-instance request throttling. Secure cookie sessions, refresh rotation and server-side session revocation remain planned authentication improvements.

References: https://www.w3.org/TR/WCAG22/ and https://www.w3.org/WAI/ARIA/apg/
